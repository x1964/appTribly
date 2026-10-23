import type { Metadata } from "next";
import { Geist_Mono, Manrope } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "sonner";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/constants";
import "./globals.css";

const PRODUCTION_ORIGIN = "https://triblly.vercel.app";

/*
 * Manrope carries the whole product: it is a variable font, so every weight the
 * design system uses (400/500/600/700) comes from one self-hosted file with no
 * extra request, and its tighter, more geometric letterforms read sharper at
 * the small sizes the feed is full of. `next/font` self-hosts it, so no request
 * ever leaves for Google, and the metric-adjusted fallback keeps the layout
 * from shifting while it loads.
 *
 * It is Latin-only, which matches this version (English/LTR). It is exposed as
 * a CSS variable rather than a class so `globals.css` stays the one place that
 * decides which family the application uses.
 */
const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Every page carries the product name and nothing else. There is no title
  // `template` and no route sets a `title` of its own, so the browser tab, the
  // history entry and a shared link all read "Tribly" wherever the visitor is.
  // That is deliberate: with several Tribly tabs open, none of them claims to be
  // a different product.
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  metadataBase: new URL(PRODUCTION_ORIGIN),
  // English/LTR only in this version; Arabic and RTL are an explicitly deferred
  // feature rather than a half-finished one (see docs/PRODUCT_SPEC.md).
  other: { "content-language": "en" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${manrope.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-800 focus:shadow-lg"
        >
          Skip to content
        </a>
        {children}
        <Toaster position="bottom-right" theme="light" />
        {/*
          * Vercel Web Analytics, once for the whole application.
          *
          * It lives in the root layout because that is the only element that
          * wraps every route: the marketing, auth and product shells are
          * route-group layouts that render inside this body, so a tracker
          * placed on any one of them would miss the other pages.
          *
          * The component is a Client Component of its own (`@vercel/analytics`
          * marks itself `"use client"`), so this layout stays a Server
          * Component and no provider hierarchy is disturbed. It renders
          * `null` and appends the tracking script to `<head>` from the
          * browser, which means the script is loaded after hydration and the
          * server-rendered markup is untouched.
          *
          * No key or token is needed: the script is served by Vercel from
          * `/_vercel/insights/script.js` once Web Analytics is enabled for
          * the project, and the dynamic route segments are normalised to
          * their route pattern (`/tribes/[slug]`) so the dashboard counts one
          * page instead of one page per member.
          */}
        <Analytics />
      </body>
    </html>
  );
}
