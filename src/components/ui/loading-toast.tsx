"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { TriblySpinner } from "@/components/ui/tribly-loader";

/**
 * The shared "something is still running" notice.
 *
 * It exists for work that has no control of its own to sit in — a background
 * read, a bulk action, a screen that is already showing its own skeleton. Any
 * wait that starts from a button is drawn *in that button* by
 * `TriblySpinner`; a toast on top of a spinning button says the same thing
 * twice.
 *
 * Two behaviours keep it from being the flashing nuisance a naive loading toast
 * is:
 *
 *  - **It waits 350ms before appearing.** Most round trips finish first, so the
 *    member sees the result instead of an announcement that the result was
 *    coming.
 *  - **It is reference-counted.** Several components can be busy at once (a
 *    panel retrying while a bulk action runs) and the toast appears once, then
 *    is dismissed only when the last of them finishes. Each instance cleans up
 *    its own count, so an unmount cannot leave the notice behind.
 */

const LOADING_TOAST_ID = "tribly-loading";
const SHOW_DELAY_MS = 350;

let activeLoaders = 0;
let showTimer: ReturnType<typeof setTimeout> | null = null;

export function LoadingToast({ label = "Loading…" }: { label?: string }) {
  // The label is read when the toast actually appears; changing it must not
  // reset the reference count or restart the delay. The effect below keeps the
  // ref current without writing to it during render.
  const labelRef = useRef(label);
  useEffect(() => {
    labelRef.current = label;
  }, [label]);

  useEffect(() => {
    activeLoaders += 1;

    if (activeLoaders === 1) {
      showTimer = setTimeout(() => {
        showTimer = null;
        toast.loading(labelRef.current, {
          id: LOADING_TOAST_ID,
          duration: Infinity,
          dismissible: true,
          icon: <TriblySpinner size="sm" className="text-brand-700" />,
        });
      }, SHOW_DELAY_MS);
    }

    return () => {
      activeLoaders = Math.max(0, activeLoaders - 1);

      if (activeLoaders === 0) {
        if (showTimer) {
          clearTimeout(showTimer);
          showTimer = null;
        }
        toast.dismiss(LOADING_TOAST_ID);
      }
    };
  }, []);

  return null;
}
