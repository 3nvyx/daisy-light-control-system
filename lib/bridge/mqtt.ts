// MqttHueBridge: talks to the ESP32 bridge through the cloud MQTT relay (browser, wss://).
// Import only from client code.
import mqtt, { type MqttClient } from "mqtt";
import type { Bridge, BridgeSnapshot, HueOp, LightSnapshot, LightState } from "./types";

export type MqttConfig = { url: string; username: string; password: string; bridgeId: string; protocolVersion: 4 | 5 };

export function mqttConfigFromEnv(): MqttConfig | null {
  const url = process.env.NEXT_PUBLIC_MQTT_URL;
  const username = process.env.NEXT_PUBLIC_MQTT_USERNAME;
  const password = process.env.NEXT_PUBLIC_MQTT_PASSWORD;
  if (!url || !username || !password) return null;
  return {
    url,
    username,
    password,
    bridgeId: process.env.NEXT_PUBLIC_BRIDGE_ID || "daisy-demo-01",
    protocolVersion: process.env.NEXT_PUBLIC_MQTT_PROTOCOL_VERSION === "5" ? 5 : 4,
  };
}

type RawLight = { name?: string; type?: string; state?: LightState; target?: LightState; fadeRemainingMs?: number };

function normalize(payload: { seq?: number; lights?: Record<string, RawLight> }, at: number): BridgeSnapshot {
  const lights: Record<string, LightSnapshot> = {};
  for (const [id, l] of Object.entries(payload.lights ?? {})) {
    if (!l?.state) continue;
    lights[id] = {
      id,
      name: l.name ?? `Light ${id}`,
      type: l.type ?? "Dimmable light",
      state: l.state,
      target: l.target ?? l.state,
      fadeRemainingMs: Math.max(0, l.fadeRemainingMs ?? 0),
      at,
    };
  }
  return { seq: payload.seq ?? 0, lights };
}

export class MqttHueBridge implements Bridge {
  readonly kind = "mqtt" as const;
  private client: MqttClient;
  private topics: { cmd: string; state: string; status: string };
  private snapshotListeners = new Set<(s: BridgeSnapshot, meta: { retained: boolean }) => void>();
  private statusListeners = new Set<(status: string) => void>();
  connected = false;

  constructor(config: MqttConfig) {
    const base = `daisy/${config.bridgeId}`;
    this.topics = { cmd: `${base}/cmd`, state: `${base}/state`, status: `${base}/status` };
    this.client = mqtt.connect(config.url, {
      username: config.username,
      password: config.password,
      clientId: `daisy-web-${Math.random().toString(36).slice(2, 10)}`,
      clean: true,
      protocolVersion: config.protocolVersion,
      connectTimeout: 5000,
      reconnectPeriod: 3000,
    });
    this.client.on("connect", () => {
      this.connected = true;
      this.client.subscribe([this.topics.state, this.topics.status], { qos: 1 });
    });
    this.client.on("close", () => (this.connected = false));
    this.client.on("error", () => {}); // reconnects on its own; the controller watches the heartbeat
    this.client.on("message", (topic, buf, packet) => {
      const text = buf.toString();
      if (topic === this.topics.status) {
        for (const cb of this.statusListeners) cb(text.replace(/"/g, "").trim());
      } else if (topic === this.topics.state) {
        try {
          const snap = normalize(JSON.parse(text), Date.now());
          for (const cb of this.snapshotListeners) cb(snap, { retained: Boolean(packet.retain) });
        } catch {
          // ignore malformed state
        }
      }
    });
  }

  send(ops: HueOp[]): Promise<void> {
    const payload = JSON.stringify({ id: crypto.randomUUID(), ops });
    return new Promise((resolve, reject) => {
      if (!this.connected) return reject(new Error("Not connected to the MQTT broker"));
      const timer = setTimeout(() => reject(new Error("The bridge relay did not confirm the command")), 5000);
      this.client.publish(this.topics.cmd, payload, { qos: 1 }, (err) => {
        clearTimeout(timer);
        if (err) reject(err);
        else resolve();
      });
    });
  }

  onSnapshot(cb: (s: BridgeSnapshot, meta: { retained: boolean }) => void) {
    this.snapshotListeners.add(cb);
    return () => void this.snapshotListeners.delete(cb);
  }

  onStatus(cb: (status: string) => void) {
    this.statusListeners.add(cb);
    return () => void this.statusListeners.delete(cb);
  }

  close() {
    this.snapshotListeners.clear();
    this.statusListeners.clear();
    this.client.end(true);
  }
}
