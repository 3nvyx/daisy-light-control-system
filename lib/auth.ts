import "server-only";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { findClientByEmail, recordClientLogin } from "@/lib/db/queries";
import { findDemoAccount } from "@/lib/demo-accounts";

// `next dev` works without setup; deployed builds need AUTH_SECRET (sign-in is disabled without it).
const DEV_ONLY_SECRET = "daisy-local-development-only-secret-not-for-deployments";
const secret = process.env.AUTH_SECRET || (process.env.NODE_ENV === "development" ? DEV_ONLY_SECRET : undefined);

export const authConfigured = Boolean(secret);

// Auth.js v5 with JWT sessions. Mock Google sign-in: the "demo" provider takes only a preset
// account id from the account chooser (no password, no real OAuth) and validates it here.
export const { handlers, auth, signIn, signOut } = NextAuth({
  secret,
  providers: [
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
  session: { strategy: "jwt" },
  pages: { signIn: "/", error: "/" },
});
