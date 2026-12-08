import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { COLOR_LIGHT_IDS, NEAR_WHITE } from "@/lib/bridge/lights";
import {
  findDesignerId,
  getSceneContent,
  listAssignmentRows,
  listBridgeRows,
  listClientRows,
  listLightRows,
  listSceneLoadRows,
  listSceneMeta,
  type DesignerSceneLoadRow,
  type SceneMeta,
} from "@/lib/db/designer-queries";
import { resolveSceneLoads, sceneSwatch } from "@/lib/scene";
import { requireDesigner } from "@/lib/session";
import type { DesignerBridge, DesignerClient, DesignerLight, DesignerSceneSummary, SceneForEditor } from "./types";

// Server-only getters for the designer pages. Each one checks the caller is the signed-in designer.

/** The signed-in designer's DesignerID. Anyone else is sent to the sign-in page. */
export const requireDesignerId = cache(async (): Promise<number> => {
  const account = await requireDesigner();
  const id = await findDesignerId(account.email);
  if (id === null) redirect("/");
  return id;
});

/** Lights the designer can use, one per HueDeviceID. */
export async function listDesignerLights(): Promise<DesignerLight[]> {
  await requireDesignerId();
  return (await listLightRows()).map((l) => ({ ...l, supportsColor: COLOR_LIGHT_IDS.has(l.hueDeviceId) }));
}

/** Bridges to preview on: one per BridgeAddress, with the clients whose bridge it is. */
export async function listDesignerBridges(): Promise<DesignerBridge[]> {
  await requireDesignerId();
  const byAddress = Map.groupBy(await listBridgeRows(), (r) => r.address);
  return [...byAddress].map(([address, rows]) => ({ address, clients: rows.map((r) => r.clientName) }));
}

type Preview = Pick<DesignerSceneSummary, "lightCount" | "onCount" | "swatch">;

/** Light counts and swatch. All On / All Off have no SCENE_LOAD rows: they count every light. */
function preview(scene: Pick<SceneMeta, "name" | "isDefault">, rows: DesignerSceneLoadRow[], lightIds: string[]): Preview {
  if (scene.isDefault) {
    const allOn = scene.name !== "All Off";
    const lit = allOn ? lightIds.map((hueDeviceId) => ({ hueDeviceId, on: true, color: NEAR_WHITE, brightness: 100 })) : [];
    return { lightCount: lightIds.length, onCount: lit.length, swatch: sceneSwatch(lit) };
  }
  const resolved = resolveSceneLoads(rows);
  return { lightCount: resolved.length, onCount: resolved.filter((l) => l.on).length, swatch: sceneSwatch(resolved) };
}

/** Previews of all the designer's scenes, by SceneID. */
async function scenePreviews(designerId: number, scenes: SceneMeta[]): Promise<Map<number, Preview>> {
  const [rows, lights] = await Promise.all([listSceneLoadRows(designerId), listLightRows()]);
  const lightIds = lights.map((l) => l.hueDeviceId);
  const bySceneId = Map.groupBy(rows, (r) => r.sceneId);
  return new Map(scenes.map((s) => [s.sceneId, preview(s, bySceneId.get(s.sceneId) ?? [], lightIds)]));
}

/** The scene list: All On, All Off, then the rest by name. */
export async function listDesignerScenes(): Promise<DesignerSceneSummary[]> {
  const designerId = await requireDesignerId();
  const scenes = await listSceneMeta(designerId);
  const previews = await scenePreviews(designerId, scenes);
  return scenes.map((s) => ({ ...s, ...previews.get(s.sceneId)! }));
}

/** One of the designer's scenes, for the editor. Null if it doesn't exist or isn't theirs. */
export async function getSceneForEditor(sceneId: number): Promise<SceneForEditor | null> {
  const designerId = await requireDesignerId();
  if (!Number.isInteger(sceneId) || sceneId <= 0) return null;
  const [scene] = await listSceneMeta(designerId, sceneId);
  if (!scene) return null;
  const { groups, loads } = await getSceneContent(sceneId);
  return {
    sceneId: scene.sceneId,
    name: scene.name,
    description: scene.description ?? "",
    isDefault: scene.isDefault,
    isLocked: scene.isLocked,
    lastModified: scene.lastModified,
    groups,
    loads,
  };
}

/** Every client by name, with bridge status and the designer's scenes assigned to them. */
export async function listDesignerClients(): Promise<DesignerClient[]> {
  const designerId = await requireDesignerId();
  const [clients, assignments, scenes] = await Promise.all([
    listClientRows(),
    listAssignmentRows(designerId),
    listSceneMeta(designerId),
  ]);
  const previews = await scenePreviews(designerId, scenes);
  const sceneById = new Map(scenes.map((s) => [s.sceneId, s]));
  const byClient = Map.groupBy(assignments, (a) => a.clientId);
  return clients.map((c) => ({
    ...c,
    scenes: (byClient.get(c.clientId) ?? []).map((a) => {
      const scene = sceneById.get(a.sceneId)!;
      return {
        sceneId: a.sceneId,
        name: scene.name,
        isDefault: scene.isDefault,
        isFavorite: a.isFavorite,
        transitionTime: a.transitionTime,
        assignedDate: a.assignedDate,
        swatch: previews.get(a.sceneId)!.swatch,
      };
    }),
  }));
}
