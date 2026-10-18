import { Suspense } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { AppTopNavbar } from "@/components/layout/app-top-navbar";
import { MobileBottomNav } from "@/components/layout/mobile-bottom-nav";
import { PlatformFooter } from "@/components/layout/platform-footer";
import { ProfileReminder } from "@/components/layout/profile-reminder";
import { SidebarProvider } from "@/components/layout/sidebar-provider";

/**
 * The signed-in application shell.
 *
 * Three coordinated views of one navigation — the desktop sidebar, the top
 * navbar and the mobile bottom bar — assembled here and nothing else. Each
 * session-dependent piece streams inside its own `<Suspense>` boundary, so a
 * slow session lookup delays the chrome rather than the page.
 *
 * `children` deliberately sits outside every boundary: each page owns its own
 * loading state, and a page that reads request state without declaring one
 * still fails the build instead of shipping a silently static screen.
 *
 * Breakpoints, from the same markup:
 *   * < 768px  — no sidebar, bottom navigation, compact top bar.
 *   * 768px+   — icon rail sidebar, bottom navigation retired.
 *   * 1024px+  — full sidebar, collapsible from the top bar.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <div className="flex min-h-full w-full flex-1">
        <Suspense fallback={<AppSidebarFallback />}>
          <AppSidebar />
        </Suspense>

        <div className="flex min-h-full w-full min-w-0 flex-1 flex-col pb-[calc(var(--shell-bottom-nav-height)+var(--shell-safe-bottom)+1rem)] md:pb-0">
          <Suspense fallback={<AppTopNavbarFallback />}>
            <AppTopNavbar />
          </Suspense>

          <Suspense fallback={null}>
            <ProfileReminder />
          </Suspense>

          <main id="main" className="flex-1">
            {children}
          </main>

          <PlatformFooter />
        </div>
      </div>

      <Suspense fallback={null}>
        <MobileBottomNav />
      </Suspense>
    </SidebarProvider>
  );
}

/** Placeholder for the sidebar rail while the session is verified. */
export function AppSidebarFallback() {
  return (
    <div
      aria-hidden="true"
      className="sticky top-0 hidden h-screen shrink-0 border-r border-slate-200 bg-white md:flex md:w-[var(--shell-sidebar-collapsed-width)] lg:w-[var(--shell-sidebar-width)]"
    >
      <span className="m-4 h-9 w-9 animate-pulse rounded-lg bg-slate-200/70" />
    </div>
  );
}

/** Placeholder for the top navbar while the session is verified. */
export function AppTopNavbarFallback() {
  return (
    <div
      aria-hidden="true"
      className="sticky top-0 z-40 border-b border-slate-200 bg-white"
    >
      <div className="mx-auto flex h-[var(--shell-topbar-height)] w-full max-w-6xl items-center gap-3 px-4 sm:px-6">
        <span className="h-7 w-24 animate-pulse rounded-md bg-slate-200/70" />
        <span className="ml-auto h-9 w-40 animate-pulse rounded-lg bg-slate-200/70" />
      </div>
    </div>
  );
}
