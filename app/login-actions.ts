"use server";

import { AuthError } from "next-auth";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authConfigured, googleConfigured, signIn, signOut } from "@/lib/auth";
import { findDemoAccount, homeFor } from "@/lib/demo-accounts";
import { ROLE_COOKIE } from "@/lib/role";

/** Real Google sign-in. Lands on "/", which sends designers to /designer and clients to /home. */
export async function signInWithGoogle() {
  if (!authConfigured || !googleConfigured) redirect("/?error=not-configured");
  await signIn("google", { redirectTo: "/" }); // throws Next's redirect to Google
}

/** Mock Google sign-in: signs straight in as one of the preset accounts. */
export async function signInAs(accountId: string) {
  // Reachable by direct POST, so never trust the id: only preset accounts may sign in.
  const account = findDemoAccount(accountId);
  if (!account) redirect("/?error=unknown-account");
  if (!authConfigured) redirect("/?error=not-configured");
  try {
    await signIn("demo", { accountId: account.id, redirectTo: homeFor(account) });
  } catch (e) {
    if (e instanceof AuthError) redirect(`/?error=${e.type === "CredentialsSignin" ? "unknown-account" : "sign-in"}`);
    throw e; // signIn's own redirect
  }
}

/** Clears the session cookie. The caller does a full page load afterwards so in-memory bridge state resets too. */
export async function signOutAction() {
  (await cookies()).delete(ROLE_COOKIE); // the next account starts in its own role
  if (authConfigured) await signOut({ redirect: false });
}
