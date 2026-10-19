import { AUTH_EMAIL_SEPARATOR_LABEL } from "@/features/auth/rules";

/**
 * The rule with a word in it, between the Google button and the credentials form.
 *
 * It exists so a visitor who does not want to use Google can see that the form
 * below is the same thing by another route, and it is shared by both screens so
 * the two cannot show a different order or different wording. The lines are
 * `aria-hidden`; the word between them is not, so assistive tech reads the order
 * the page is actually in.
 */
export function AuthSeparator() {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
      <span className="text-xs font-medium tracking-wide text-slate-500">
        {AUTH_EMAIL_SEPARATOR_LABEL}
      </span>
      <span aria-hidden="true" className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
