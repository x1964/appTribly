import { AppSidebarView } from "@/components/layout/app-sidebar-view";
import { getShellUser } from "@/components/layout/shell-user";
import { getSidebarCommunities } from "@/features/tribes/queries";

/**
 * Reads the verified session and the member's own community shortcuts for the
 * sidebar.
 *
 * Rendered inside its own `<Suspense>` boundary in the shell so the sidebar can
 * stream in while the page resolves its own data. The communities read is
 * skipped for a viewer without a profile row: there is no membership to list.
 */
export async function AppSidebar() {
  const user = await getShellUser();
  const communities = user ? await getSidebarCommunities() : [];
  return <AppSidebarView user={user} communities={communities} />;
}
