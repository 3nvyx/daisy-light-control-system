import { LayoutGrid, Users } from "lucide-react";
import { AppShell, type ShellLink } from "@/components/app-shell";
import { DesignerBridgeProvider } from "@/components/designer/bridge-target";
import { listDesignerBridges, selectedBridgeAddresses } from "@/lib/designer/data";
import { getSessionAccount } from "@/lib/session";

const LINKS: ShellLink[] = [
  { href: "/designer", label: "Scenes", match: "exact", icon: <LayoutGrid aria-hidden className="size-5" /> },
  { href: "/designer/clients", label: "Clients", match: "prefix", icon: <Users aria-hidden className="size-5" /> },
];

// Each page still calls requireDesigner() itself (layouts don't re-run on every navigation).
// The layout reads the session for the account menu, the client bridges, and the ones the designer selected.
export default async function DesignerLayout({ children }: LayoutProps<"/designer">) {
  const account = await getSessionAccount();
  const designer = account?.role === "designer" ? account : null;
  const [firstName = "", ...rest] = designer?.name.trim().split(/\s+/) ?? [];
  const [bridges, selected] = designer ? await Promise.all([listDesignerBridges(), selectedBridgeAddresses()]) : [[], []];
  return (
    <DesignerBridgeProvider bridges={bridges} selected={selected}>
      <AppShell
        homeHref="/designer"
        links={LINKS}
        switchTo={designer?.canSwitch ? "client" : undefined}
        account={designer && { firstName, lastName: rest.join(" "), email: designer.email }}
      >
        {children}
      </AppShell>
    </DesignerBridgeProvider>
  );
}
