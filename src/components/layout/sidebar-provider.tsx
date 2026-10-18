"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";

/**
 * The one piece of shell state that two components share: whether the desktop
 * sidebar is expanded or collapsed to icons.
 *
 * It lives in React state rather than `localStorage` on purpose. The provider
 * sits in the product layout, so the choice survives client-side navigation for
 * as long as the session lasts — which is all the feature needs — and no
 * server-rendered markup has to guess a browser-only value and risk a hydration
 * mismatch.
 */

type SidebarState = {
  collapsed: boolean;
  toggle: () => void;
};

const SidebarContext = createContext<SidebarState | null>(null);

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);

  const value = useMemo<SidebarState>(
    () => ({ collapsed, toggle: () => setCollapsed((current) => !current) }),
    [collapsed],
  );

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>;
}

export function useSidebar(): SidebarState {
  const value = useContext(SidebarContext);
  if (!value) {
    throw new Error("useSidebar() must be called inside <SidebarProvider>.");
  }
  return value;
}
