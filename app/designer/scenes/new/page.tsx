import { SceneEditor } from "@/components/designer/scene-editor/scene-editor";
import { uniqueName } from "@/components/designer/scene-editor/draft";
import { listDesignerLights, listDesignerScenes } from "@/lib/designer/data";
import type { SceneDraft } from "@/lib/designer/types";
import { requireDesigner } from "@/lib/session";

/** M3 for a scene that doesn't exist yet: an empty draft named "New scene" (or "New scene 2", ...). */
export default async function NewScenePage() {
  await requireDesigner();
  const [lights, scenes] = await Promise.all([listDesignerLights(), listDesignerScenes()]);
  const names = scenes.map((s) => s.name);
  const draft: SceneDraft = { name: uniqueName("New scene", names), description: "", groups: [], loads: [] };
  return <SceneEditor scene={null} initialDraft={draft} lights={lights} otherSceneNames={names} />;
}
