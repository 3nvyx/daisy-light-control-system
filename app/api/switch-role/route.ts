// POST /api/switch-role: the menu's Operator / Designer switch. Any signed-in account may use either mode.
// A plain form post, so the browser's own "unsaved changes" warning comes first and the next page starts fresh.
// The form sends `role` (the mode to open); without it, the account switches to the other mode.
import { cookies } from "next/headers";
import { homeOf, otherRole, parseRole, ROLE_COOKIE } from "@/lib/role";
import { getSessionAccount } from "@/lib/session";

export async function POST(request: Request) {
  const account = await getSessionAccount();
  let to = "/";
  if (account) {
    const form = await request.formData().catch(() => null);
    const role = parseRole(form?.get("role")) ?? otherRole(account.role);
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
