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
  "hover:bg-[#f8fafd] hover:shadow-[0_1px_2px_rgba(60,64,67,0.3)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#a8c7fa]";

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
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center bg-primary px-6">
      <h1 className="sr-only">Sign in to Daisy</h1>
      {/* The page is the logo tile's grey, so the mark sits on it directly. */}
      <DaisyLogo className="mb-10 gap-2.5 text-[22px] [&_svg]:size-10" />
      <div className="w-full max-w-xs" style={{ fontFamily: "Roboto, Arial, sans-serif" }}>
        {errorText && (
          <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
            {errorText}
          </p>
        )}
        {authConfigured && googleConfigured ? (
          <form action={signInWithGoogle}>
            <button type="submit" className={`${googleButton} ${googleHover}`}>
              <GoogleG /> Sign in with Google
            </button>
          </form>
        ) : authConfigured ? (
          // No Google OAuth client in .env: the same button opens the mock account chooser.
          <Link href="/choose-account" className={`${googleButton} ${googleHover}`}>
            <GoogleG /> Sign in with Google
          </Link>
        ) : (
          <>
            <span aria-disabled className={`${googleButton} cursor-not-allowed opacity-50`}>
              <GoogleG /> Sign in with Google
            </span>
            <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs leading-snug text-muted-foreground">
              Sign-in isn’t configured on this deployment. Set AUTH_SECRET.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
