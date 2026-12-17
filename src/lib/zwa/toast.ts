"use client";

import { toast as sonnerToast } from "sonner";
import type { ExternalToast } from "sonner";

/**
 * The zwa subtree renders its own dark, RTL Toaster (`id="zwa"`). Sonner
 * routes a toast to a Toaster only when `toasterId` matches, and untargeted
 * toasts go to the id-less root Toaster — so every call here pins the id to
 * keep Tribly's light Toaster out of the Arabic surface.
 */
const ZWA_TOASTER_ID = "zwa";

function withId(data?: ExternalToast): ExternalToast {
  return { ...data, toasterId: ZWA_TOASTER_ID };
}

export const toast = Object.assign(
  (message: Parameters<typeof sonnerToast>[0], data?: ExternalToast) =>
    sonnerToast(message, withId(data)),
  {
    success: (
      message: Parameters<typeof sonnerToast.success>[0],
      data?: ExternalToast,
    ) => sonnerToast.success(message, withId(data)),
    info: (
      message: Parameters<typeof sonnerToast.info>[0],
      data?: ExternalToast,
    ) => sonnerToast.info(message, withId(data)),
    warning: (
      message: Parameters<typeof sonnerToast.warning>[0],
      data?: ExternalToast,
    ) => sonnerToast.warning(message, withId(data)),
    error: (
      message: Parameters<typeof sonnerToast.error>[0],
      data?: ExternalToast,
    ) => sonnerToast.error(message, withId(data)),
    message: (
      message: Parameters<typeof sonnerToast.message>[0],
      data?: ExternalToast,
    ) => sonnerToast.message(message, withId(data)),
    loading: (
      message: Parameters<typeof sonnerToast.loading>[0],
      data?: ExternalToast,
    ) => sonnerToast.loading(message, withId(data)),
    dismiss: sonnerToast.dismiss,
    promise: sonnerToast.promise,
    custom: sonnerToast.custom,
  },
);
