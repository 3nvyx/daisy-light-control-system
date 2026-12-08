// Turns the contract's `state` payload (docs/demo/bridge-api.md) into a BridgeSnapshot.
// Shared by the MQTT relay and the local bridge, which both receive that shape.
import type { BridgeSnapshot, LightSnapshot, LightState } from "./types";

type RawLight = { name?: string; type?: string; state?: LightState; target?: LightState; fadeRemainingMs?: number };

/** `at` is Date.now() when the payload arrived; the fade animation counts from it. */
export function normalizeStatePayload(payload: { seq?: number; lights?: Record<string, RawLight> }, at: number): BridgeSnapshot {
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
