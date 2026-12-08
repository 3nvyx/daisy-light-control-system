import { EditorSkeleton } from "@/components/designer/scene-editor/editor-skeleton";

// Shown at once when a scene tile is opened, while the scene loads. Mirrors the editor's columns.
export default function Loading() {
  return <EditorSkeleton label="Loading scene" />;
}
