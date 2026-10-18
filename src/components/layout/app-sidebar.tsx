import { AppSidebarView } from "@/components/layout/app-sidebar-view";
import { getShellUser } from "@/components/layout/shell-user";

/**
 * Reads the verified session for the sidebar.
 *
 * Rendered inside its own `<Suspense>` boundary in the shell so the sidebar can
 * stream in while the page resolves its own data.
 */
export async function AppSidebar() {
  const user = await getShellUser();
  return <AppSidebarView user={user} />;
}
