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
  resolveSceneLoads,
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

/** Resolves the scene on the server and returns the Hue `cmd` ops for the browser to publish. */
export async function activateScene(sceneId: number, transitionSec: number): Promise<CommandResult> {
  const { client, scene } = await assignedScene(sceneId);
  if (!scene) return { ok: false, error: "That scene isn't assigned to you." };
  const t = clampTransition(transitionSec);
  if (scene.isDefault) {
    const ops = scene.name === "All Off" ? buildAllOffOps(t) : buildAllOnOps(t);
    return { ok: true, ops, sceneName: scene.name, transitionSec: t };
  }
  const [rows, bridge] = await Promise.all([
    getSceneLoadRows(client.clientId, sceneId),
    getClientBridge(client.clientId),
  ]);
  if (!bridge) return { ok: false, error: "No Hue Bridge is linked to your account." };
  const ops = buildSceneOps(resolveSceneLoads(rows), bridge.lightIds, t);
  return { ok: true, ops, sceneName: scene.name, transitionSec: t };
}

export async function deactivateScene(sceneId: number, transitionSec: number): Promise<CommandResult> {
  const { client, scene } = await assignedScene(sceneId);
  if (!scene) return { ok: false, error: "That scene isn't assigned to you." };
  const t = clampTransition(transitionSec);
  const ops = scene.isDefault
    ? buildAllOffOps(t)
    : buildSceneOffOps(resolveSceneLoads(await getSceneLoadRows(client.clientId, sceneId)), t);
  return { ok: true, ops, sceneName: scene.name, transitionSec: t };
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
