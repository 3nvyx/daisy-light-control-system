import Link from "next/link";
import { redirect } from "next/navigation";
import { DaisyLogo } from "@/components/daisy-logo";
import { GoogleG } from "@/components/google-logo";
import { signInWithGoogle } from "@/app/login-actions";
import { authConfigured, googleConfigured } from "@/lib/auth";
import { getCurrentClient, getSessionAccount } from "@/lib/session";

const ERRORS: Record<string, string> = {
  "unknown-account": "That account can’t sign in to this demo. Choose one of the demo accounts.",
  CredentialsSignin: "That account can’t sign in to this demo. Choose one of the demo accounts.",
  "not-configured": "Sign-in isn’t configured on this deployment.",
  AccessDenied: "That Google account can’t sign in. Use a verified Google account that is listed as a test user.",
  Configuration: "Google sign-in isn’t set up correctly. Check AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET in .env.",
  "no-client": "This client account has no scenes in the database. Re-run the seed, then sign in again.",
};

const googleHover =
  "hover:bg-[#f8fafd] hover:shadow-[0_1px_2px_rgba(60,64,67,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b57d0]";

const googleButton =
  "flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[#747775] bg-white px-4 text-[14px] font-medium text-[#1f1f1f] transition-[background-color,box-shadow]";

/** P1 Sign in: one centered "Sign in with Google" button (real Google when configured, else the mock chooser). */
export default async function LoginPage({ searchParams }: PageProps<"/">) {
  const account = await getSessionAccount();
  let { error } = await searchParams;
  if (account?.role === "designer") redirect("/designer");
  if (account?.role === "client") {
    if (await getCurrentClient()) redirect("/home");
    error = "no-client"; // signed in, but the CLIENT row is gone: show why instead of looping
  }
  const errorText = error ? (ERRORS[String(error)] ?? "Sign-in didn’t work. Please try again.") : null;

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-background lg:grid lg:grid-cols-[1.1fr_1fr]">
      <section className="relative flex min-h-[46dvh] flex-col overflow-hidden bg-[#111113] px-6 pb-16 pt-8 sm:px-10 lg:m-3 lg:min-h-0 lg:rounded-[32px] lg:px-14 lg:py-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_68%_40%,rgba(245,158,11,0.7)_0%,rgba(180,83,9,0.32)_32%,transparent_62%),radial-gradient(circle_at_18%_92%,rgba(99,102,241,0.28)_0%,transparent_45%)]"
        />
        <DaisyLogo className="relative" />
        <div className="relative my-auto pt-10">
          <h1 className="max-w-[15ch] text-[32px] font-bold leading-[1.1] tracking-[-0.02em] text-white sm:text-[44px] lg:text-[52px]">
            Your lights, set the way your designer intended.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/80 sm:text-[17px]">
            Switch the lighting scenes your designer created for your home.
          </p>
        </div>
      </section>

      <section className="relative -mt-8 flex flex-1 justify-center rounded-t-[32px] bg-background px-6 pb-10 pt-9 sm:px-10 lg:mt-0 lg:items-center lg:rounded-none">
        <div className="w-full max-w-sm">
          <h2 className="text-[28px] font-bold tracking-[-0.02em]">Sign in</h2>
          <p className="mt-2 text-[15px] leading-snug text-muted-foreground">
            Use your Google account to open Daisy. Your access comes with your account.
          </p>

          {errorText && (
            <p role="alert" className="mt-5 rounded-2xl bg-danger-soft px-4 py-3 text-[14px] text-danger">
              {errorText}
            </p>
          )}

          <div className="mt-7" style={{ fontFamily: "Roboto, Arial, sans-serif" }}>
            {authConfigured ? (
              <Link
                href="/choose-account"
                className={`${googleButton} hover:bg-[#f8fafd] hover:shadow-[0_1px_2px_rgba(60,64,67,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a8c7fa]`}
              >
                <GoogleG /> Sign in with Google
              </Link>
            ) : (
              <span aria-disabled className={`${googleButton} cursor-not-allowed opacity-50`}>
                <GoogleG /> Sign in with Google
              </span>
            )}
          </div>
          {!authConfigured && (
            <p className="mt-3 rounded-2xl bg-muted px-4 py-3 text-xs leading-snug text-muted-foreground">
              Sign-in isn’t configured on this deployment. Set AUTH_SECRET.
            </p>
          )}
          <p className="mt-6 text-[13px] text-muted-foreground">Daisy never sees your Google password.</p>
        </div>
      </section>
    </div>
  );
}
