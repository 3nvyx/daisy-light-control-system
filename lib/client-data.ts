import "server-only";
import { getAssignedScenes, getClientBridge, getSceneLoadRows, type ClientRecord } from "@/lib/db/queries";
import { resolveSceneLoads, sceneSwatch } from "@/lib/scene";
import { sceneSlugs } from "@/lib/scene-slug";

export type SceneCard = {
  sceneId: number;
  /** The scene's name in its page address: /scenes/<slug>. */
  slug: string;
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
export async function getClientScenes(client: ClientRecord): Promise<SceneCard[]> {
  const [scenes, rows] = await Promise.all([
    getAssignedScenes(client.clientId),
    getSceneLoadRows(client.clientId),
  ]);
  const slugs = sceneSlugs(scenes);
  return scenes.map((s) => {
    const resolved = resolveSceneLoads(rows.filter((r) => r.sceneId === s.sceneId));
    return {
      ...s,
      slug: slugs.get(s.sceneId)!,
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
