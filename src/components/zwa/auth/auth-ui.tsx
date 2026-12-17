"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/zwa/brand-logo";

export const authInputClass =
  "h-12 w-full rounded-2xl border border-white/10 bg-[#07110D]/80 px-4 text-ink outline-none transition placeholder:text-muted-ink/70 focus:border-neon/50 focus:bg-white/[0.06] focus:ring-4 focus:ring-neon/10 aria-invalid:border-red-400/60";

export function AuthShell({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-16">
      <div
        className="bg-dot-grid absolute inset-0 opacity-[0.04] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]"
        aria-hidden
      />
      <div
        className="bg-noise pointer-events-none absolute inset-0 opacity-[0.035]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -top-40 left-1/2 h-[28rem] w-[42rem] -translate-x-1/2 rounded-full bg-forest/80 blur-[130px]"
        aria-hidden
      />

      <div className="relative w-full max-w-md">
        <Link href="/zwa" className="flex justify-center" aria-label="3zwa">
          <BrandLogo imageClassName="h-10 md:h-11" />
        </Link>

        <div className="mt-8 rounded-[2rem] border border-white/10 bg-[#08120E]/85 p-6 shadow-[0_30px_90px_rgba(0,0,0,0.45)] backdrop-blur-xl md:p-8">
          {children}
        </div>

        {footer ? (
          <div className="mt-5 text-center text-sm text-muted-ink">{footer}</div>
        ) : null}
      </div>
    </div>
  );
}

export function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string;
}) {
  if (!message) return null;
  return (
    <p id={id} className="mt-2 text-sm text-red-300">
      {message}
    </p>
  );
}
