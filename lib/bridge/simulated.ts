// SimulatedBridge: the contract's light engine, in memory (and localStorage, so reloads keep state).
import { lightAt } from "./fade";
import { COLOR_LIGHT_IDS, LIGHTS } from "./lights";
import type { Bridge, BridgeSnapshot, HueBody, HueOp, LightState } from "./types";

const STORAGE_KEY = "daisy.simulatedBridge";
const DEFAULT_TRANSITION = 4; // deciseconds, like real Hue

function initialSnapshot(): BridgeSnapshot {
  const now = Date.now();
  const lights: BridgeSnapshot["lights"] = {};
  for (const l of LIGHTS) {
    const s: LightState = l.color ? { on: false, bri: 1, hue: 0, sat: 0, reachable: true } : { on: false, bri: 1, reachable: true };
    lights[l.id] = { id: l.id, name: l.name, type: l.type, state: s, target: { ...s }, fadeRemainingMs: 0, at: now };
  }
  return { seq: 0, lights };
}

function load(): BridgeSnapshot {
  if (typeof window === "undefined") return initialSnapshot();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as BridgeSnapshot | null;
    if (saved?.lights && LIGHTS.every((l) => saved.lights[l.id])) return saved;
  } catch {}
  return initialSnapshot();
}

export class SimulatedBridge implements Bridge {
  readonly kind = "simulated" as const;
  private snapshot: BridgeSnapshot;
  private listeners = new Set<(s: BridgeSnapshot, meta: { retained: boolean }) => void>();

  constructor(seed?: BridgeSnapshot) {
    this.snapshot = seed ? structuredClone(seed) : load();
  }

  getSnapshot() {
    return this.snapshot;
  }

  /** Adopt the last state seen from the real bridge, so a switch to simulation is seamless. */
  adopt(snapshot: BridgeSnapshot) {
    this.snapshot = structuredClone(snapshot);
    this.emit();
  }

  async send(ops: HueOp[]) {
    const now = Date.now();
    for (const op of ops) {
      const ids = op.path === "/groups/0/action" ? Object.keys(this.snapshot.lights) : [/^\/lights\/(\w+)\/state$/.exec(op.path)?.[1]];
      for (const id of ids) if (id && this.snapshot.lights[id]) this.apply(id, op.body, now);
    }
    this.snapshot = { ...this.snapshot, seq: this.snapshot.seq + 1 };
    this.emit();
  }

  private apply(id: string, body: HueBody, now: number) {
    const light = this.snapshot.lights[id];
    const current = lightAt(light, now);
    // By id as well as type: a snapshot saved (or adopted from the board) before a light took colour still says "Dimmable".
    const isColor = COLOR_LIGHT_IDS.has(id) || light.type === "Extended color light";
    const state: LightState = { on: current.on, bri: current.on ? current.bri : light.target.bri, reachable: true };
    if (isColor) Object.assign(state, { hue: current.hue, sat: current.sat });
    const target: LightState = { ...light.target };
    if (body.on !== undefined) target.on = body.on;
    if (body.bri !== undefined) target.bri = body.bri;
    if (isColor && body.hue !== undefined) target.hue = body.hue;
    if (isColor && body.sat !== undefined) target.sat = body.sat;
    // Fading up from off starts dark at the new colour.
    if (!current.on && target.on) Object.assign(state, { bri: 1, hue: target.hue, sat: target.sat });
    if (!isColor) {
      delete target.hue;
      delete target.sat;
    }
    const fadeRemainingMs = (body.transitiontime ?? DEFAULT_TRANSITION) * 100;
    // A light that's off and stays off has nothing to fade.
    const off = !current.on && !target.on;
    this.snapshot.lights[id] = { ...light, state: off ? { ...state, on: false } : state, target, fadeRemainingMs: off ? 0 : fadeRemainingMs, at: now };
  }

  onSnapshot(cb: (s: BridgeSnapshot, meta: { retained: boolean }) => void) {
    this.listeners.add(cb);
    cb(this.snapshot, { retained: false });
    return () => void this.listeners.delete(cb);
  }

  private emit() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.snapshot));
    } catch {}
    for (const cb of this.listeners) cb(this.snapshot, { retained: false });
  }

  close() {
    this.listeners.clear();
  }
}
