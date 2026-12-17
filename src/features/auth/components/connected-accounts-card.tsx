"use client";

import { useActionState } from "react";
import {
  linkOAuthIdentityAction,
  unlinkOAuthIdentityAction,
} from "@/features/auth/actions";
import { GoogleMark } from "@/features/auth/components/google-mark";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";
import { Check, Link2, Unlink } from "lucide-react";

export type LinkedProvider = "email" | "google" | "spotify";

const PROVIDERS: {
  id: Exclude<LinkedProvider, "email">;
  name: string;
  description: string;
}[] = [
  {
    id: "google",
    name: "Google",
    description: "Sign in with your Google account.",
  },
];

/**
 * Settings → connected accounts.
 *
 * One row per OAuth provider plus the email/password method every account has.
 * Linking and unlinking go through server actions — the provider name is a
 * hidden field the action whitelists, and unlink refuses to remove the member's
 * last way in. The card is a client island only because the buttons submit
 * forms; all the decisions live in `features/auth/actions.ts`.
 */
export function ConnectedAccountsCard({
  linkedProviders,
}: {
  /** Providers with a linked identity, plus "email" for the password method. */
  linkedProviders: LinkedProvider[];
}) {
  const [linkState, linkAction] = useActionState(linkOAuthIdentityAction, IDLE_ACTION_STATE);
  const [unlinkState, unlinkAction] = useActionState(unlinkOAuthIdentityAction, IDLE_ACTION_STATE);

  const state = linkState.status === "error" ? linkState : unlinkState;

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Link2 aria-hidden="true" className="size-4 text-slate-400" />
          Connected accounts
        </h2>
        <p className="text-sm text-slate-500">
          The ways you can sign in to Tribly. Linking another method never changes your profile.
        </p>
      </div>

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {unlinkState.status === "success" && unlinkState.message ? (
        <Alert tone="success">{unlinkState.message}</Alert>
      ) : null}

      <ul className="flex flex-col divide-y divide-slate-100">
        {linkedProviders.includes("email") ? (
          <li className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                @
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-900">Email and password</p>
                <p className="text-xs text-slate-500">Sign in with your email address.</p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-600">
              <Check aria-hidden="true" className="size-3.5" />
              Connected
            </span>
          </li>
        ) : null}

        {PROVIDERS.map((provider) => {
          const linked = linkedProviders.includes(provider.id);
          return (
            <li
              key={provider.id}
              className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white">
                  <GoogleMark className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{provider.name}</p>
                  <p className="text-xs text-slate-500">{provider.description}</p>
                </div>
              </div>

              {linked ? (
                <form action={unlinkAction}>
                  <input type="hidden" name="provider" value={provider.id} />
                  <SubmitButton
                    variant="outline"
                    size="sm"
                    pendingLabel="Removing…"
                    className="gap-1.5"
                  >
                    <Unlink aria-hidden="true" className="size-3.5" />
                    Disconnect
                  </SubmitButton>
                </form>
              ) : (
                <form action={linkAction}>
                  <input type="hidden" name="provider" value={provider.id} />
                  <SubmitButton
                    variant="outline"
                    size="sm"
                    pendingLabel="Redirecting…"
                    className="gap-1.5"
                  >
                    <Link2 aria-hidden="true" className="size-3.5" />
                    Connect
                  </SubmitButton>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
