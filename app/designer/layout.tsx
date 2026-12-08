import { LayoutGrid, Users } from "lucide-react";
import { AppShell, type ShellLink } from "@/components/app-shell";
import { DesignerBridgeProvider } from "@/components/designer/bridge-target";
import { listDesignerBridges } from "@/lib/designer/data";
import { getSessionAccount } from "@/lib/session";

const LINKS: ShellLink[] = [
  { href: "/designer", label: "Scenes", match: "exact", icon: <LayoutGrid aria-hidden className="size-5" /> },
  { href: "/designer/clients", label: "Clients", match: "prefix", icon: <Users aria-hidden className="size-5" /> },
];

// Each page still calls requireDesigner() itself (layouts don't re-run on every navigation).
// The layout reads the session for the account menu, and the client bridges the editor's "Preview on lights" can drive.
export default async function DesignerLayout({ children }: LayoutProps<"/designer">) {
  const account = await getSessionAccount();
  const designer = account?.role === "designer" ? account : null;
  const [firstName = "", ...rest] = designer?.name.trim().split(/\s+/) ?? [];
  const bridges = designer ? await listDesignerBridges() : [];
  return (
    <DesignerBridgeProvider bridges={bridges}>
      <AppShell
        homeHref="/designer"
        links={LINKS}
        account={designer && { firstName, lastName: rest.join(" "), email: designer.email }}
      >
        {children}
      </AppShell>
    </DesignerBridgeProvider>
  );
}
