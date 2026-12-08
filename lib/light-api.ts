// The rules of POST /api/lights: who may call it, and what a request body means. Pure functions, no I/O.
// The calls are listed in docs/demo/light-api.md.
import { createHash, timingSafeEqual } from "node:crypto";
import { LIGHTS } from "./bridge/lights";
import { lightChangeToBody, type LightChange } from "./bridge/local";
import type { HueOp } from "./bridge/types";
import { MAX_TRANSITION } from "./transition";

/** A short key could be guessed, so the API stays off until DAISY_API_KEY is at least this long. */
export const MIN_KEY_LENGTH = 24;

export type LightCommand =
  | { kind: "scene"; scene: string; on: boolean; seconds?: number }
  | { kind: "light"; light: string; change: LightChange };

type Parsed = { ok: true; command: LightCommand } | { ok: false; error: string };

/** "off": no usable key is configured. "denied": the caller's key is missing or wrong. */
export function checkApiKey(authorization: string | null, key: string | undefined): "ok" | "off" | "denied" {
  if (!key || key.length < MIN_KEY_LENGTH) return "off";
  const given = /^Bearer (.+)$/i.exec(authorization ?? "")?.[1] ?? "";
  // Hashing gives both sides the same length, which timingSafeEqual needs.
  const hash = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(hash(given), hash(key)) ? "ok" : "denied";
}

const SCENE_FIELDS = ["scene", "on", "seconds"];
const LIGHT_FIELDS = ["light", "on", "brightness", "color", "seconds"];
const inRange = (n: unknown, max: number) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= max;

export function parseLightCommand(input: unknown): Parsed {
  const fail = (error: string): Parsed => ({ ok: false, error });
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail("Send a JSON object.");
  const b = input as Record<string, unknown>;
  if (("scene" in b) === ("light" in b)) return fail('Send either "scene" or "light".');

  const fields = "scene" in b ? SCENE_FIELDS : LIGHT_FIELDS;
  const unknown = Object.keys(b).find((k) => !fields.includes(k));
  if (unknown) return fail(`Unknown field "${unknown}". Use: ${fields.join(", ")}.`);
  if (b.on !== undefined && typeof b.on !== "boolean") return fail('"on" must be true or false.');
  if (b.seconds !== undefined && !inRange(b.seconds, MAX_TRANSITION)) return fail(`"seconds" must be 0 to ${MAX_TRANSITION}.`);
  const on = b.on as boolean | undefined;
  const seconds = b.seconds as number | undefined;

  if ("scene" in b) {
    if (typeof b.scene !== "string" || !b.scene.trim()) return fail('"scene" must be a scene\'s name.');
    return { ok: true, command: { kind: "scene", scene: b.scene, on: on ?? true, seconds } };
  }

  const light = String(b.light);
  const known = LIGHTS.find((l) => l.id === light);
  if (light !== "all" && !known) return fail('"light" must be 1 to 5, or "all".');
  if (b.brightness !== undefined && !inRange(b.brightness, 100)) return fail('"brightness" must be 0 to 100.');
  if (b.color !== undefined) {
    if (typeof b.color !== "string" || !/^#[0-9a-f]{6}$/i.test(b.color)) return fail('"color" must look like "#FF8800".');
    if (known && !known.color) return fail(`${known.name} is a white light, so it has no colour.`);
  }
  if (on === undefined && b.brightness === undefined && b.color === undefined) return fail('Send "on", "brightness" or "color".');
  const change: LightChange = { on, seconds, brightness: b.brightness as number | undefined, color: b.color as string | undefined };
  return { ok: true, command: { kind: "light", light, change } };
}

export function buildLightOps(light: string, change: LightChange): HueOp[] {
  const path = light === "all" ? "/groups/0/action" : `/lights/${light}/state`;
  // Picking a colour means you want to see it.
  const on = change.on ?? (change.color !== undefined && change.brightness === undefined ? true : undefined);
  return [{ path, body: lightChangeToBody({ ...change, on }) }];
}
