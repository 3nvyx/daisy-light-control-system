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
  replaceSceneClients,
  sceneNameTaken,
  updateScene,
  updateSceneLocked,
} from "@/lib/db/designer-queries";
import { getSceneForEditor, requireDesignerId } from "@/lib/designer/data";
import type { ActionResult, SceneDraft, SceneForEditor } from "@/lib/designer/types";
import { copyName, isId, parseIds, validateDraft } from "@/lib/designer/validate";

// Every action re-checks the session and its arguments: Server Actions are reachable by direct POST.

const DUPLICATE_NAME = "A scene with that name already exists.";
const NOT_FOUND = "That scene doesn't exist.";
const BUILT_IN = "Built-in scenes can't be changed.";
const LOCKED = "This scene is locked. Unlock it first.";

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

async function knownLightIds() {
  return new Set((await listLightRows()).map((l) => l.hueDeviceId));
}

/** The designer's scene, or null. */
async function ownScene(designerId: number, sceneId: number) {
  const [scene] = await listSceneMeta(designerId, sceneId);
  return scene ?? null;
}

export async function createScene(draft: SceneDraft): Promise<ActionResult<{ sceneId: number }>> {
  const designerId = await requireDesignerId();
  const valid = validateDraft(draft, await knownLightIds());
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

export async function saveScene(sceneId: number, draft: SceneDraft): Promise<ActionResult<SceneForEditor>> {
  const designerId = await requireDesignerId();
  if (!isId(sceneId)) return fail(NOT_FOUND);
  const current = await getSceneForEditor(sceneId);
  if (!current) return fail(NOT_FOUND);
  if (current.isDefault) return fail(BUILT_IN);
  if (current.isLocked) return fail(LOCKED);
  const valid = validateDraft(draft, await knownLightIds());
  if (!valid.ok) return valid;
  if (await sceneNameTaken(designerId, valid.value.name, sceneId)) return fail(DUPLICATE_NAME);
  const { name, description, groups, loads } = current;
  try {
    if (!(await updateScene(designerId, sceneId, valid.value, { name, description, groups, loads }))) return fail(LOCKED);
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
  if (!(await removeScene(designerId, sceneId))) return fail(LOCKED);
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
