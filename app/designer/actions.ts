"use server";

import { revalidatePath } from "next/cache";
import {
  addClientScenes,
  clientExists,
  insertScene,
  listLightRows,
  listSceneMeta,
  listSceneNames,
  removeAssignment,
  removeScene,
  renameBridgeRows,
  replaceSceneClients,
  sceneNameTaken,
  updateScene,
  updateSceneLocked,
} from "@/lib/db/designer-queries";
import type { HueOp } from "@/lib/bridge/types";
import { getSceneForEditor, listDesignerLights, requireDesignerId, selectedBridgeAddresses } from "@/lib/designer/data";
import { draftOpsByBridge, sceneOffOpsByBridge } from "@/lib/designer/preview";
import { lightKey, LIMITS, type ActionResult, type SceneDraft, type SceneForEditor } from "@/lib/designer/types";
import { copyName, isId, parseIds, validateDraft } from "@/lib/designer/validate";

// Every action re-checks the session and its arguments: Server Actions are reachable by direct POST.

const DUPLICATE_NAME = "A scene with that name already exists.";
const NOT_FOUND = "That scene doesn't exist.";
const BUILT_IN = "Built-in scenes can't be changed.";
const LOCKED = "This scene is locked. Unlock it first.";
const CHANGED = "This scene was saved in another window. Reload to see the latest version before saving.";

const ok = <T>(value: T): ActionResult<T> => ({ ok: true, value });
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

const isUniqueViolation = (e: unknown) => (e as { code?: unknown } | null)?.code === "23505";

/** Assignments change what clients see, so client pages are refreshed along with the designer's. */
function revalidateScenes(sceneIds: number[]) {
  revalidatePath("/designer");
  revalidatePath("/designer/clients");
  revalidatePath("/home");
  for (const id of sceneIds) {
    revalidatePath(`/designer/scenes/${id}`);
    revalidatePath(`/scenes/${id}`);
  }
}

/** lightKey of every light on every bridge: a scene may use any bridge, selected in the menu or not. */
async function knownLights() {
  return new Set((await listLightRows()).map((l) => lightKey(l.bridgeAddress, l.hueDeviceId)));
}

/** Why a guarded write changed nothing: the scene was deleted, or locked, in the meantime. */
async function whyNot(designerId: number, sceneId: number) {
  return (await ownScene(designerId, sceneId)) ? LOCKED : NOT_FOUND;
}

/** The designer's scene, or null. */
async function ownScene(designerId: number, sceneId: number) {
  const [scene] = await listSceneMeta(designerId, sceneId);
  return scene ?? null;
}

export async function createScene(draft: SceneDraft): Promise<ActionResult<{ sceneId: number }>> {
  const designerId = await requireDesignerId();
  const valid = validateDraft(draft, await knownLights());
  if (!valid.ok) return valid;
  if (await sceneNameTaken(designerId, valid.value.name)) return fail(DUPLICATE_NAME);
  try {
    const sceneId = await insertScene(designerId, valid.value);
    revalidateScenes([sceneId]);
    return ok({ sceneId });
  } catch (e) {
    if (isUniqueViolation(e)) return fail(DUPLICATE_NAME);
    throw e;
  }
}

export async function saveScene(
  sceneId: number,
  draft: SceneDraft,
  expectedLastModified?: string,
): Promise<ActionResult<SceneForEditor>> {
  const designerId = await requireDesignerId();
  if (!isId(sceneId)) return fail(NOT_FOUND);
  const current = await getSceneForEditor(sceneId);
  if (!current) return fail(NOT_FOUND);
  if (current.isDefault) return fail(BUILT_IN);
  if (current.isLocked) return fail(LOCKED);
  // Saved elsewhere since this editor loaded it (another tab): don't overwrite that save.
  if (typeof expectedLastModified === "string" && expectedLastModified !== current.lastModified) return fail(CHANGED);
  const valid = validateDraft(draft, await knownLights());
  if (!valid.ok) return valid;
  if (await sceneNameTaken(designerId, valid.value.name, sceneId)) return fail(DUPLICATE_NAME);
  // The version kept in PreviousVersion: every bridge's lights (getSceneForEditor reads them all), each with
  // its bridgeAddress. Older snapshots have no bridgeAddress; nothing reads PreviousVersion back yet.
  const { name, description, groups, loads } = current;
  try {
    const saved = await updateScene(designerId, sceneId, valid.value, { name, description, groups, loads }, expectedLastModified);
    if (!saved) {
      // Locked or deleted meanwhile, or another tab saved first (the check above can race).
      const scene = await ownScene(designerId, sceneId);
      return fail(!scene ? NOT_FOUND : scene.isLocked ? LOCKED : CHANGED);
    }
  } catch (e) {
    if (isUniqueViolation(e)) return fail(DUPLICATE_NAME);
    throw e;
  }
  revalidateScenes([sceneId]);
  const saved = await getSceneForEditor(sceneId);
  return saved ? ok(saved) : fail(NOT_FOUND);
}

