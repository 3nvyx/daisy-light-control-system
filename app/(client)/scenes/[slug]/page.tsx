import { notFound } from "next/navigation";
import { SceneDetail } from "@/components/scene-detail";
import { getClientScenes } from "@/lib/client-data";
import { getClientBridge } from "@/lib/db/queries";
import { requireClient } from "@/lib/session";

export default async function ScenePage({ params }: PageProps<"/scenes/[id]">) {
  const { id } = await params;
  const sceneId = Number(id);
  if (!Number.isInteger(sceneId) || sceneId < 1) notFound();
  const client = await requireClient();
  const [[scene], bridge] = await Promise.all([getClientScenes(client, sceneId), getClientBridge(client.clientId)]);
  if (!scene) notFound();
  return <SceneDetail key={scene.sceneId} scene={scene} bridgeAddress={bridge?.bridgeAddress} />;
}
