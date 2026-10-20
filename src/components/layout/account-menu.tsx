"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import {
  ChevronDown,
  Handshake,
  LogOut,
  Settings,
  ShieldCheck,
  UserCog,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/features/auth/actions";
import { FRIENDS_HREF } from "@/features/friends/rules";
import { Avatar } from "@/components/ui/avatar";
import { SIDEBAR_PANEL, PANEL_SURFACE, TOPBAR_PANEL } from "@/components/ui/panel";
import { TOPBAR_CONTROL } from "@/components/ui/topbar-control";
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

/**
 * Where the panel opens.
 *
 * The sidebar variant opens to the inside of the sidebar so the profile area
 * stays anchored; the navbar variant uses the shared top-bar placement, so the
 * account menu, the timer and the bell all sit in the same place at the same
 * widths (`@/components/ui/panel`).
 */
const PANEL_POSITION: Record<AccountMenuVariant, string> = {
  sidebar: SIDEBAR_PANEL,
  navbar: TOPBAR_PANEL,
};

const ITEM_CLASS =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900";

/**
 * The trigger's own surface, per variant.
 *
 * The two sit on different surfaces — the sidebar is white, the top bar is green —
 * so the hover cannot be shared: a slate hover that reads as a wash on white
 * reads as a grey stain on green. The navbar trigger is the bar's own white tile
 * (`TOPBAR_CONTROL`), the same one the timer, the bell and the composer use and
 * the same shape the design reference gives them, which is also what makes the
 * avatar legible on the green.
 */
const TRIGGER_CLASS: Record<AccountMenuVariant, string> = {
  sidebar: "w-full py-2 text-slate-700 hover:bg-slate-100 hover:text-slate-900",
  navbar: cn(TOPBAR_CONTROL, "p-1"),
};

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
          "flex items-center gap-2 rounded-xl text-sm font-medium transition-colors",
          TRIGGER_CLASS[variant],
          variant === "sidebar" &&
            (collapsed ? "justify-center px-2" : "justify-center px-2 lg:justify-start lg:px-3"),
        )}
      >
        <Avatar
          name={user.displayName}
          src={user.avatarUrl}
          size="sm"
          // On the bar the tile is 40px, so the picture fills it at 32 + 4 + 4;
          // in the sidebar the row is wider and 28 keeps the two lines beside it
          // from being pushed down.
          className={cn(variant === "sidebar" && "size-7")}
        />
        {variant === "sidebar" ? (
          <span className={cn("min-w-0 flex-1 text-left", textVisibility)}>
            <span className="block truncate text-sm font-medium text-slate-900">
              {user.displayName}
            </span>
            <span className="block truncate text-xs text-slate-500">@{user.username}</span>
          </span>
        ) : null}
        {/*
          The panel is a disclosure, not a menu, so the chevron says so on the
          sidebar row, where there is room for it. On the bar the trigger is a
          square tile like the controls beside it, and a caret inside a tile is
          the one mark that would make it look unlike them; `aria-expanded` still
          reports the state.
        */}
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0 text-slate-400 transition-transform",
            open && "rotate-180",
            variant === "navbar" && "hidden",
            variant === "sidebar" && (collapsed ? "hidden" : "hidden lg:block"),
          )}
        />
      </button>

      {open ? (
        <div
          id={panelId}
          aria-label="Account"
          className={cn(
            PANEL_SURFACE,
            PANEL_POSITION[variant],
            "p-1.5",
            // Below `sm` the top-bar placement owns the width (it spans the
            // viewport's gutters); the sidebar panel keeps its own 15rem.
            variant === "navbar" && "sm:w-60",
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
          <MenuLink href={FRIENDS_HREF} icon={Handshake} label="Connections" onSelect={close} />
          <MenuLink href="/account/edit" icon={UserCog} label="Edit profile" onSelect={close} />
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
