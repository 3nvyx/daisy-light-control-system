import type { Role } from "./demo-accounts";

/**
 * The mode a signed-in account is in: the menu's Operator / Designer switch. Every account may use either mode
 * (a non-designer in Designer mode works as the demo designer: see designerEmailOf in lib/session.ts).
 * A preference, not a permission: the server re-checks the session on every page and action.
 */
export const ROLE_COOKIE = "daisy_role";

export const homeOf = (role: Role) => (role === "client" ? "/home" : "/designer");

export const otherRole = (role: Role): Role => (role === "client" ? "designer" : "client");

/** The role in a cookie or form value; null when missing or unknown (the account's own role applies). */
export function parseRole(value: unknown): Role | null {
  return value === "designer" || value === "client" ? value : null;
}
