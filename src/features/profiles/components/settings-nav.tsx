"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ShieldCheck, UserRound } from "lucide-react";
import { useI18n } from "@/components/shared/i18n";
import { cn } from "@/lib/utils";

/**
 * Settings sub-navigation; client-side only for the active-link highlight.
 * Labels come from the interface catalog so the strip follows the member's
 * language like the rest of the shell.
 */
export function SettingsNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  const items = [
    { href: "/settings/profile", label: t("settingsNav.profile"), icon: UserRound },
    { href: "/settings/notifications", label: t("settingsNav.notifications"), icon: Bell },
    { href: "/settings/safety", label: t("settingsNav.safety"), icon: ShieldCheck },
  ];

  return (
    <nav aria-label={t("settingsNav.ariaLabel")} className="flex flex-wrap gap-1">
      {items.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium",
              isActive
                ? "bg-brand-50 text-brand-800"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
            )}
          >
            <item.icon aria-hidden="true" className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
