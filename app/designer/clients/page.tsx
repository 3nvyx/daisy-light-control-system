import { ClientsScreen } from "@/components/designer/clients-screen";
import { listDesignerClients, listDesignerScenes } from "@/lib/designer/data";
import { requireDesigner } from "@/lib/session";

/** M4: clients and their assigned scenes. ?client=<id> selects one. */
export default async function DesignerClientsPage({ searchParams }: PageProps<"/designer/clients">) {
  await requireDesigner();
  const raw = (await searchParams).client;
  const parsed = Number(Array.isArray(raw) ? raw[0] : raw);
  const selectedId = Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  const [clients, scenes] = await Promise.all([listDesignerClients(), listDesignerScenes()]);
  return <ClientsScreen clients={clients} scenes={scenes} selectedId={selectedId} />;
}
