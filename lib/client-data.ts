import "server-only";
import { getAssignedScenes, getClientBridge, getSceneLoadRows, type ClientRecord } from "@/lib/db/queries";
import { resolveSceneLoads, sceneSwatch } from "@/lib/scene";

export type SceneCard = {
  sceneId: number;
  name: string;
  description: string | null;
  isDefault: boolean;
  isFavorite: boolean;
  transitionTime: number;
  groupCount: number;
  designer: string;
  lightCount: number;
  onCount: number;
  swatch: string;
};

/** Every scene assigned to the client, with a colour preview built from its resolved loads. */
export async function getClientScenes(client: ClientRecord, sceneId?: number): Promise<SceneCard[]> {
  const [scenes, rows] = await Promise.all([
    getAssignedScenes(client.clientId, sceneId),
    getSceneLoadRows(client.clientId, sceneId),
  ]);
  return scenes.map((s) => {
    const resolved = resolveSceneLoads(rows.filter((r) => r.sceneId === s.sceneId));
    return {
      ...s,
      lightCount: resolved.length,
      onCount: resolved.filter((l) => l.on).length,
      swatch: sceneSwatch(resolved),
    };
  });
}

export async function getHomeData(client: ClientRecord) {
  const [bridge, scenes] = await Promise.all([getClientBridge(client.clientId), getClientScenes(client)]);
  return { bridge, scenes };
}
