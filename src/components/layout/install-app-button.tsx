"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

/**
 * The browser's own install prompt, as a menu row.
 *
 * Chrome and Edge fire `beforeinstallprompt` once the manifest and the icon set
 * in `app/manifest.ts` qualify the site for installation. The browser normally
 * shows its own mini-infobar, but that is easy to miss; the event is kept here
 * so the account menu can offer the same installation at a moment the member
 * chose.
 *
 * `preventDefault()` on the event is required: without it the browser shows its
 * own banner and the saved event cannot be replayed. The row renders nothing
 * until the event exists, so a browser that cannot install the app (Safari, or
 * a page that has not met the criteria yet) never sees a dead control. On iOS the
 * install path is Safari's own Share → "Add to Home Screen", which needs no
 * button from us.
 */

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

export function InstallAppButton({ className }: { className?: string }) {
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    function handlePrompt(event: Event) {
      // Keep the event replayable from the menu instead of letting the browser
      // stack its own banner on top of the app.
      event.preventDefault();
      setInstallEvent(event as InstallPromptEvent);
    }

    function handleInstalled() {
      setInstalled(true);
      setInstallEvent(null);
    }

    window.addEventListener("beforeinstallprompt", handlePrompt);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handlePrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (!installEvent || installed) return null;

  async function install() {
    if (!installEvent) return;

    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    // An accepted prompt already means the icon is being added; a dismissed one
    // keeps the row so the member can change their mind.
    if (choice.outcome === "accepted") setInstallEvent(null);
  }

  return (
    <button type="button" onClick={() => void install()} className={className}>
      <Download aria-hidden="true" className="size-4 shrink-0" />
      Install app
    </button>
  );
}
