import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth, authConfigured } from "@/lib/auth";
import { findClientByEmail, findDesignerByEmail } from "@/lib/db/queries";
import { findDemoAccountByEmail, type Role } from "@/lib/demo-accounts";

export type SessionAccount = { role: Role; name: string; email: string };

/**
 * The signed-in account (role included), or null. A preset demo account keeps its role; any other
 * email (real Google sign-in) gets its role from the DESIGNER or CLIENT table. Unknown emails count as signed out.
 */
export const getSessionAccount = cache(async (): Promise<SessionAccount | null> => {
  await connection(); // always per request, even when auth isn't configured at build time
  if (!authConfigured) return null;
  const email = (await auth())?.user?.email;
  if (!email) return null;
  const demo = findDemoAccountByEmail(email);
  if (demo) return demo;
  const designer = await findDesignerByEmail(email);
  if (designer) return { role: "designer", ...designer };
  const client = await findClientByEmail(email);
  return client && { role: "client", email: client.email, name: `${client.firstName} ${client.lastName}` };
});

/** The signed-in CLIENT row, or null (signed out, signed in as the designer, or row missing). */
export const getCurrentClient = cache(async () => {
  const account = await getSessionAccount();
  return account?.role === "client" ? findClientByEmail(account.email) : null;
});

export async function requireClient() {
  const client = await getCurrentClient();
  if (!client) redirect("/");
  return client;
}

export async function requireDesigner() {
  const account = await getSessionAccount();
  if (account?.role !== "designer") redirect("/");
  return account;
}
