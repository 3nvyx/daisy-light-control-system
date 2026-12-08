import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { SceneDetail } from "@/components/scene-detail";
import { getClientScenes } from "@/lib/client-data";
import { getClientBridge } from "@/lib/db/queries";
import { requireClient } from "@/lib/session";

/** The client's scenes, loaded once per request for both the tab title and the page. */
const loadScenes = cache(async () => {
  const client = await requireClient();
  return { client, scenes: await getClientScenes(client) };
});

function decode(param: string) {
  try {
    return decodeURIComponent(param);
  } catch {
    return param;
  }
}

async function findScene(param: string) {
  const slug = decode(param).normalize("NFC");
  const { client, scenes } = await loadScenes();
  const scene = scenes.find((s) => s.slug.normalize("NFC") === slug);
  // Old links used the scene's id (/scenes/4).
  const byId = scene ? undefined : scenes.find((s) => String(s.sceneId) === slug);
  return { client, scene, byId };
}

export async function generateMetadata({ params }: PageProps<"/scenes/[slug]">): Promise<Metadata> {
  const { scene } = await findScene((await params).slug);
  return scene ? { title: `${scene.name} | Daisy` } : {};
}

export default async function ScenePage({ params }: PageProps<"/scenes/[slug]">) {
  const { client, scene, byId } = await findScene((await params).slug);
  if (byId) redirect(`/scenes/${encodeURIComponent(byId.slug)}`);
  if (!scene) notFound();
  const bridge = await getClientBridge(client.clientId);
  return <SceneDetail key={scene.sceneId} scene={scene} bridgeAddress={bridge?.bridgeAddress} />;
}
