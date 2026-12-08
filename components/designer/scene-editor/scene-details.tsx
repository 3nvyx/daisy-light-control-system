"use client";

import { LIMITS } from "@/lib/designer/types";
import { cn } from "@/lib/utils";
import { Card, inputClass } from "./controls";

/** Name (unique) and description. Errors show once the field has been touched or a save was tried. */
export function SceneDetails({
  name,
  description,
  nameError,
  descriptionError,
  readOnly,
  onChange,
}: {
  name: string;
  description: string;
  nameError: string | null;
  descriptionError: string | null;
  readOnly: boolean;
  onChange: (patch: { name?: string; description?: string }) => void;
}) {
  return (
    <Card id="details-title" title="Scene details">
      <div className="mt-4 flex flex-col gap-4">
        <div>
          <label htmlFor="scene-name" className="text-[13px] font-semibold text-muted-foreground">
            Name
          </label>
          <input
            id="scene-name"
            value={name}
            maxLength={LIMITS.sceneName}
            disabled={readOnly}
            autoComplete="off"
            aria-invalid={!!nameError}
            aria-describedby="scene-name-hint"
            onChange={(e) => onChange({ name: e.target.value })}
            className={cn(inputClass, "mt-1.5")}
          />
          <p id="scene-name-hint" className={cn("mt-1.5 text-[13px]", nameError ? "text-danger" : "text-muted-foreground")}>
            {nameError ?? "Must be different from your other scenes."}
          </p>
        </div>
        <div>
          <label htmlFor="scene-description" className="text-[13px] font-semibold text-muted-foreground">
            Description
          </label>
          <textarea
            id="scene-description"
            value={description}
            maxLength={LIMITS.description}
            disabled={readOnly}
            rows={3}
            aria-invalid={!!descriptionError}
            aria-describedby="scene-description-hint"
            onChange={(e) => onChange({ description: e.target.value })}
            className={cn(inputClass, "mt-1.5 h-auto min-h-24 resize-y py-3 leading-snug")}
          />
          <p id="scene-description-hint" className={cn("mt-1.5 text-right text-[12px] tabular-nums", descriptionError ? "text-danger" : "text-muted-foreground")}>
            {descriptionError ?? `${description.length} of ${LIMITS.description}`}
          </p>
        </div>
      </div>
    </Card>
  );
}
