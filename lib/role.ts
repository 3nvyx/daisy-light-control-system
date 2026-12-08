import type { Role } from "./demo-accounts";

/** Remembers which role an account with both roles is using. Only picks between roles the database gives it. */
export const ROLE_COOKIE = "daisy_role";

export const homeOf = (role: Role) => (role === "client" ? "/home" : "/designer");

export const otherRole = (role: Role): Role => (role === "client" ? "designer" : "client");

/** The role to use: the chosen one if the account has it, else its first. Null when it has none. */
export function pickRole(roles: readonly Role[], chosen: string | undefined): Role | null {
  return roles.find((r) => r === chosen) ?? roles[0] ?? null;
}
