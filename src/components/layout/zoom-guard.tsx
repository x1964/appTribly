"use client";

import { useEffect } from "react";

/**
 * Holds the page at one scale.
 *
 * The declaration lives in the root layout's `viewport` export
 * (`maximumScale: 1`, `userScalable: false`) and that is enough for Chrome on
 * Android. Everything else needs a listener, because a browser answers a zoom
 * gesture before a page ever hears about it:
 *
 * - **Safari / every iOS browser.** It has ignored `user-scalable=no` since
 *   iOS 10. What still fires is WebKit's own `gesturestart` / `gesturechange`
 *   events, plus a two-finger `touchmove`; cancelling those is the only thing
 *   that actually holds a pinch there.
 * - **Trackpad pinch and Ctrl+wheel on a desktop.** Chrome reports a trackpad
 *   pinch as a `wheel` event carrying `ctrlKey`, and Ctrl+wheel zooms the page
 *   too. Cancelling it needs a non-passive listener, so it is registered with
 *   `{ passive: false }`.
 * - **Ctrl/Cmd with `+`, `-` or `0`.** The keyboard equivalent of the same
 *   action. `preventDefault` stops it where the browser lets a page claim the
 *   chord.
 *
 * What no page can stop is zoom the browser or the operating system performs
 * outside the document — the View Zoom menu item, Safari's per-site page zoom,
 * an OS magnifier or a screen reader's magnification. Those are assistive
 * settings the visitor owns, and trying to fight them with a `visualViewport`
 * counter-scale would only make the page jitter.
 *
 * It renders nothing and is mounted once in the root layout, so the marketing,
 * auth and product shells are covered alike. Every listener is removed on
 * unmount, which matters because React re-mounts it when the root layout
 * re-renders.
 */
export function ZoomGuard() {
  useEffect(() => {
    const cancel = (event: Event) => event.preventDefault();

    const onWheel = (event: WheelEvent) => {
      // A trackpad pinch arrives as Ctrl+wheel; a mouse wheel alone is a scroll
      // and must stay one.
      if (!event.ctrlKey) return;
      event.preventDefault();
    };

    const isZoomKey = (event: KeyboardEvent) =>
      event.key === "+" ||
      event.key === "=" ||
      event.key === "-" ||
      event.key === "_" ||
      event.key === "0";

    const onKeyDown = (event: KeyboardEvent) => {
      // Ctrl on Windows/Linux and Cmd on a Mac; Alt as well on Windows would be
      // Alt+number, which is not a zoom chord.
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (!isZoomKey(event)) return;
      event.preventDefault();
    };

    const onTouchMove = (event: TouchEvent) => {
      // Two fingers is a pinch or a rotate, never a scroll.
      if (event.touches.length < 2) return;
      event.preventDefault();
    };

    // Non-passive where the gesture is ours to cancel; a passive listener would
    // have its `preventDefault` ignored.
    const active: AddEventListenerOptions = { passive: false };
    const capture: AddEventListenerOptions = { capture: true, passive: false };

    // WebKit's non-standard pinch events.
    document.addEventListener("gesturestart", cancel, capture);
    document.addEventListener("gesturechange", cancel, capture);
    document.addEventListener("gestureend", cancel, capture);
    document.addEventListener("touchmove", onTouchMove, active);
    // Ctrl+wheel, and the trackpad pinch Chrome reports as one.
    document.addEventListener("wheel", onWheel, active);
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      document.removeEventListener("gesturestart", cancel, capture);
      document.removeEventListener("gesturechange", cancel, capture);
      document.removeEventListener("gestureend", cancel, capture);
      document.removeEventListener("touchmove", onTouchMove, active);
      document.removeEventListener("wheel", onWheel, active);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);

  return null;
}
