"use client";

import { useFormStatus } from "react-dom";

type Props = { name: string; email: string; roleLabel: string; color: string };

/** One row on the mock account chooser; shows progress while its form's sign-in runs. */
export function AccountButton({ name, email, roleLabel, color }: Props) {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="flex min-h-[64px] w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-[#f2f6fc] focus-visible:bg-[#e8f0fe] focus-visible:outline-none disabled:cursor-progress"
    >
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full text-[14px] font-medium text-white"
        style={{ backgroundColor: color }}
      >
        {name[0]}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-medium text-[#1f1f1f]">{name}</span>
        <span className="block truncate text-[12px] text-[#444746]">{email}</span>
      </span>
      {pending ? (
        <span aria-label="Signing in" className="size-5 shrink-0 animate-spin rounded-full border-2 border-[#0b57d0] border-t-transparent" />
      ) : (
        <span className="shrink-0 rounded-full border border-[#c4c7c5] px-2 py-0.5 text-[11px] font-medium text-[#444746]">{roleLabel}</span>
      )}
    </button>
  );
}
