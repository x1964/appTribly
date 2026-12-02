import type { Metadata } from "next";
import { RotateCcw, WifiOff } from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { buttonClasses } from "@/components/ui/button";

export const metadata: Metadata = {
  title: `Offline | ${APP_NAME}`,
  // A utility page, not a destination: nothing to index, nothing to rank.
  robots: { index: false, follow: false },
};

/**
 * What the service worker answers when a navigation finds no network.
 *
 * It is deliberately plain: the member's real problem is the connection, not
 * the design, so the page says that once, offers the one action that can help
 * (retry), and stays out of the way. Everything on it is either precached or
 * already in the static cache — including this page's own JavaScript, which
 * is why the retry is a plain anchor and not a client component: an empty
 * `href` resolves to the address the member actually asked for, reloads it,
 * and needs no script at all to work.
 */
export default function OfflinePage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-slate-50 px-6">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
        {/*
          * A plain <img>, not next/image: the optimizer's `/_next/image` route
          * is network-only in the service worker, so an optimized request
          * would fail exactly when this page is needed. The icon itself is
          * precached and small enough to serve raw.
          */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt=""
          width={64}
          height={64}
          className="size-16 rounded-[22%]"
        />

        <span className="grid size-11 place-items-center rounded-full bg-brand-50 text-brand-700 ring-1 ring-brand-200">
          <WifiOff aria-hidden="true" className="size-5" />
        </span>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-xl font-bold tracking-tight text-slate-900">You&apos;re offline</h1>
          <p className="text-sm leading-relaxed text-slate-500">
            {APP_NAME} needs a connection to load this page. Check your internet and try again.
          </p>
        </div>

        <a href="" className={buttonClasses("primary", "md")}>
          <RotateCcw aria-hidden="true" className="size-4" />
          Try again
        </a>
      </div>
    </main>
  );
}
