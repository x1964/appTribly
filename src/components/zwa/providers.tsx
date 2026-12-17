"use client";

import type { ReactNode } from "react";
import { Toaster } from "sonner";

export function ZwaProviders({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <Toaster
        id="zwa"
        theme="dark"
        position="bottom-center"
        dir="rtl"
        closeButton
        toastOptions={{
          classNames: {
            toast: "font-sans",
          },
        }}
      />
    </>
  );
}
