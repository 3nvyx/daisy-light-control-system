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
  listSceneNames,
  type DesignerSceneLoadRow,
  type LightRow,
  type SceneMeta,
} from "@/lib/db/designer-queries";
import { resolveSceneLoads, sceneBanner, sceneSwatch } from "@/lib/scene";
import { designerEmailOf, requireDesigner } from "@/lib/session";
import { BRIDGE_COOKIE, decodeBridgeCookie } from "./bridge-cookie";
import {
  lightKey,
  type DesignerBridge,
  type DesignerClient,
  type DesignerLight,
  type DesignerSceneSummary,
  type SceneForEditor,
} from "./types";

// Server-only getters for the designer pages. Each one checks the caller is the signed-in designer.

/** The DesignerID the session works as (designerEmailOf). Anyone not in Designer mode is sent to the sign-in page. */
export const requireDesignerId = cache(async (): Promise<number> => {
  const account = await requireDesigner();
  const id = await findDesignerId(designerEmailOf(account));
  if (id === null) redirect("/");
  return id;
});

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
 * The bridges selected in the Scenes page's menu (a cookie), in listDesignerBridges order. Addresses that no
 * longer exist are dropped; [] when none is selected.
 */
export const selectedBridgeAddresses = cache(async (): Promise<string[]> => {
  const [bridges, jar] = await Promise.all([listDesignerBridges(), cookies()]);
  const chosen = new Set(decodeBridgeCookie(jar.get(BRIDGE_COOKIE)?.value));
  return bridges.filter((b) => chosen.has(b.address)).map((b) => b.address);
});

/** Orders bridge addresses as listDesignerBridges does (unknown ones last). */
async function bridgeOrder(): Promise<(address: string) => number> {
  const index = new Map((await listDesignerBridges()).map((b, i) => [b.address, i]));
  return (address) => index.get(address) ?? Number.MAX_SAFE_INTEGER;
}

const byHueDeviceId = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/**
 * The lights on the bridges at `addresses`, one per bridge address and HueDeviceID: by bridge (listDesignerBridges
 * order), then HueDeviceID in numeric order. Named from the bridge's lowest BridgeID's LOAD row.
 */
export async function listDesignerLights(addresses: string[]): Promise<DesignerLight[]> {
  await requireDesignerId();
  const unique = [...new Set(addresses)];
  if (unique.length === 0) return [];
  const [rows, bridges, order] = await Promise.all([listLightRows(unique), listDesignerBridges(), bridgeOrder()]);
  const bridgeName = new Map(bridges.map((b) => [b.address, b.name]));
  return rows
    .map((l) => ({
      key: lightKey(l.bridgeAddress, l.hueDeviceId),
      bridgeAddress: l.bridgeAddress,
      bridgeName: bridgeName.get(l.bridgeAddress) ?? l.bridgeAddress,
      hueDeviceId: l.hueDeviceId,
      name: l.name,
      supportsColor: COLOR_LIGHT_IDS.has(l.hueDeviceId),
    }))
    .sort((a, b) => order(a.bridgeAddress) - order(b.bridgeAddress) || byHueDeviceId(a.hueDeviceId, b.hueDeviceId));
}

/**
 * The lights the scene editor offers: the selected bridges' plus every bridge in `sceneBridgeAddresses` (the
 * bridges a saved scene already uses, so saving never drops its lights on a bridge that isn't selected).
 */
export async function listEditorLights(sceneBridgeAddresses: string[] = []): Promise<DesignerLight[]> {
  const selected = await selectedBridgeAddresses();
  return listDesignerLights([...selected, ...sceneBridgeAddresses]);
}

/** Every one of the designer's scene names, whatever bridges they use (names are unique per designer). */
export async function listDesignerSceneNames(): Promise<string[]> {
  return listSceneNames(await requireDesignerId());
}

type Preview = Pick<DesignerSceneSummary, "lightCount" | "onCount" | "swatch" | "banner">;

/**
 * Light counts, swatch and banner from `rows`. All On / All Off have no SCENE_LOAD rows: they count
 * `builtInLights`, every light on the bridges being previewed.
 */
