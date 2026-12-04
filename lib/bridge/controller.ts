// Picks between MqttHueBridge and SimulatedBridge per the contract's connection rules:
// no heartbeat within 3 s, status "offline", or a >6 s heartbeat gap → simulator; back to live
// as soon as heartbeats return. Only non-retained `state` messages count as heartbeats (a
// retained one may be stale), and a missing retained `status` is treated as normal.
import { MqttHueBridge, type MqttConfig } from "./mqtt";
import { SimulatedBridge } from "./simulated";
import type { BridgeMode, BridgeSnapshot, HueOp } from "./types";

const FIRST_HEARTBEAT_MS = 3000;
const MAX_GAP_MS = 6000;

export type BridgeError = { message: string; demo?: boolean };

export type ControllerState = {
  mode: BridgeMode;
  configured: boolean;
  snapshot: BridgeSnapshot;
  error: BridgeError | null;
};

export class BridgeController {
  private sim = new SimulatedBridge();
  private mqtt: MqttHueBridge | null = null;
  private liveSnapshot: BridgeSnapshot | null = null;
  private lastHeartbeat = 0;
  private status: string | null = null;
  private startedAt = Date.now();
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners = new Set<() => void>();
  private state: ControllerState;

  constructor(private config: MqttConfig | null) {
    this.state = { mode: config ? "connecting" : "simulated", configured: !!config, snapshot: this.sim.getSnapshot(), error: null };
    this.sim.onSnapshot(() => this.evaluate());
    this.connect();
  }

  private connect() {
    if (!this.config) return;
    this.startedAt = Date.now();
    this.lastHeartbeat = 0;
    this.status = null;
    const mqtt = new MqttHueBridge(this.config);
    mqtt.onSnapshot((snap, { retained }) => {
      this.liveSnapshot = snap;
      if (!retained) this.lastHeartbeat = Date.now();
      this.evaluate();
    });
    mqtt.onStatus((s) => {
      this.status = s;
      this.evaluate();
    });
    this.mqtt = mqtt;
    this.timer ??= setInterval(() => this.evaluate(), 500);
  }

  private evaluate() {
    const now = Date.now();
    let mode: BridgeMode = "simulated";
    if (this.config) {
      const offline = this.status === "offline";
      const fresh = this.lastHeartbeat > 0 && now - this.lastHeartbeat <= MAX_GAP_MS;
      if (!offline && fresh) mode = "live";
      else if (!offline && this.lastHeartbeat === 0 && now - this.startedAt < FIRST_HEARTBEAT_MS) mode = "connecting";
    }
    if (this.state.mode === "live" && mode !== "live" && this.liveSnapshot) {
      // Leave "live" before adopting: adopt() emits, which re-enters evaluate().
      this.state = { ...this.state, mode };
      this.sim.adopt(this.liveSnapshot);
    }
    const snapshot = mode === "live" && this.liveSnapshot ? this.liveSnapshot : this.sim.getSnapshot();
    if (mode !== this.state.mode || snapshot !== this.state.snapshot) this.set({ mode, snapshot });
  }

  private set(patch: Partial<ControllerState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  getState = () => this.state;

  subscribe = (cb: () => void) => {
    this.listeners.add(cb);
    return () => void this.listeners.delete(cb);
  };

  /** Sends one `cmd` batch. If the live bridge fails mid-demo, falls back to the simulator instead of blocking the UI. */
  async send(ops: HueOp[]) {
    if (this.state.mode === "live" && this.mqtt) {
      try {
        await this.mqtt.send(ops);
        return;
      } catch {
        // Treat it as a lost heartbeat: switch to the simulator now; heartbeats switch us back.
        this.lastHeartbeat = 0;
        this.startedAt = 0;
        this.evaluate();
      }
    }
    await this.sim.send(ops);
    // If the relay is up but the board is quiet, still try the real lights.
    if (this.mqtt?.connected) this.mqtt.send(ops).catch(() => {});
  }

  /** "Try again": clear the error and reconnect from scratch (no auto-retry). */
  retry() {
    this.set({ error: null });
    if (this.config) {
      this.mqtt?.close();
      this.connect();
      this.evaluate();
    }
  }

  setDemoError(on: boolean) {
    this.set({ error: on ? { message: "Demo: the bridge was switched off from the light panel.", demo: true } : null });
  }

  close() {
    if (this.timer) clearInterval(this.timer);
    this.mqtt?.close();
    this.sim.close();
    this.listeners.clear();
  }
}
