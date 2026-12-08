// Sends commands to the ESP32 bridge from the server (POST /api/lights) and waits for its answer.
// Browsers use MqttHueBridge / LocalHueBridge instead, which stay connected.
import mqtt from "mqtt";
import { BatchFailedError, BridgeUnreachableError, HueLocalClient, localBridgeConfigFromEnv, type BatchError } from "./local";
import { mqttConfigFromEnv, type MqttConfig } from "./mqtt";
import type { HueOp } from "./types";

export type RelayResult = { ok: true } | { ok: false; errors: BatchError[] };

/** Same choice as the web app: the local bridge when it's set, else the MQTT relay. */
export const relayConfigured = () => Boolean(localBridgeConfigFromEnv() ?? mqttConfigFromEnv());

/** Resolves once the board has answered. Throws BridgeUnreachableError if it doesn't. */
export async function sendToBridge(ops: HueOp[]): Promise<RelayResult> {
  const local = localBridgeConfigFromEnv();
  if (local) {
    try {
      await new HueLocalClient(local).sendBatch(ops);
      return { ok: true };
    } catch (e) {
      if (e instanceof BatchFailedError) return { ok: false, errors: e.result.errors };
      throw e;
    }
  }
  const config = mqttConfigFromEnv();
  if (!config) throw new BridgeUnreachableError("No bridge is configured");
  return sendOverMqtt(config, ops);
}

/**
 * One short connection per command: subscribe to `ack`, publish `cmd`, wait for the matching id.
 * The broker accepting a message doesn't mean the board got it, so only an `ack` counts as success.
 */
export function sendOverMqtt(config: MqttConfig, ops: HueOp[], timeoutMs = 8000): Promise<RelayResult> {
  const id = crypto.randomUUID();
  const base = `daisy/${config.bridgeId}`;
  return new Promise((resolve, reject) => {
    const client = mqtt.connect(config.url, {
      username: config.username,
      password: config.password,
      clientId: `daisy-api-${id.slice(0, 8)}`,
      clean: true,
      protocolVersion: config.protocolVersion,
      connectTimeout: 5000,
      reconnectPeriod: 0,
    });
    let stage = "connect to the MQTT broker";
    const finish = (done: () => void) => {
      clearTimeout(timer);
      client.end(true);
      done();
    };
    const fail = (cause?: unknown) => finish(() => reject(new BridgeUnreachableError(`Could not ${stage}`, { cause })));
    const timer = setTimeout(fail, timeoutMs);

    client.on("error", fail);
    client.on("close", () => fail());
    client.on("message", (_topic, payload) => {
      try {
        const ack = JSON.parse(payload.toString());
        if (ack?.id !== id) return; // someone else's command
        finish(() => resolve(ack.ok === true ? { ok: true } : { ok: false, errors: Array.isArray(ack.errors) ? ack.errors : [] }));
      } catch {
        // ignore a malformed ack
      }
    });
    client.on("connect", () => {
      stage = "listen for the board's answer";
      client.subscribe(`${base}/ack`, { qos: 0 }, (err, granted) => {
        if (err || granted?.some((g) => g.qos >= 128)) return fail(err);
        stage = "get an answer from the board";
        client.publish(`${base}/cmd`, JSON.stringify({ id, ops }), { qos: 1 }, (e) => e && fail(e));
      });
    });
  });
}
