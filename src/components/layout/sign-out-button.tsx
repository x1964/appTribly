"use client";

import { LogOut } from "lucide-react";
import { useFormStatus } from "react-dom";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { useI18n } from "@/components/shared/i18n";

/**
 * The account menu's sign-out control.
 *
 * It has to be its own client component: `useFormStatus` only reports the state
 * of the `<form>` it is rendered *inside*, so the hook cannot live in
 * `AccountMenu` and still see this form. The row keeps its width and its label
 * changes to "Signing out…", so the menu does not collapse while the session is
 * being ended.
 */
export function SignOutButton({ className }: { className?: string }) {
  const { pending } = useFormStatus();
  const { t } = useI18n();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className={className}
    >
      {pending ? (
        <TriblySpinner size="xs" />
      ) : (
        <LogOut aria-hidden="true" className="size-4 shrink-0" />
      )}
      {pending ? t("accountMenu.signingOut") : t("accountMenu.signOut")}
    </button>
  );
}
