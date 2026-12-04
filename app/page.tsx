import Link from "next/link";
import { redirect } from "next/navigation";
import { DaisyLogo } from "@/components/daisy-logo";
import { GoogleG } from "@/components/google-logo";
import { authConfigured } from "@/lib/auth";
import { getCurrentClient, getSessionAccount } from "@/lib/session";

const ERRORS: Record<string, string> = {
  "unknown-account": "That account can’t sign in to this demo. Choose one of the demo accounts.",
  CredentialsSignin: "That account can’t sign in to this demo. Choose one of the demo accounts.",
  "not-configured": "Sign-in isn’t configured on this deployment.",
  "no-client": "This client account has no scenes in the database. Re-run the seed, then sign in again.",
};

const googleButton =
  "flex h-11 w-full items-center justify-center gap-2.5 rounded-full border border-[#747775] bg-white px-4 text-[14px] font-medium text-[#1f1f1f] transition-[background-color,box-shadow]";

/** P1 Sign in: one "Sign in with Google" button that opens the mock account chooser. */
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
    <div className="flex min-h-dvh flex-1 flex-col bg-background lg:grid lg:grid-cols-2">
      <section className="relative flex min-h-[46dvh] flex-col overflow-hidden bg-[#18181b] px-6 pb-16 pt-8 sm:px-10 lg:min-h-dvh lg:px-14 lg:py-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_60%_45%,rgba(245,158,11,0.78)_0%,rgba(180,83,9,0.36)_34%,transparent_64%)]"
        />
        <DaisyLogo className="relative" />
        <div className="relative my-auto pt-10">
          <h1 className="max-w-[15ch] text-[30px] font-semibold leading-[1.15] tracking-[-0.01em] text-white sm:text-[40px] lg:text-[48px]">
            Your lights, set the way your designer intended.
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/75 sm:text-[17px]">
            Switch the lighting scenes your designer created for your home.
          </p>
        </div>
      </section>

      <section className="relative -mt-8 flex flex-1 justify-center rounded-t-[32px] bg-background px-6 pb-10 pt-8 sm:px-10 lg:mt-0 lg:items-center lg:rounded-none">
        <div className="w-full max-w-sm">
          <h2 className="text-[24px] font-semibold tracking-[-0.01em]">Sign in</h2>
          <p className="mt-2 text-[15px] leading-snug text-muted-foreground">
            Use your Google account to open Daisy. Your access comes with your account.
          </p>

          {errorText && (
            <p role="alert" className="mt-5 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
              {errorText}
            </p>
          )}

          <div className="mt-6" style={{ fontFamily: "Roboto, Arial, sans-serif" }}>
            {authConfigured ? (
              <Link
                href="/choose-account"
                className={`${googleButton} hover:bg-[#f8fafd] hover:shadow-[0_1px_2px_rgba(60,64,67,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b57d0]`}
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
            <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs leading-snug text-muted-foreground">
              Sign-in isn’t configured on this deployment. Set AUTH_SECRET.
            </p>
          )}
          <p className="mt-6 text-xs text-muted-foreground">Daisy never sees your Google password.</p>
        </div>
      </section>
    </div>
  );
}
