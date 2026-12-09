"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MODE_COOKIE, homeForRole, parseMode } from "@/lib/mode";
import { getSessionAccount } from "@/lib/session";

/** The menu's Designer / Operator switch: remembers the mode for this browser and opens that mode's home. */
export async function switchMode(formData: FormData) {
  // Reachable by direct POST: only a signed-in account, only a known mode.
  const mode = parseMode(formData.get("mode"));
  if (!mode || !(await getSessionAccount())) redirect("/");
  (await cookies()).set(MODE_COOKIE, mode, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect(homeForRole(mode));
}
