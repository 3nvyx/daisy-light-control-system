// The preset accounts on the mock Google account chooser. The role comes with the account.
// Sign-in accepts only these ids; the session stores the email, and every request maps it back here.

export type Role = "client" | "designer";

export type DemoAccount = {
  id: string;
  role: Role;
  name: string;
  /** Must match a seeded row: CLIENT.Email for the client, DESIGNER.Email for the designer. */
  email: string;
  /** Avatar circle colour on the chooser. */
  color: string;
};

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { id: "client", role: "client", name: "Yunting Chen", email: "ychen98@student.cccd.edu", color: "#b45309" },
  { id: "designer", role: "designer", name: "Eric Nguyen", email: "envn001@gmail.com", color: "#3f3f46" },
];

export function findDemoAccount(id: unknown): DemoAccount | null {
  if (typeof id !== "string") return null;
  return DEMO_ACCOUNTS.find((a) => a.id === id) ?? null;
}

export function findDemoAccountByEmail(email: unknown): DemoAccount | null {
  if (typeof email !== "string") return null;
  const e = email.trim().toLowerCase();
  return DEMO_ACCOUNTS.find((a) => a.email === e) ?? null;
}

export const homeFor = (account: DemoAccount) => (account.role === "client" ? "/home" : "/designer");
