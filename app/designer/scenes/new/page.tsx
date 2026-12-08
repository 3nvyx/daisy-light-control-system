import { redirect } from "next/navigation";
import { SceneEditor } from "@/components/designer/scene-editor/scene-editor";
import { uniqueName } from "@/components/designer/scene-editor/draft";
import { listDesignerLights, listDesignerSceneNames, selectedBridgeAddresses } from "@/lib/designer/data";
import type { SceneDraft } from "@/lib/designer/types";
import { requireDesigner } from "@/lib/session";

/**
 * M3 for a scene that doesn't exist yet: an empty draft named "New scene" (or "New scene 2", ...), offering the
 * lights of the bridges selected on the Scenes page. With none selected there's nothing to pick: back to the list.
 */
export default async function NewScenePage() {
  await requireDesigner();
  const selected = await selectedBridgeAddresses();
  if (selected.length === 0) redirect("/designer");
  const [lights, names] = await Promise.all([listDesignerLights(selected), listDesignerSceneNames()]);
  const draft: SceneDraft = { name: uniqueName("New scene", names), description: "", groups: [], loads: [] };
  return <SceneEditor scene={null} initialDraft={draft} lights={lights} otherSceneNames={names} />;
}
