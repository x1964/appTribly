import { Suspense } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppTopNavbar } from "@/components/layout/app-top-navbar";
import { InstallPromptListener } from "@/components/layout/install-prompt-listener";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { SidebarProvider } from "@/components/layout/sidebar-provider";
import { SidebarVisibility } from "@/components/layout/sidebar-visibility";
import { I18nProvider } from "@/components/shared/i18n";
import { resolveLocale } from "@/features/i18n/server";
import { MemberWarningBanner } from "@/features/admin/components/member-warning-banner";

/**
 * The signed-in application shell.
 *
 * Three coordinated views of one navigation — the desktop sidebar, the top
 * navbar and the mobile bottom bar — assembled here and nothing else. Each
 * session-dependent piece streams inside its own `<Suspense>` boundary, so a
 * slow session lookup delays the chrome rather than the page.
 *
 * There is deliberately no strip under the top bar. A member who has not
 * finished their profile is nudged from the notification bell, where the message
 * was asked for and where it sits beside the other things that need them
 * (`features/profiles/rules.ts` → `profileSetupNudge`), and the dashboard and the
 * composer each carry their own honest prompt. The same sentence in a bar on
 * every screen and in the bell would be one message drawn twice.
 *
 * `children` deliberately sits outside every boundary: each page owns its own
 * loading state, and a page that reads request state without declaring one
 * still fails the build instead of shipping a silently static screen.
 *
 * There is deliberately no footer here: a signed-in page ends with the page.
 * A product footer repeated under every screen is chrome, and what one carries
 * — who runs the product, and where the authorization boundary sits — belongs
 * once, on the public pages. Trust & safety is reached from the account menu
 * and the settings navigation, not from the bottom of every screen.
 *
 * Breakpoints, from the same markup:
 *   * < 768px  — no sidebar, bottom navigation, compact top bar.
 *   * 768px+   — icon rail sidebar, bottom navigation retired.
 *   * 1024px+  — full sidebar, collapsible from the top bar.
 *
 * Focus routes (`CHROMELESS_ROUTE_PREFIXES`) drop the sidebar entirely at every
 * breakpoint; `SidebarVisibility` is the one place that decision is made.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <InstallPromptListener />
      {/*
        The locale is resolved once per request inside its own boundary and
        shared with every client component through I18nProvider. The chrome
        fallbacks below are the same skeletons the individual pieces already
        use, so the swap is invisible.
      */}
      <Suspense fallback={<AppShellFallback />}>
        <ShellI18n>
          <div className="flex min-h-full w-full flex-1">
            <SidebarVisibility>
              <Suspense fallback={<AppSidebarFallback />}>
                <AppSidebar />
              </Suspense>
            </SidebarVisibility>

            <div className="flex min-h-full w-full min-w-0 flex-1 flex-col pb-[calc(var(--shell-bottom-nav-height)+var(--shell-safe-bottom)+1rem)] md:pb-0">
              <Suspense fallback={<AppTopNavbarFallback />}>
                <AppTopNavbar />
              </Suspense>

              {/*
                The page column is clipped on the horizontal axis. A rail that bleeds
                to the screen edge (feed filters, IRL lines, meetup cards) is
                narrower than the viewport by construction, but a future wide child
                must not be able to hand the whole page a horizontal scrollbar that
                swiping reveals as blank space. `clip` — not `hidden` — so sticky
                children keep sticking to the document.
              */}
              <main id="main" className="min-w-0 flex-1 overflow-x-clip">
                <Suspense fallback={null}>
                  <MemberWarningBanner />
                </Suspense>
                {children}
              </main>
            </div>
          </div>

          <Suspense fallback={null}>
            <MobileBottomNav />
          </Suspense>
        </ShellI18n>
      </Suspense>
    </SidebarProvider>
  );
}

/** Resolves the request locale and provides it to the whole signed-in shell. */
async function ShellI18n({ children }: { children: React.ReactNode }) {
  const locale = await resolveLocale();
  return <I18nProvider locale={locale}>{children}</I18nProvider>;
}

/** The chrome skeleton shown while the locale (and with it the session) resolves. */
function AppShellFallback() {
  return (
    <div className="flex min-h-full w-full flex-1">
      <AppSidebarFallback />
      <div className="flex min-h-full w-full min-w-0 flex-1 flex-col pb-[calc(var(--shell-bottom-nav-height)+var(--shell-safe-bottom)+1rem)] md:pb-0">
        <AppTopNavbarFallback />
        <main id="main" className="min-w-0 flex-1 overflow-x-clip" />
      </div>
    </div>
  );
}

/** Placeholder for the sidebar rail while the session is verified. */
export function AppSidebarFallback() {
  return (
    <div
      aria-hidden="true"
      className="sticky top-0 hidden h-dvh shrink-0 border-e border-slate-200 bg-white md:flex md:w-[var(--shell-sidebar-collapsed-width)] lg:w-[var(--shell-sidebar-width)]"
    >
      <div className="flex h-[var(--shell-topbar-height)] w-full shrink-0 items-center px-2.5 lg:px-3">
        <span className="h-12 w-full animate-pulse rounded-xl bg-slate-200/70" />
      </div>
    </div>
  );
}

/** Placeholder for the top navbar while the session is verified. */
export function AppTopNavbarFallback() {
  return (
    <div
      aria-hidden="true"
      className="app-topbar sticky top-0 z-40 bg-chrome shadow-sm"
    >
      <div className="mx-auto flex h-[var(--shell-topbar-height)] w-full max-w-6xl items-center gap-3 px-3 sm:px-5">
        <span className="size-10 animate-pulse rounded-xl bg-white/70" />
        <span className="ms-auto h-10 w-32 animate-pulse rounded-xl bg-white/70" />
      </div>
    </div>
  );
}
