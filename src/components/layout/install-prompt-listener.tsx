"use client";

import { useEffect } from "react";
import { startInstallPromptListener } from "@/components/layout/install-prompt";

/**
 * Listens for the browser's install event once per signed-in session.
 *
 * It renders nothing: the event is parked in `install-prompt.ts`, and the
 * account menu row reads it from there. Mounting the listener here, in the
 * shell, is what makes the row reliable — the menu panel is only mounted while
 * it is open, which is after the event has already fired.
 */
export function InstallPromptListener() {
  useEffect(() => startInstallPromptListener(), []);
  return null;
}
