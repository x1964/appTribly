import type { Metadata, Viewport } from "next";
import { Geist_Mono, Manrope, Noto_Kufi_Arabic, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { Toaster } from "sonner";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/constants";
import { ZoomGuard } from "@/components/layout/zoom-guard";
import { BootSplash } from "@/components/layout/boot-splash";
import { LocaleBoot } from "@/components/layout/locale-boot";
import { ServiceWorkerRegister } from "@/components/layout/service-worker-register";
import "./globals.css";

const PRODUCTION_ORIGIN = "https://triblly.vercel.app";

/*
 * Manrope is the product's typeface: a variable font, so every weight the design
 * system uses (400/500/600/700) comes from one self-hosted file with no extra
 * request, and its tighter, more geometric letterforms read sharper at the small
 * sizes the feed is full of. `next/font` self-hosts it, so no request ever leaves
 * for Google, and the metric-adjusted fallback keeps the layout from shifting
 * while it loads.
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
  // Only code (a migration name in a notice, an ICS snippet) uses the mono
  // family. Preloading it would put a second font file ahead of the first paint
  // on every page for something most screens never show, so it is fetched on
  // the first element that asks for it instead.
  preload: false,
});

/*
 * The marketing display face. Only the public landing page's headlines use it;
 * the product keeps Manrope everywhere. Its slightly wider, more geometric
 * capitals give the hero a distinct voice without adding a second UI family.
 */
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
});

/*
 * Noto Kufi Arabic covers the public Arabic surfaces (the meetup pages and the
 * positioning line on the landing page). Manrope is Latin-only, so without this
 * an Arabic sentence would fall back to whatever the operating system ships —
 * different on every device. It is `preload: false` for the same reason as the
 * mono family: most pages never draw Arabic, so the file is fetched only when
 * a `[dir="rtl"]`/`[lang="ar"]` element actually asks for it.
 */
const notoKufiArabic = Noto_Kufi_Arabic({
  variable: "--font-kufi-arabic",
  subsets: ["arabic"],
  preload: false,
});

/**
 * The viewport of the installed experience.
 *
 * `viewportFit: "cover"` is what lets a standalone window paint under the
 * device notch and home indicator; `globals.css` then pads the shell with
 * `env(safe-area-inset-*)` so nothing important sits there. `themeColor` is the
 * chrome green, matching the manifest, so Android's status bar and the app's
 * top bar read as one surface.
 *
 * `interactiveWidget: "resizes-content"` makes the on-screen keyboard resize the
 * layout instead of only the visual viewport, so a focused composer and the
 * fixed bottom bar stay in view rather than being covered by the keyboard — the
 * behaviour an installed app has.
 *
 * `minimumScale` / `maximumScale` / `userScalable` pin the page to one scale.
 * The product is already laid out for the device width, so a pinch that leaves
 * the page magnified and half off-screen reads as a broken screen rather than a
 * bigger one. This is a product decision, not an accessibility one: it does
 * remove the browser's own zoom, so text stays readable at its stated size
 * instead of relying on the visitor magnifying it. The tag is the declaration
 * only — Safari ignores it since iOS 10 and a desktop browser answers Ctrl+wheel
 * and Ctrl+plus before the page sees them, which is what `ZoomGuard` covers.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: "#00c950",
};

export const metadata: Metadata = {
  // The product name is the baseline title. Public routes (the landing page and
  // the legal pages) add a short suffix of their own, so the browser tab and a
  // shared link say what the page is as well as which product it belongs to.
  title: APP_NAME,
  description: APP_DESCRIPTION,
  applicationName: APP_NAME,
  metadataBase: new URL(PRODUCTION_ORIGIN),
  // English is the default locale; Arabic/RTL is chosen per member through the
  // locale cookie and `profiles.locale` (src/lib/i18n). `content-language`
  // stays the default because metadata is static per deployment.
  other: { "content-language": "en" },
  /*
   * The home-screen experience on iOS. `capable` makes "Add to Home Screen"
   * open the site without Safari's chrome; the title under the icon is the
   * product name, and the status bar keeps the default readable treatment
   * rather than the translucent one, which would put white text over a white
   * marketing header.
   */
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "default",
  },
  // Phone numbers, addresses and email addresses in member-written text are
  // content, not controls; iOS should not turn them into tappable links.
  formatDetection: {
    telephone: false,
    address: false,
    email: false,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${manrope.variable} ${geistMono.variable} ${notoKufiArabic.variable} ${spaceGrotesk.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900">
        {/*
          * Corrects <html lang dir> from the locale cookie before first paint.
          * The server cannot know the member's saved language without making
          * every route dynamic, so English/LTR is the markup default and this
          * script is the pre-paint override — see locale-boot.tsx.
          */}
        <LocaleBoot />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-brand-800 focus:shadow-lg"
        >
          Skip to content
        </a>
        {children}
        {/*
          * The launch splash is server-rendered markup, so the logo and the
          * ring are the first thing a member sees on a full page load; the
          * client component lifts it once the window is ready.
          */}
        <BootSplash />
        {/*
          * Safari has ignored `user-scalable=no` since iOS 10, so the viewport
          * meta tag alone cannot stop a pinch there. The guard owns no markup;
          * it only refuses Safari's gesture events.
          */}
        <ZoomGuard />
        {/*
          * The service worker is what makes the site installable and what
          * answers navigations when the connection drops. It registers in
          * production only — see the component.
          */}
        <ServiceWorkerRegister />
        {/*
          * Toasts sit above the phone's bottom navigation instead of under it.
          * `mobileOffset` is the phone gutter: the bar is 60px plus the device
          * safe area, so 84px clears both. On a pointer device the default
          * 24px corner gutter is already right.
          */}
        <Toaster
          position="bottom-right"
          theme="light"
          offset={{ bottom: 24, right: 24 }}
          mobileOffset={{ bottom: 84, right: 12 }}
          toastOptions={{
            className: "rounded-xl border border-slate-200 shadow-lg",
          }}
        />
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
