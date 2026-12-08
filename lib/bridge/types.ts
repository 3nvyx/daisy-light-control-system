// Shapes from docs/demo/bridge-api.md (Hue API v1).

export type HueBody = {
  on?: boolean;
  bri?: number; // 1..254
  hue?: number; // 0..65535 (colour lights only)
  sat?: number; // 0..254 (colour lights only)
  transitiontime?: number; // deciseconds, 0..6000
  alert?: "none" | "select" | "lselect";
};

export type HueOp = { path: string; body: HueBody };

export type LightState = { on: boolean; bri: number; hue?: number; sat?: number; reachable?: boolean };

export type LightSnapshot = {
  id: string;
  name: string;
  type: string;
  state: LightState;
  target: LightState;
  fadeRemainingMs: number;
  /** Date.now() when `state` was valid (message receipt or simulator command). */
  at: number;
};

export type BridgeSnapshot = { seq: number; lights: Record<string, LightSnapshot> };

export type BridgeMode = "connecting" | "live" | "simulated";

/** One way of reaching the lights. Every implementation emits the contract's `state` shape. */
export interface Bridge {
  readonly kind: "mqtt" | "local" | "simulated";
  send(ops: HueOp[]): Promise<void>;
  onSnapshot(cb: (snapshot: BridgeSnapshot, meta: { retained: boolean }) => void): () => void;
  close(): void;
}
