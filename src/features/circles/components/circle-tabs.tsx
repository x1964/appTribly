"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Images, MessageCircle } from "lucide-react";
import { activeCircleTab, circleTabs } from "@/features/circles/rules";
import { cn } from "@/lib/utils";

/**
 * The circle's second navigation level: Chat and Shared Album.
 *
 * The tabs are one entry each in `circleTabs()`; this component only marks the
 * active one through the pure `activeCircleTab()`, so the navigation and its test
 * cannot drift. The active tab is filled with the brand's deep green the way the
 * reference draws it, and the two halves share the width.
 */
export function CircleTabs({ circleId }: { circleId: string }) {
  const pathname = usePathname();
  const active = activeCircleTab(pathname, circleId);

  return (
    <nav aria-label="Circle sections" className="rounded-xl bg-slate-100 p-1">
      <ul className="grid grid-cols-2 gap-1">
        {circleTabs(circleId).map((tab) => {
          const isActive = tab.id === active;
          const Icon = tab.id === "chat" ? MessageCircle : Images;

          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-offset-2",
                  isActive
                    ? "bg-brand-700 text-white shadow-xs"
                    : "bg-white text-slate-600 hover:text-slate-900",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
