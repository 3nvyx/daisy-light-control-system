import "server-only";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { findClientByEmail, linkGoogleAccount, recordClientLogin } from "@/lib/db/queries";
import { findDemoAccount } from "@/lib/demo-accounts";

// `next dev` works without setup; deployed builds need AUTH_SECRET (sign-in is disabled without it).
const DEV_ONLY_SECRET = "daisy-local-development-only-secret-not-for-deployments";
const secret = process.env.AUTH_SECRET || (process.env.NODE_ENV === "development" ? DEV_ONLY_SECRET : undefined);

export const authConfigured = Boolean(secret);

/** Real Google sign-in is offered only when the OAuth client is set in .env. */
export const googleConfigured = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);

/** Fits a Google profile value into a VARCHAR(50) name column (1–50 characters). */
const name50 = (value: string | undefined, fallback: string) => (value?.trim() || fallback).slice(0, 50);

// Auth.js v5 with JWT sessions. Two ways in:
// - "google": real Google OAuth. The email is matched to a DESIGNER or CLIENT row; unknown emails become new Clients.
// - "demo": the mock account chooser. Takes only a preset account id (no password) and validates it here.
export const { handlers, auth, signIn, signOut } = NextAuth({
  secret,
  providers: [
    ...(googleConfigured
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID,
            clientSecret: process.env.AUTH_GOOGLE_SECRET,
            // Always show Google's account chooser, even when the browser is already signed in to Google.
            authorization: { params: { prompt: "select_account" } },
          }),
        ]
      : []),
    Credentials({
      id: "demo",
      name: "Demo account",
      credentials: { accountId: {} },
      async authorize(credentials) {
        const account = findDemoAccount(credentials?.accountId);
        if (!account) return null;
        if (account.role === "client") {
          // The client's scenes live in Neon, so the account must still be a seeded CLIENT row.
          if (!(await findClientByEmail(account.email))) return null;
          await recordClientLogin(account.email);
        }
        return { id: account.id, email: account.email, name: account.name };
      },
    }),
  ],
  callbacks: {
    async signIn({ account, profile }) {
      if (account?.provider !== "google") return true;
      // Only a verified Google email may claim a Designer or Client row.
      if (!profile?.email || profile.email_verified !== true || typeof profile.sub !== "string") return false;
      const email = profile.email.toLowerCase();
      const result = await linkGoogleAccount({
        googleId: profile.sub,
        email,
        firstName: name50(profile.given_name as string | undefined, email.split("@")[0]),
        lastName: name50(profile.family_name as string | undefined, "-"),
        avatar: typeof profile.picture === "string" && profile.picture.startsWith("https://") ? profile.picture : null,
      });
      return result !== "conflict";
    },
  },
  session: { strategy: "jwt" },
  pages: { signIn: "/", error: "/" },
});
