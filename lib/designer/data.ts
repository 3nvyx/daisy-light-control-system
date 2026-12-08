import "server-only";
import { cookies } from "next/headers";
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
import { resolveSceneLoads, sceneBanner, sceneSwatch } from "@/lib/scene";
import { requireDesigner } from "@/lib/session";
import { BRIDGE_COOKIE } from "./bridge-cookie";
import type { DesignerBridge, DesignerClient, DesignerLight, DesignerSceneSummary, SceneForEditor } from "./types";

// Server-only getters for the designer pages. Each one checks the caller is the signed-in designer.

/** The signed-in designer's DesignerID. Anyone else is sent to the sign-in page. */
export const requireDesignerId = cache(async (): Promise<number> => {
  const account = await requireDesigner();
  const id = await findDesignerId(account.email);
  if (id === null) redirect("/");
  return id;
});

/** Lights on the chosen bridge the designer can use, one per HueDeviceID. */
export async function listDesignerLights(): Promise<DesignerLight[]> {
  await requireDesignerId();
  const address = await selectedBridgeAddress();
  return (await listLightRows(address)).map((l) => ({ ...l, supportsColor: COLOR_LIGHT_IDS.has(l.hueDeviceId) }));
}

/** The bridges the designer can work on: one per BridgeAddress, named, with the clients whose bridge it is. */
export const listDesignerBridges = cache(async (): Promise<DesignerBridge[]> => {
  await requireDesignerId();
  const byAddress = Map.groupBy(await listBridgeRows(), (r) => r.address);
  return [...byAddress].map(([address, rows]) => ({
    address,
    name: rows.find((r) => r.name?.trim())?.name?.trim() ?? address,
    clients: rows.map((r) => r.clientName),
  }));
});

/**
 * The bridge chosen in the Scenes page's menu (a cookie), or null when none is chosen (or it no longer exists).
 * With none chosen, reads fall back to the lowest BridgeID's rows (every bridge has the same lights).
 */
export const selectedBridgeAddress = cache(async (): Promise<string | null> => {
  const [bridges, jar] = await Promise.all([listDesignerBridges(), cookies()]);
  const chosen = jar.get(BRIDGE_COOKIE)?.value;
  return bridges.find((b) => b.address === chosen)?.address ?? null;
});

type Preview = Pick<DesignerSceneSummary, "lightCount" | "onCount" | "swatch" | "banner">;

/** Light counts, swatch and banner. All On / All Off have no SCENE_LOAD rows: they count every light. */
function preview(scene: Pick<SceneMeta, "name" | "isDefault">, rows: DesignerSceneLoadRow[], lightIds: string[]): Preview {
  if (scene.isDefault) {
    const allOn = scene.name !== "All Off";
    const lit = allOn ? lightIds.map((hueDeviceId) => ({ hueDeviceId, on: true, color: NEAR_WHITE, brightness: 100 })) : [];
    return { lightCount: lightIds.length, onCount: lit.length, swatch: sceneSwatch(lit), banner: sceneBanner(lit) };
  }
  const resolved = resolveSceneLoads(rows);
  return {
    lightCount: resolved.length,
    onCount: resolved.filter((l) => l.on).length,
    swatch: sceneSwatch(resolved),
    banner: sceneBanner(resolved),
  };
}

/** Previews of all the designer's scenes, by SceneID. */
async function scenePreviews(designerId: number, scenes: SceneMeta[]): Promise<Map<number, Preview>> {
  const address = await selectedBridgeAddress();
  const [rows, lights] = await Promise.all([listSceneLoadRows(designerId, address), listLightRows(address)]);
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
  const { groups, loads } = await getSceneContent(sceneId, await selectedBridgeAddress());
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
