import { AppShell } from "@/components/app-shell";
import { BridgeProvider } from "@/components/bridge-provider";
import { getCurrentClient } from "@/lib/session";

// Each page still checks the session itself (layouts don't re-run on every navigation).
// The layout only reads it for the account menu.
export default async function ClientLayout({ children }: LayoutProps<"/">) {
  const client = await getCurrentClient();
  return (
    <BridgeProvider>
      <AppShell account={client && { firstName: client.firstName, lastName: client.lastName, email: client.email }}>{children}</AppShell>
    </BridgeProvider>
  );
}
