import type { Role } from "@/lib/demo-accounts";

// The Designer / Operator switch in the menu: which mode a signed-in account is in. Any account may use either.
// Only a preference (not a permission): the server re-checks the session on every page and action.
export const MODE_COOKIE = "daisy_mode";

/** The mode in a cookie value; null when missing or unknown (the account's own role applies). */
export function parseMode(value: unknown): Role | null {
  return value === "designer" || value === "client" ? value : null;
}

export const homeForRole = (role: Role) => (role === "designer" ? "/designer" : "/home");
