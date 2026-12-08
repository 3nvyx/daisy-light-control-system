import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth, authConfigured } from "@/lib/auth";
import { findClientByEmail, findDesignerByEmail } from "@/lib/db/queries";
import { findDemoAccountByEmail, type Role } from "@/lib/demo-accounts";
import { pickRole, ROLE_COOKIE } from "@/lib/role";

export type SessionAccount = {
  role: Role;
  name: string;
  email: string;
  /** The account is both a designer and a client, and can switch between them. */
  canSwitch: boolean;
};

/**
 * The signed-in account in its current role, or null. An email's roles are its DESIGNER and CLIENT rows; with both,
 * the role cookie picks one (designer until it's set). A preset demo account always has its own role, and starts in
 * it. Unknown emails count as signed out.
 */
export const getSessionAccount = cache(async (): Promise<SessionAccount | null> => {
  await connection(); // always per request, even when auth isn't configured at build time
  if (!authConfigured) return null;
  const email = (await auth())?.user?.email;
  if (!email) return null;
  const demo = findDemoAccountByEmail(email);
  const [designer, client, jar] = await Promise.all([findDesignerByEmail(email), findClientByEmail(email), cookies()]);
  const names = new Map<Role, string>();
  if (demo) names.set(demo.role, demo.name);
  if (designer && !names.has("designer")) names.set("designer", designer.name);
  if (client && !names.has("client")) names.set("client", `${client.firstName} ${client.lastName}`);
  const role = pickRole([...names.keys()], jar.get(ROLE_COOKIE)?.value);
  if (!role) return null;
  return { role, name: names.get(role)!, email: email.trim().toLowerCase(), canSwitch: names.size > 1 };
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
