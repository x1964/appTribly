"use client";

import { useEffect, useRef } from "react";
import { recordCommunityEventView } from "../actions";

/**
 * Counts one page view per browser session for the event analytics. It fires
 * once — `sessionStorage` is the dedupe — sends only the event slug (no
 * identifier, no IP is stored server-side either) and swallows every failure:
 * analytics must never break the page it measures.
 */
export function EventViewTracker({ slug }: { slug: string }) {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    const key = `meetup-view:${slug}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // Private mode without storage: still count the view once.
    }
    void recordCommunityEventView(slug).catch(() => {});
  }, [slug]);

  return null;
}
