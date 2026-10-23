"use client";

import { useEffect } from "react";
import { toast } from "sonner";

const LOADING_TOAST_ID = "tribly-loading";
let activeLoaders = 0;

export function LoadingToast() {
  useEffect(() => {
    activeLoaders += 1;
    if (activeLoaders === 1) {
      toast.loading("Loading...", { id: LOADING_TOAST_ID, duration: Infinity });
    }

    return () => {
      activeLoaders = Math.max(0, activeLoaders - 1);
      if (activeLoaders === 0) toast.dismiss(LOADING_TOAST_ID);
    };
  }, []);

  return null;
}
