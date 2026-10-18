import { AppShell } from "@/components/layout/app-shell";

/**
 * Product shell.
 *
 * Everything about the signed-in chrome — sidebar, top navbar, mobile bottom
 * bar, footer — lives in `<AppShell>`. See `docs/ARCHITECTURE.md` ("Navigation
 * shell") for where navigation destinations and shell components belong.
 *
 * The session-dependent parts of the shell declare their own Suspense
 * boundaries inside `AppShell`, while `children` are rendered outside any
 * boundary so each page owns its loading state. A page that forgets to wrap its
 * own session/data access in <Suspense> fails the build with a Cache Components
 * error instead of shipping a silently static page.
 */
export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
