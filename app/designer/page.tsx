import { SceneList } from "@/components/designer/scene-list";
import { listDesignerClients, listDesignerScenes } from "@/lib/designer/data";
import { requireDesigner } from "@/lib/session";

export default async function DesignerScenesPage() {
  await requireDesigner();
  const [scenes, clients] = await Promise.all([listDesignerScenes(), listDesignerClients()]);
  return (
    <SceneList
      scenes={scenes}
      clients={clients.map(({ clientId, firstName, lastName, email }) => ({ clientId, firstName, lastName, email }))}
    />
  );
}
