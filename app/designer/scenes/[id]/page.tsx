import { notFound, redirect } from "next/navigation";
import { SceneEditor } from "@/components/designer/scene-editor/scene-editor";
import { toDraft } from "@/components/designer/scene-editor/draft";
import { getSceneForEditor, listDesignerSceneNames, listEditorLights } from "@/lib/designer/data";
import { requireDesigner } from "@/lib/session";

/**
 * M3 for a saved scene. Built-in scenes (All On, All Off) aren't editable, so they go back to the list.
 * Offers the lights of the selected bridges plus every bridge the scene already uses.
 */
export default async function EditScenePage({ params }: PageProps<"/designer/scenes/[id]">) {
  const { id } = await params;
  const sceneId = Number(id);
  if (!Number.isInteger(sceneId) || sceneId < 1) notFound();
  await requireDesigner();
  const [scene, names] = await Promise.all([getSceneForEditor(sceneId), listDesignerSceneNames()]);
  if (!scene) notFound();
  if (scene.isDefault) redirect("/designer");
  const lights = await listEditorLights(scene.loads.map((l) => l.bridgeAddress));
  // Names are unique (case-insensitive, trimmed): leave this scene's own name out once.
  const own = names.findIndex((n) => n === scene.name);
  const otherNames = names.filter((_, i) => i !== own);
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
