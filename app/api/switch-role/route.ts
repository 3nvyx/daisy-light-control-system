// POST /api/switch-role: the top bar's Switch button, for an account that is both a designer and a client.
// A plain form post, so the browser's own "unsaved changes" warning comes first and the next page starts fresh.
import { cookies } from "next/headers";
import { homeOf, otherRole, ROLE_COOKIE } from "@/lib/role";
import { getSessionAccount } from "@/lib/session";

export async function POST() {
  const account = await getSessionAccount();
  let to = "/";
  if (account?.canSwitch) {
    const role = otherRole(account.role);
    (await cookies()).set(ROLE_COOKIE, role, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
    });
    to = homeOf(role);
  }
  // 303: the browser follows with a GET.
  return new Response(null, { status: 303, headers: { Location: to } });
}
