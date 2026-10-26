"use client";

import { useEffect } from "react";

/**
 * Keeps the page at its designed size on iOS.
 *
 * `viewport.maximumScale` / `userScalable` in the root layout is the declaration,
 * and it is enough for Chrome on Android. Safari has ignored `user-scalable=no`
 * since iOS 10, and `touch-action` alone does not reliably stop a pinch there,
 * so the only gesture left is Safari's own pair of non-standard `gesturestart` /
 * `gesturechange` events: cancelling them before they reach the document is what
 * actually holds the pinch.
 *
 * It renders nothing and is mounted once, in the root layout, so it covers the
 * marketing, auth and product shells alike. It also removes its listeners, which
 * matters because React re-mounts it when the root layout re-renders.
 */
export function ZoomGuard() {
  useEffect(() => {
    const blockPinch = (event: Event) => event.preventDefault();

    document.addEventListener("gesturestart", blockPinch);
    document.addEventListener("gesturechange", blockPinch);

    return () => {
      document.removeEventListener("gesturestart", blockPinch);
      document.removeEventListener("gesturechange", blockPinch);
    };
  }, []);

  return null;
}
