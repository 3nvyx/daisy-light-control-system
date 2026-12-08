import { notFound, redirect } from "next/navigation";
import { SceneEditor } from "@/components/designer/scene-editor/scene-editor";
import { toDraft } from "@/components/designer/scene-editor/draft";
import { getSceneForEditor, listDesignerLights, listDesignerScenes } from "@/lib/designer/data";
import { requireDesigner } from "@/lib/session";

/** M3 for a saved scene. Built-in scenes (All On, All Off) aren't editable, so they go back to the list. */
export default async function EditScenePage({ params }: PageProps<"/designer/scenes/[id]">) {
  const { id } = await params;
  const sceneId = Number(id);
  if (!Number.isInteger(sceneId) || sceneId < 1) notFound();
  await requireDesigner();
  const [scene, lights, scenes] = await Promise.all([getSceneForEditor(sceneId), listDesignerLights(), listDesignerScenes()]);
  if (!scene) notFound();
  if (scene.isDefault) redirect("/designer");
  const otherNames = scenes.filter((s) => s.sceneId !== scene.sceneId).map((s) => s.name);
  // Keyed by scene only: saving revalidates this page, and that must not reset the editor mid-session.
  return (
    <SceneEditor
      key={scene.sceneId}
      scene={scene}
      initialDraft={toDraft(scene)}
      lights={lights}
      otherSceneNames={otherNames}
    />
  );
}
