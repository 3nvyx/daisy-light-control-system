import { HomeScreen } from "@/components/home-screen";
import { getHomeData } from "@/lib/client-data";
import { requireClient } from "@/lib/session";

export default async function HomePage() {
  const client = await requireClient();
  const { bridge, scenes } = await getHomeData(client);
  return (
    <HomeScreen
      client={{ firstName: client.firstName }}
      bridge={bridge && { bridgeAddress: bridge.bridgeAddress, lightCount: bridge.lightIds.length }}
      scenes={scenes}
    />
  );
}
