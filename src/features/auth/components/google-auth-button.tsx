"use client";

import { useActionState } from "react";
import { signInWithGoogleAction } from "@/features/auth/actions";
import { GoogleMark } from "@/features/auth/components/google-mark";
import {
  GOOGLE_PENDING_LABEL,
  googleButtonLabel,
  type GoogleAuthIntent,
} from "@/features/auth/rules";
import { Alert } from "@/components/ui/alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * The one Google button, shared by the sign-in and sign-up screens.
 *
 * Two labels, one control: only the verb changes (`googleButtonLabel`), so the
 * two screens cannot drift apart in behaviour while the sign-up page says "Sign up
 * with Google" — on a page headed *Create your Tribly account*, "Continue" leaves
 * the visitor guessing whether an account is about to be made.
 *
 * It is a real `<form>` around a server action rather than an `onClick` handler,
 * which buys three things at once:
 *
 *  - **It works without JavaScript arriving.** The button is a submit button, so
 *    the flow degrades to a plain form post; there is no `fetch` to fail.
 *  - **Double clicks cannot start two flows.** The button lives in the form it
 *    submits, so `useFormStatus` (in `SubmitButton`) disables it the moment it is
 *    pressed and it stays disabled until the browser has actually left for
 *    Google. A second press is impossible because the control is inert.
 *  - **It is keyboard- and screen-reader-correct for free.** A `<button
 *    type="submit">` is focusable, fires on Space and Enter, keeps the browser's
 *    focus ring, and its accessible name is the visible text. The brand mark is
 *    `aria-hidden` so the name is read once.
 *
 * The styling is the design system's `outline` variant at `size="md"` — a 40px
 * white button with a hairline border, which is what Google's branding asks for
 * (light surface, the multicolour mark, a visible border) and simultaneously the
 * same height, radius and focus ring as the credentials button below it.
 *
 * `nextPath` is a hidden field, not a query string the member could edit into
 * something else: the action re-checks it with `isSafeInternalPath` before it goes
 * anywhere, and so does the callback.
 */
export function GoogleAuthButton({
  intent,
  nextPath,
}: {
  intent: GoogleAuthIntent;
  nextPath?: string | null;
}) {
  const [state, formAction] = useActionState(signInWithGoogleAction, IDLE_ACTION_STATE);

  return (
    <form action={formAction} className="flex flex-col gap-3">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}

      <SubmitButton
        variant="outline"
        size="lg"
        className="w-full gap-3 rounded-xl border-slate-300 bg-white hover:border-slate-400 hover:bg-slate-50"
        pendingLabel={GOOGLE_PENDING_LABEL}
      >
        <GoogleMark className="size-5" />
        {googleButtonLabel(intent)}
      </SubmitButton>
    </form>
  );
}
