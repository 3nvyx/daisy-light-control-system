import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { auth, authConfigured } from "@/lib/auth";
import { findClientByEmail } from "@/lib/db/queries";
import { findDemoAccountByEmail, type DemoAccount } from "@/lib/demo-accounts";

/** The signed-in preset account (role included), or null. Unknown emails count as signed out. */
export const getSessionAccount = cache(async (): Promise<DemoAccount | null> => {
  await connection(); // always per request, even when auth isn't configured at build time
  if (!authConfigured) return null;
  const session = await auth();
  return findDemoAccountByEmail(session?.user?.email);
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
