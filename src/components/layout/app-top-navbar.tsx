import { AppTopNavbarView } from "@/components/layout/app-top-navbar-view";
import { getShellUser } from "@/components/layout/shell-user";
import { isPlatformAdmin } from "@/features/admin/queries";
import { getViewerUserId } from "@/features/auth/queries";
import { getCheckInReminderNudge } from "@/features/check-ins/queries";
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
 *
 * The viewer's id is also passed across the boundary. It is not sent to grant
 * anything — every read and write is authorized again by RLS and by the Server
 * Actions — but Realtime needs a recipient filter, and the browser should not
 * have to read the session to learn its own id.
 */
export async function AppTopNavbar() {
  const [user, userId] = await Promise.all([getShellUser(), getViewerUserId()]);
  const [unreadCount, setup, checkIn, isAdmin] = user
    ? await Promise.all([
        getUnreadNotificationCount(),
        getProfileSetupNudge(),
        getCheckInReminderNudge(),
        isPlatformAdmin(),
      ])
    : [null, null, null, false];
  return (
    <AppTopNavbarView
      user={user}
      userId={user ? userId : null}
      unreadCount={unreadCount}
      setup={setup}
      checkIn={checkIn}
      isAdmin={isAdmin}
    />
  );
}
