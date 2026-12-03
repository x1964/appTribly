"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isChromelessRoute } from "@/components/layout/navigation";

/**
 * Drops the desktop sidebar subtree on focus routes (`CHROMELESS_ROUTE_PREFIXES`
 * in navigation.ts). The page column then takes the full width; the top navbar
 * and the mobile bottom bar are untouched.
 *
 * The gate is a client component because the pathname is the only thing that
 * decides it — there is no server-side route tree to ask. The sidebar's server
 * read still happens for the request (children are rendered before this
 * component mounts); what the member sees is what changes.
 */
export function SidebarVisibility({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isChromelessRoute(pathname)) return null;
  return <>{children}</>;
}