export async function setSceneLocked(sceneId: number, locked: boolean): Promise<ActionResult> {
  const designerId = await requireDesignerId();
  if (!isId(sceneId) || typeof locked !== "boolean") return fail(NOT_FOUND);
  const scene = await ownScene(designerId, sceneId);
  if (!scene) return fail(NOT_FOUND);
  if (scene.isDefault) return fail(BUILT_IN);
  if (!(await updateSceneLocked(designerId, sceneId, locked))) return fail(NOT_FOUND);
  revalidateScenes([sceneId]);
  return ok(null);
}

export async function duplicateScene(sceneId: number): Promise<ActionResult<{ sceneId: number }>> {
  const designerId = await requireDesignerId();
  if (!isId(sceneId)) return fail(NOT_FOUND);
  const source = await getSceneForEditor(sceneId);
  if (!source) return fail(NOT_FOUND);
  if (source.isDefault) return fail("Built-in scenes can't be duplicated.");
  const name = copyName(source.name, await listSceneNames(designerId));
  // source.loads covers every bridge the scene uses, each with its bridgeAddress, so the copy has the same lights.
  try {
    const copyId = await insertScene(designerId, { ...source, name });
    revalidateScenes([copyId]);
    return ok({ sceneId: copyId });
  } catch (e) {
    if (isUniqueViolation(e)) return fail("Couldn't name the copy. Try again.");
    throw e;
  }
}

export async function deleteScene(sceneId: number): Promise<ActionResult> {
  const designerId = await requireDesignerId();
  if (!isId(sceneId)) return fail(NOT_FOUND);
  const scene = await ownScene(designerId, sceneId);
  if (!scene) return fail(NOT_FOUND);
  if (scene.isDefault) return fail("Built-in scenes can't be deleted.");
  if (scene.isLocked) return fail(LOCKED);
  if (!(await removeScene(designerId, sceneId))) return fail(await whyNot(designerId, sceneId));
  revalidateScenes([sceneId]);
  return ok(null);
}

export async function setSceneClients(sceneId: number, clientIds: number[]): Promise<ActionResult> {
  const designerId = await requireDesignerId();
  const ids = parseIds(clientIds);
  if (!isId(sceneId) || !ids) return fail("That list of clients isn't valid.");
  const scene = await ownScene(designerId, sceneId);
  if (!scene) return fail(NOT_FOUND);
  if (scene.isDefault && scene.clients.some((c) => !ids.includes(c.clientId))) {
    return fail("Built-in scenes can't be unassigned.");
  }
  if (!(await replaceSceneClients(designerId, sceneId, ids, scene.isDefault))) return fail(NOT_FOUND);
  revalidateScenes([sceneId]);
  return ok(null);
}

export async function assignScenes(clientId: number, sceneIds: number[]): Promise<ActionResult> {
  const designerId = await requireDesignerId();
  const ids = parseIds(sceneIds);
  if (!isId(clientId) || !ids) return fail("That list of scenes isn't valid.");
  if (!(await clientExists(clientId))) return fail("That client doesn't exist.");
  await addClientScenes(designerId, clientId, ids);
  revalidateScenes(ids);
  return ok(null);
}

export async function unassignScene(clientId: number, sceneId: number): Promise<ActionResult> {
  const designerId = await requireDesignerId();
  if (!isId(clientId) || !isId(sceneId)) return fail(NOT_FOUND);
  const scene = await ownScene(designerId, sceneId);
  if (!scene) return fail(NOT_FOUND);
  if (scene.isDefault) return fail("Built-in scenes can't be unassigned.");
  await removeAssignment(designerId, clientId, sceneId);
  revalidateScenes([sceneId]);
  return ok(null);
}

export async function renameBridge(address: string, name: string): Promise<ActionResult> {
  await requireDesignerId();
  if (typeof address !== "string" || typeof name !== "string" || address.length > 255) return fail("That bridge doesn't exist.");
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return fail("Give the bridge a name.");
  if (trimmed.length > LIMITS.bridgeName) return fail(`Keep the name to ${LIMITS.bridgeName} characters or fewer.`);
  if (!(await renameBridgeRows(address, trimmed))) return fail("That bridge doesn't exist.");
  revalidatePath("/designer", "layout");
  return ok(null);
}

/**
 * The scene card's on/off switch: the Hue ops for each chosen bridge the scene uses, for the browser to send.
 * On: the scene exactly as it looks on its own (its lights on, the bridge's other lights off), like the editor's
 * live preview. Off: just the scene's own lights off.
 */
export async function sceneSwitchOps(sceneId: number, on: boolean): Promise<ActionResult<{ address: string; ops: HueOp[] }[]>> {
  const scene = await getSceneForEditor(sceneId); // checks the session, the id and that the scene is the designer's
  if (!scene) return fail(NOT_FOUND);
  if (scene.isDefault) return fail(BUILT_IN);
  const selected = new Set(await selectedBridgeAddresses());
  const addresses = [...new Set(scene.loads.map((l) => l.bridgeAddress))].filter((a) => selected.has(a));
  if (addresses.length === 0) return fail("This scene has no lights on the chosen bridges.");
  const byBridge = on === true ? draftOpsByBridge(scene, await listDesignerLights(addresses)) : sceneOffOpsByBridge(scene.loads, addresses);
  return ok([...byBridge].map(([address, ops]) => ({ address, ops })));
}
