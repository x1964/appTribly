import { MobileBottomNavView } from "@/components/layout/mobile-bottom-nav-view";
import { getShellUser } from "@/components/layout/shell-user";

/**
 * Reads the verified session for the mobile bottom bar.
 *
 * The bar needs it only to build the *Profile* destination, which is the
 * member's own public profile path.
 */
export async function MobileBottomNav() {
  const user = await getShellUser();
  return <MobileBottomNavView user={user} />;
}
