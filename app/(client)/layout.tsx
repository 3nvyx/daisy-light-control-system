import { AppShell } from "@/components/app-shell";
import { BridgeProvider } from "@/components/bridge-provider";
import { HeaderBridgeStatus } from "@/components/bridge-status";
import { BRIDGE_ID, LIGHTS } from "@/lib/bridge/lights";
import { getClientBridge } from "@/lib/db/queries";
import { getCurrentClient } from "@/lib/session";

// Each page still checks the session itself (layouts don't re-run on every navigation).
// The layout reads it for the account menu and for the client's own Hue bridge, which every screen drives.
// For now every client drives the shared demo bridge: a client with no HUE_BRIDGE row (a new Google sign-in)
// falls back to it, so everyone sees the same lights and its connection status in the header.
export default async function ClientLayout({ children }: LayoutProps<"/">) {
  const client = await getCurrentClient();
  const bridge = client ? await getClientBridge(client.clientId) : null;
  return (
    <BridgeProvider bridgeId={client ? (bridge?.bridgeAddress ?? BRIDGE_ID) : null}>
      <AppShell
        account={client && { firstName: client.firstName, lastName: client.lastName, email: client.email }}
        mode="client"
        status={client && <HeaderBridgeStatus lightCount={bridge ? bridge.lightIds.length : LIGHTS.length} />}
      >
        {children}
      </AppShell>
    </BridgeProvider>
  );
}