function preview(scene: Pick<SceneMeta, "name" | "isDefault">, rows: DesignerSceneLoadRow[], builtInLights: LightRow[]): Preview {
  if (scene.isDefault) {
    const allOn = scene.name !== "All Off";
    const lit = allOn ? builtInLights.map(({ hueDeviceId }) => ({ hueDeviceId, on: true, color: NEAR_WHITE, brightness: 100 })) : [];
    return { lightCount: builtInLights.length, onCount: lit.length, swatch: sceneSwatch(lit), banner: sceneBanner(lit) };
  }
  const resolved = resolveSceneLoads(rows);
  return {
    lightCount: resolved.length,
    onCount: resolved.filter((l) => l.on).length,
    swatch: sceneSwatch(resolved),
    banner: sceneBanner(resolved),
  };
}

type SceneLights = { rows: DesignerSceneLoadRow[]; bridgeAddresses: string[] };

/** Every one of the designer's scenes' lights on every bridge, by SceneID, with the bridges each one uses. */
async function sceneLights(designerId: number): Promise<Map<number, SceneLights>> {
  const [rows, order] = await Promise.all([listSceneLoadRows(designerId), bridgeOrder()]);
  return new Map(
    [...Map.groupBy(rows, (r) => r.sceneId)].map(([sceneId, sceneRows]) => [
      sceneId,
      {
        rows: sceneRows,
        bridgeAddresses: [...new Set(sceneRows.map((r) => r.bridgeAddress))].sort((a, b) => order(a) - order(b)),
      },
    ]),
  );
}

const NO_LIGHTS: SceneLights = { rows: [], bridgeAddresses: [] };

/**
 * Tiles for the scene list. By default only the scenes that matter for the bridges selected on the Scenes page:
 * built-ins (All On, All Off: the UI decides whether to show them), scenes with no lights yet, and scenes with
 * at least one light on a selected bridge. With nothing selected that leaves built-ins and empty scenes (the
 * Scenes page asks the designer to pick a bridge). Previews use the scene's lights on the selected bridges (all
 * of its lights when it has none there); built-ins count every light on the selected bridges.
 *
 * `allBridges`: every scene, previewed from all of its lights, built-ins counting every light on every bridge
 * (the clients screen, where any scene can be assigned).
 */
export async function listDesignerScenes({ allBridges = false }: { allBridges?: boolean } = {}): Promise<DesignerSceneSummary[]> {
  const designerId = await requireDesignerId();
  const selected = allBridges ? null : await selectedBridgeAddresses();
  const [scenes, lightsByScene, builtInLights] = await Promise.all([
    listSceneMeta(designerId),
    sceneLights(designerId),
    listLightRows(selected),
  ]);
  const onSelected = (address: string) => selected === null || selected.includes(address);
  return scenes.flatMap((s) => {
    const { rows, bridgeAddresses } = lightsByScene.get(s.sceneId) ?? NO_LIGHTS;
    if (!s.isDefault && bridgeAddresses.length > 0 && !bridgeAddresses.some(onSelected)) return [];
    const shown = rows.filter((r) => onSelected(r.bridgeAddress));
    return [{ ...s, ...preview(s, shown.length > 0 ? shown : rows, builtInLights), bridgeAddresses }];
  });
}

/** One of the designer's scenes, for the editor. Null if it doesn't exist or isn't theirs. */
export async function getSceneForEditor(sceneId: number): Promise<SceneForEditor | null> {
  const designerId = await requireDesignerId();
  if (!Number.isInteger(sceneId) || sceneId <= 0) return null;
  const [scene] = await listSceneMeta(designerId, sceneId);
  if (!scene) return null;
  // Every bridge the scene uses, not only the selected ones: saving replaces the whole scene.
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

/**
 * Every client by name, with bridge status and the designer's scenes assigned to them. Swatches use all of each
 * scene's lights (not the Scenes page's bridge selection); built-ins count every light on every bridge.
 */
export async function listDesignerClients(): Promise<DesignerClient[]> {
  const designerId = await requireDesignerId();
  const [clients, assignments, scenes, lightsByScene, allLights] = await Promise.all([
    listClientRows(),
    listAssignmentRows(designerId),
    listSceneMeta(designerId),
    sceneLights(designerId),
    listLightRows(),
  ]);
  const previews = new Map(
    scenes.map((s) => [s.sceneId, preview(s, (lightsByScene.get(s.sceneId) ?? NO_LIGHTS).rows, allLights)]),
  );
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
