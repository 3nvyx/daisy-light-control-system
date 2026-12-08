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
      className="flex min-h-dvh flex-1 flex-col bg-white sm:items-center sm:justify-center sm:bg-[#f0f4f9] sm:p-6"
      style={{ fontFamily: "Roboto, Arial, sans-serif" }}
    >
      <div className="w-full flex-1 bg-white px-6 pb-8 pt-8 sm:max-w-[480px] sm:flex-none sm:rounded-[28px] sm:p-10 md:grid md:max-w-[960px] md:grid-cols-2 md:gap-x-12">
        <div>
          <div className="flex items-center gap-2 text-[14px] text-[#444746]">
            <GoogleG className="size-6" />
            Sign in with Google
          </div>
          <h1 className="mt-6 text-[28px] leading-9 font-normal text-[#1f1f1f] sm:text-[32px] sm:leading-10">Choose an account</h1>
          <p className="mt-3 text-[16px] text-[#1f1f1f]">
            to continue to <span className="font-medium text-[#0b57d0]">Daisy</span>
          </p>
        </div>

        <div className="mt-8 md:mt-14">
          <ul className="divide-y divide-[#e1e3e1] border-y border-[#e1e3e1]">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.id} className="py-1">
                <form action={signInAs.bind(null, a.id)}>
                  <AccountButton name={a.name} email={a.email} roleLabel={ROLE_LABEL[a.role]} color={a.color} />
                </form>
              </li>
            ))}
          </ul>

          <p className="mt-6 flex items-start gap-2 text-[12px] leading-relaxed text-[#444746]">
            <span className="shrink-0 rounded bg-[#fef3c7] px-1.5 py-0.5 font-medium text-[#78350f]">Demo accounts</span>
            <span>A mock of Google sign-in for the Daisy demo. No Google account or password is used.</span>
          </p>

          <div className="mt-8 flex justify-end">
            <Link
              href="/"
              className="flex min-h-11 items-center rounded-full px-5 text-[14px] font-medium text-[#0b57d0] hover:bg-[#f2f6fc]"
            >
              Cancel
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
