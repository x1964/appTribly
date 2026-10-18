"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  ChevronDown,
  LogOut,
  Settings,
  ShieldCheck,
  UserCog,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/features/auth/actions";
import { Avatar } from "@/components/ui/avatar";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { profileHref, type ShellUser } from "@/components/layout/navigation";
import { cn } from "@/lib/utils";

/**
 * The account menu.
 *
 * One implementation behind both places the signed-in member can reach their
 * account — the sidebar profile area and the mobile top navbar — so the actions
 * and their behaviour cannot drift apart. Only one of the two is visible at any
 * breakpoint.
 *
 * It is a disclosure, not an ARIA menu: the panel is a plain list of links plus
 * one real sign-out form (the existing Server Action, so signing out does not
 * grow a second implementation). Escape and a click outside close it, and Escape
 * returns focus to the trigger.
 */

type AccountMenuVariant = "sidebar" | "navbar";

const PANEL_POSITION: Record<AccountMenuVariant, string> = {
  // Opens to the inside of the sidebar so the profile area stays anchored.
  sidebar: "bottom-0 left-full ml-2 w-60",
  navbar: "right-0 top-full mt-2 w-60",
};

const ITEM_CLASS =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-slate-700 hover:bg-slate-100 hover:text-slate-900";

export function AccountMenu({
  user,
  variant = "navbar",
}: {
  user: ShellUser;
  variant?: AccountMenuVariant;
}) {
  const [open, setOpen] = useState(false);
  const { collapsed } = useSidebar();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    }

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (target && containerRef.current && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
    };
  }, [open]);

  const close = () => setOpen(false);
  // On the tablet rail the sidebar is icon-only whether or not the member
  // collapsed it on desktop, so the text follows the same rule as the nav links.
  const textVisibility = collapsed ? "sr-only" : "sr-only lg:not-sr-only";

  return (
    <div
      ref={containerRef}
      className={cn("relative", variant === "sidebar" && "w-full")}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={variant === "sidebar" ? `${user.displayName} — account menu` : "Account menu"}
        title={variant === "sidebar" ? user.displayName : undefined}
        className={cn(
          "flex items-center gap-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-900",
          variant === "sidebar"
            ? cn(
                "w-full py-2",
                collapsed ? "justify-center px-2" : "justify-center px-2 lg:justify-start lg:px-3",
              )
            : "border border-slate-200 p-1.5",
        )}
      >
        <Avatar name={user.displayName} src={user.avatarUrl} size="sm" className="size-7" />
        {variant === "sidebar" ? (
          <span className={cn("min-w-0 flex-1 text-left", textVisibility)}>
            <span className="block truncate text-sm font-medium text-slate-900">
              {user.displayName}
            </span>
            <span className="block truncate text-xs text-slate-500">@{user.username}</span>
          </span>
        ) : null}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-slate-400 transition-transform",
            open && "rotate-180",
            variant === "sidebar" && (collapsed ? "hidden" : "hidden lg:block"),
          )}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          aria-label="Account"
          className={cn(
            "absolute z-50 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg",
            PANEL_POSITION[variant],
          )}
        >
          <div className="px-2.5 pb-1.5 pt-1">
            <p className="truncate text-sm font-medium text-slate-900">{user.displayName}</p>
            <p className="truncate text-xs text-slate-500">@{user.username}</p>
            {user.role ? <p className="truncate text-xs text-slate-500">{user.role}</p> : null}
          </div>

          <MenuLink
            href={profileHref(user.username)}
            icon={UserRound}
            label="Your profile"
            onSelect={close}
          />
          <MenuLink href="/settings/profile" icon={UserCog} label="Edit profile" onSelect={close} />
          <MenuLink
            href="/settings/safety"
            icon={ShieldCheck}
            label="Trust & safety"
            onSelect={close}
          />
          <MenuLink href="/settings/profile" icon={Settings} label="Settings" onSelect={close} />

          <form action={signOutAction} className="mt-1 border-t border-slate-100 pt-1">
            <button type="submit" className={ITEM_CLASS}>
              <LogOut aria-hidden="true" className="size-4 shrink-0" />
              Sign out
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function MenuLink({
  href,
  icon: Icon,
  label,
  onSelect,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  onSelect: () => void;
}) {
  return (
    <Link href={href} className={ITEM_CLASS} onClick={onSelect}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </Link>
  );
}
