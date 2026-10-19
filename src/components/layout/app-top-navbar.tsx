import { AppTopNavbarView } from "@/components/layout/app-top-navbar-view";
import { getShellUser } from "@/components/layout/shell-user";
import { getUnreadNotificationCount } from "@/features/notifications/queries";

/**
 * Reads the verified session for the top navbar.
 *
 * `getShellUser()` goes through the request-cached `getViewer()`, so this and
 * the sidebar share a single lookup per request. The unread notification count
 * is a second, cached read — and it is skipped entirely for a visitor without a
 * session, whose navbar draws no bell to put it on.
 */
export async function AppTopNavbar() {
  const user = await getShellUser();
  const unreadCount = user ? await getUnreadNotificationCount() : null;
  return <AppTopNavbarView user={user} unreadCount={unreadCount} />;
}
