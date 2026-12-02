"use client";

import { useEffect } from "react";

/**
 * Registers `/sw.js` once per browser, in production only.
 *
 * The worker is what makes Tribly installable on Chromium — the browser will
 * not offer installation without one — and what lets a repeat visit paint its
 * static shell from cache. In development it is deliberately not registered:
 * a caching worker against a hot-reloading dev server serves stale chunks and
 * turns every edit into a debugging session.
 *
 * Registration failure is swallowed on purpose. The worker is an enhancement;
 * a browser that refuses it (private mode, enterprise policy, an old engine)
 * must still get the full site.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    void navigator.serviceWorker.register("/sw.js").catch(() => {
      // No worker, no problem — the site works identically without it.
    });
  }, []);

  return null;
}
