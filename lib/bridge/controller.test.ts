// Fallback rules from docs/demo/bridge-api.md. The broker URL is a closed local port, so nothing leaves the machine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { BridgeController } from "./controller";
import type { MqttConfig } from "./mqtt";
import type { SimulatedBridge } from "./simulated";
import type { BridgeSnapshot, HueOp } from "./types";

const CONFIG: MqttConfig = { url: "ws://127.0.0.1:1/mqtt", username: "x", password: "x", bridgeId: "test", protocolVersion: 4 };

// The private fields these tests drive directly.
type Internals = {
  sim: SimulatedBridge;
  liveSnapshot: BridgeSnapshot | null;
  lastHeartbeat: number;
  live: { send: (ops: HueOp[]) => Promise<void> };
  evaluate(): void;
};

function goLive() {
  const c = new BridgeController(CONFIG);
  const i = c as unknown as Internals;
  i.liveSnapshot = structuredClone(i.sim.getSnapshot());
  i.lastHeartbeat = Date.now();
  i.evaluate();
  assert.equal(c.getState().mode, "live");
  return { c, i };
}

test("a stale heartbeat falls back to simulated and keeps the last live state", () => {
  const { c, i } = goLive();
  i.liveSnapshot = { ...i.liveSnapshot!, seq: 99 };
  i.lastHeartbeat = Date.now() - 7000;
  i.evaluate(); // used to recurse through sim.adopt() until the stack overflowed
  assert.equal(c.getState().mode, "simulated");
  assert.equal(c.getState().snapshot.seq, 99);
  c.close();
});

test("a failed live send falls back without an error and still applies the ops", async () => {
  const { c, i } = goLive();
  i.live.send = async () => {
    throw new Error("Not connected");
  };
  await c.send([{ path: "/lights/1/state", body: { on: true, bri: 254, transitiontime: 0 } }]);
  assert.equal(c.getState().mode, "simulated");
  assert.equal(c.getState().error, null);
  assert.equal(c.getState().snapshot.lights["1"].target.on, true);
  c.close();
});
