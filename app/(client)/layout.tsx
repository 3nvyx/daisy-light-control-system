import { AppShell } from "@/components/app-shell";
import { BridgeProvider } from "@/components/bridge-provider";
import { getClientBridge } from "@/lib/db/queries";
import { getCurrentClient, getSessionAccount } from "@/lib/session";

// Each page still checks the session itself (layouts don't re-run on every navigation).
// The layout reads it for the account menu and for the client's own Hue bridge, which every screen drives.
export default async function ClientLayout({ children }: LayoutProps<"/">) {
  const [client, session] = await Promise.all([getCurrentClient(), getSessionAccount()]);
  const bridge = client ? await getClientBridge(client.clientId) : null;
  return (
    <BridgeProvider bridgeId={bridge?.bridgeAddress ?? null}>
      <AppShell
        account={client && { firstName: client.firstName, lastName: client.lastName, email: client.email }}
        switchTo={session?.canSwitch ? "designer" : undefined}
      >
        {children}
      </AppShell>
    </BridgeProvider>
  );
}
