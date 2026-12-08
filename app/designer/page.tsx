import { PencilRuler } from "lucide-react";
import { NoteScreen } from "@/components/note-screen";
import { SignOutButton } from "@/components/sign-out-button";
import { requireDesigner } from "@/lib/session";

export default async function DesignerPage() {
  const designer = await requireDesigner();
  return (
    <NoteScreen
      icon={<PencilRuler className="size-4" />}
      title="Designer workspace coming soon"
      actions={<SignOutButton />}
    >
      <p>Signed in as {designer.name}.</p>
      <p className="mt-3">
        Designers will create scenes and assign them to clients here. This demo shows the client side, so sign out and choose the
        client account to try it.
      </p>
    </NoteScreen>
  );
}
