import { AppTopNavbarView } from "@/components/layout/app-top-navbar-view";
import { getShellUser } from "@/components/layout/shell-user";
import { getUnreadNotificationCount } from "@/features/notifications/queries";
import { getProfileSetupNudge } from "@/features/profiles/queries";

/**
 * Reads the verified session for the top navbar.
 *
 * `getShellUser()` goes through the request-cached `getViewer()`, so this and
 * the sidebar share a single lookup per request. The unread notification count
 * is a second, cached read — and it is skipped entirely for a visitor without a
 * session, whose navbar draws no bell to put it on. The profile-setup nudge is a
 * third, and it is derived from the same cached viewer: a member who has finished
 * onboarding pays nothing for it, and one who has not costs one profile read the
 * shell was not otherwise going to make.
 */
export async function AppTopNavbar() {
  const user = await getShellUser();
  const [unreadCount, setup] = user
    ? await Promise.all([getUnreadNotificationCount(), getProfileSetupNudge()])
    : [null, null];
  return <AppTopNavbarView user={user} unreadCount={unreadCount} setup={setup} />;
}
