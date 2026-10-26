"use client";

/**
 * The browser's install event, kept for the whole session.
 *
 * Chromium fires `beforeinstallprompt` once, early, and only if the site meets
 * the installability criteria. The row that offers installation lives in the
 * account menu, which is not mounted until the menu opens — so a listener
 * attached there would miss the event entirely and the row would never appear.
 * The listener therefore lives once in the signed-in shell and parks the event
 * here; the menu row is a reader of this small store.
 *
 * `preventDefault()` on the event is required for the saved event to be
 * replayable. On iOS/Safari there is no event at all: installation is Safari's
 * own Share → "Add to Home Screen", and the row stays absent rather than
 * pretending otherwise.
 */

export type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

let deferredPrompt: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Attach the window listeners; returns the cleanup the shell's effect needs. */
export function startInstallPromptListener(): () => void {
  function handlePrompt(event: Event) {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    emit();
  }

  function handleInstalled() {
    installed = true;
    deferredPrompt = null;
    emit();
  }

  window.addEventListener("beforeinstallprompt", handlePrompt);
  window.addEventListener("appinstalled", handleInstalled);

  return () => {
    window.removeEventListener("beforeinstallprompt", handlePrompt);
    window.removeEventListener("appinstalled", handleInstalled);
  };
}

export function subscribeInstallPrompt(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function installPromptSnapshot(): InstallPromptEvent | null {
  return deferredPrompt;
}

export function installedSnapshot(): boolean {
  return installed;
}

/**
 * Replays the saved event. Returns whether the member accepted, so the caller
 * can leave the row in place when the prompt was dismissed.
 */
export async function promptInstall(): Promise<boolean> {
  const event = deferredPrompt;
  if (!event) return false;

  await event.prompt();
  const choice = await event.userChoice;
  if (choice.outcome === "accepted") {
    installed = true;
    deferredPrompt = null;
    emit();
  }
  return choice.outcome === "accepted";
}
