import { AppTopNavbarView } from "@/components/layout/app-top-navbar-view";
import { getShellUser } from "@/components/layout/shell-user";

/**
 * Reads the verified session for the top navbar.
 *
 * `getShellUser()` goes through the request-cached `getViewer()`, so this and
 * the sidebar share a single lookup per request.
 */
export async function AppTopNavbar() {
  const user = await getShellUser();
  return <AppTopNavbarView user={user} />;
}
