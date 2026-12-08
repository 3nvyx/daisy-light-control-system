import type { Metadata } from "next";
import Link from "next/link";
import { signInAs } from "@/app/login-actions";
import { GoogleG } from "@/components/google-logo";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { AccountButton } from "./account-button";

export const metadata: Metadata = { title: "Choose an account (demo)" };

const ROLE_LABEL = { client: "Client", designer: "Designer" } as const;

/** Mock Google account chooser. Picking an account signs straight in; nothing is typed. */
export default function ChooseAccountPage() {
  return (
    <div
      className="flex min-h-dvh flex-1 flex-col bg-[#1e1f20] sm:items-center sm:justify-center sm:bg-[#0e0e0e] sm:p-6"
      style={{ fontFamily: "Roboto, Arial, sans-serif" }}
    >
      <div className="w-full flex-1 bg-[#1e1f20] px-6 pb-8 pt-8 sm:max-w-[480px] sm:flex-none sm:rounded-[28px] sm:p-10 md:grid md:max-w-[960px] md:grid-cols-2 md:gap-x-12">
        <div>
          <div className="flex items-center gap-2 text-[14px] text-[#c4c7c5]">
            <GoogleG className="size-6" />
            Sign in with Google
          </div>
          <h1 className="mt-6 text-[28px] leading-9 font-normal text-[#e3e3e3] sm:text-[32px] sm:leading-10">Choose an account</h1>
          <p className="mt-3 text-[16px] text-[#e3e3e3]">
            to continue to <span className="font-medium text-[#a8c7fa]">Daisy</span>
          </p>
        </div>

        <div className="mt-8 md:mt-14">
          <ul className="divide-y divide-[#444746] border-y border-[#444746]">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.id} className="py-1">
                <form action={signInAs.bind(null, a.id)}>
                  <AccountButton name={a.name} email={a.email} roleLabel={ROLE_LABEL[a.role]} color={a.color} />
                </form>
              </li>
            ))}
          </ul>

          <p className="mt-6 flex items-start gap-2 text-[12px] leading-relaxed text-[#c4c7c5]">
            <span className="shrink-0 rounded bg-amber-soft px-1.5 py-0.5 font-medium text-amber-foreground">Demo accounts</span>
            <span>A mock of Google sign-in for the Daisy demo. No Google account or password is used.</span>
          </p>

          <div className="mt-8 flex justify-end">
            <Link
              href="/"
              className="flex min-h-11 items-center rounded-full px-5 text-[14px] font-medium text-[#a8c7fa] hover:bg-[#a8c7fa]/10"
            >
              Cancel
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
