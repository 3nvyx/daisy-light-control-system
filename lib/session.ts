import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth, authConfigured } from "@/lib/auth";
import { createOperatorClient, ensureDemoSetup, findClientByEmail, findDesignerByEmail } from "@/lib/db/queries";
import { DEMO_ACCOUNTS, findDemoAccountByEmail, type Role } from "@/lib/demo-accounts";
import { parseRole, ROLE_COOKIE } from "@/lib/role";

/**
 * `role` is the mode the account is in now (the Designer / Operator switch in the menu); `homeRole` is the
 * role its email gives it. Everyone may use either mode.
 */
export type SessionAccount = { role: Role; homeRole: Role; name: string; email: string };

/** The account's own role from its email, or null when the email isn't known. */
async function homeAccount(email: string): Promise<{ role: Role; name: string; email: string } | null> {
  const demo = findDemoAccountByEmail(email);
  if (demo) return demo;
  const designer = await findDesignerByEmail(email);
  if (designer) return { role: "designer", ...designer };
  const client = await findClientByEmail(email);
  return client && { role: "client", email: client.email, name: `${client.firstName} ${client.lastName}` };
}

/**
 * The signed-in account, or null. A preset demo account keeps its role; any other email (real Google sign-in)
 * gets its role from the DESIGNER or CLIENT table. Unknown emails count as signed out. The mode cookie, when
 * set, overrides the role.
 */
export const getSessionAccount = cache(async (): Promise<SessionAccount | null> => {
  await connection(); // always per request, even when auth isn't configured at build time
  if (!authConfigured) return null;
  const email = (await auth())?.user?.email;
  if (!email) return null;
  const [home, jar] = await Promise.all([homeAccount(email), cookies()]);
  if (!home) return null;
  const mode = parseRole(jar.get(ROLE_COOKIE)?.value);
  return { role: mode ?? home.role, homeRole: home.role, name: home.name, email: home.email };
});

/**
 * Whose designer account the session works as: a designer's own, and for anyone else in Designer mode the
 * demo designer's, so everyone sees and edits the shared demo scenes.
 */
export function designerEmailOf(account: SessionAccount): string {
  if (account.homeRole === "designer") return account.email;
  return DEMO_ACCOUNTS.find((a) => a.role === "designer")?.email ?? account.email;
}

/**
 * The signed-in CLIENT row, or null (signed out, in Designer mode, or row missing).
 * Also hands a client with no bridge the demo set-up (ensureDemoSetup) before anything reads their data:
 * the layout and the page share this cached call, so neither renders without it.
 */
export const getCurrentClient = cache(async () => {
  const account = await getSessionAccount();
  if (account?.role !== "client") return null;
  let client = await findClientByEmail(account.email);
  // A designer in Operator mode gets an operator account of their own on first use.
  if (!client && account.homeRole === "designer") {
    await createOperatorClient(account.email, account.name);
    client = await findClientByEmail(account.email);
  }
  if (client && !client.hasBridge) await ensureDemoSetup(client.clientId);
  return client;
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
