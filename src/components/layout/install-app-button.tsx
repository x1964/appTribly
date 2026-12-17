"use client";

import { useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import {
  installedSnapshot,
  installPromptSnapshot,
  promptInstall,
  subscribeInstallPrompt,
} from "@/components/layout/install-prompt";
import { useI18n } from "@/components/shared/i18n";

/**
 * The browser's own install prompt, as a menu row.
 *
 * The event is captured once by `InstallPromptListener` in the shell and parked
 * in `install-prompt.ts`; this row only reads it. It renders nothing until the
 * browser says the app is installable, so Safari — where installation is Share →
 * "Add to Home Screen" — never sees a dead control.
 */
export function InstallAppButton({ className }: { className?: string }) {
  const installEvent = useSyncExternalStore(
    subscribeInstallPrompt,
    installPromptSnapshot,
    () => null,
  );
  const installed = useSyncExternalStore(subscribeInstallPrompt, installedSnapshot, () => false);
  const { t } = useI18n();

  if (!installEvent || installed) return null;

  return (
    <button
      type="button"
      onClick={() => void promptInstall()}
      className={className}
    >
      <Download aria-hidden="true" className="size-4 shrink-0" />
      {t("accountMenu.installApp")}
    </button>
  );
}
