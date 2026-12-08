"use server";

import type { HueOp } from "@/lib/bridge/types";
import {
  getAssignedScenes,
  getClientBridge,
  getSceneLoadRows,
  setFavorite,
  setTransitionTime,
} from "@/lib/db/queries";
import {
  buildAllOffOps,
  buildAllOnOps,
  buildSceneOffOps,
  buildSceneOps,
  buildStackOps,
  resolveSceneLoads,
  type ResolvedLight,
} from "@/lib/scene";
import { requireClient } from "@/lib/session";
import { clampTransition } from "@/lib/transition";

export type CommandResult =
  | { ok: true; ops: HueOp[]; sceneName: string; transitionSec: number }
  | { ok: false; error: string };

// Every action re-checks the session and its arguments: Server Actions are reachable by direct POST.

const validId = (id: unknown): id is number => Number.isInteger(id) && (id as number) > 0;
const validSeconds = (s: unknown): s is number => typeof s === "number" && Number.isFinite(s);

async function assignedScene(sceneId: number) {
  const client = await requireClient();
  // Without this, an undefined id would match every assigned scene.
  if (!validId(sceneId)) return { client, scene: undefined };
  const [scene] = await getAssignedScenes(client.clientId, sceneId);
  return { client, scene };
}

/**
 * The resolved lights of each listed scene, in the order given (bottom of the stack first).
 * Ids that aren't the client's own non-default scenes are dropped, so a forged list can't reach other scenes.
 */
async function resolvedStack(clientId: number, sceneIds: unknown): Promise<ResolvedLight[][]> {
  // Bad entries are dropped one by one, so one stray id can't wipe out the rest of the stack.
  const ids = Array.isArray(sceneIds) ? [...new Set(sceneIds.slice(0, 1000).filter(validId))] : [];
  if (ids.length === 0) return [];
  const [scenes, rows] = await Promise.all([getAssignedScenes(clientId), getSceneLoadRows(clientId)]);
  const allowed = new Set(scenes.filter((s) => !s.isDefault).map((s) => s.sceneId));
  return ids.filter((id) => allowed.has(id)).map((id) => resolveSceneLoads(rows.filter((r) => r.sceneId === id)));
}

/**
 * Resolves the scene on the server and returns the Hue `cmd` ops for the browser to publish.
 * Scenes stack: turning one on lights only its own lights. All On takes `stack`, the scenes to turn on
 * bottom to top, and lights them all; with no scenes it falls back to every light full white.
 */
export async function activateScene(sceneId: number, transitionSec: number, stack: number[] = []): Promise<CommandResult> {
  const { client, scene } = await assignedScene(sceneId);
  if (!scene) return { ok: false, error: "That scene isn't assigned to you." };
  const t = clampTransition(transitionSec);
  if (scene.isDefault) {
    if (scene.name === "All Off") return { ok: true, ops: buildAllOffOps(t), sceneName: scene.name, transitionSec: t };
    const layers = await resolvedStack(client.clientId, stack);
    const ops = layers.length ? buildStackOps(layers, t) : buildAllOnOps(t);
    return { ok: true, ops, sceneName: scene.name, transitionSec: t };
  }
  const [rows, bridge] = await Promise.all([
    getSceneLoadRows(client.clientId, sceneId),
    getClientBridge(client.clientId),
  ]);
  if (!bridge) return { ok: false, error: "No Hue Bridge is linked to your account." };
  return { ok: true, ops: buildSceneOps(resolveSceneLoads(rows), t), sceneName: scene.name, transitionSec: t };
}

/** `remaining` is the rest of the stack, bottom to top: shared lights go back to the scene underneath. */
export async function deactivateScene(sceneId: number, transitionSec: number, remaining: number[] = []): Promise<CommandResult> {
  const { client, scene } = await assignedScene(sceneId);
  if (!scene) return { ok: false, error: "That scene isn't assigned to you." };
  const t = clampTransition(transitionSec);
  if (scene.isDefault) return { ok: true, ops: buildAllOffOps(t), sceneName: scene.name, transitionSec: t };
  const [rows, under] = await Promise.all([
    getSceneLoadRows(client.clientId, sceneId),
    resolvedStack(client.clientId, Array.isArray(remaining) ? remaining.filter((id) => id !== sceneId) : []),
  ]);
  return { ok: true, ops: buildSceneOffOps(resolveSceneLoads(rows), under, t), sceneName: scene.name, transitionSec: t };
}

export async function toggleFavorite(sceneId: number, isFavorite: boolean) {
  const client = await requireClient();
  if (!validId(sceneId) || typeof isFavorite !== "boolean") return false;
  return setFavorite(client.clientId, sceneId, isFavorite);
}

export async function saveTransition(sceneId: number, seconds: number) {
  const client = await requireClient();
  if (!validId(sceneId) || !validSeconds(seconds)) return false;
  return setTransitionTime(client.clientId, sceneId, clampTransition(seconds));
}
