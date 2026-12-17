"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  MessageCircle,
  MessageSquarePlus,
  ShieldCheck,
  UserCog,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { CircleInCircle } from "@/components/ui/circle-in-circle";
import { signOutAction } from "@/features/auth/actions";
import { CONNECTIONS_HREF } from "@/features/friends/rules";
import { Avatar } from "@/components/ui/avatar";
import { InstallAppButton } from "@/components/layout/install-app-button";
import { LanguageSwitcher } from "@/features/i18n/components/language-switcher";
import { SignOutButton } from "@/components/layout/sign-out-button";
import { PANEL_SURFACE, TOPBAR_PANEL } from "@/components/ui/panel";
import { TOPBAR_CONTROL } from "@/components/ui/topbar-control";
import { useSidebar } from "@/components/layout/sidebar-provider";
import { useI18n } from "@/components/shared/i18n";
import {
  FEEDBACK_HREF,
  MESSAGES_HREF,
  profileHref,
  type ShellUser,
} from "@/components/layout/navigation";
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

const ITEM_CLASS =
  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-start text-sm text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900";

/**
 * The trigger's own surface, per variant.
 *
 * The two sit on different surfaces — the sidebar is white, the top bar is green —
 * so the hover cannot be shared: a slate hover that reads as a wash on white
 * reads as a grey stain on green. The navbar trigger is the bar's own white tile
 * (`TOPBAR_CONTROL`), the same one the timer, the bell and the messages shortcut
 * use and the same shape the design reference gives them, which is also what
 * makes the avatar legible on the green.
 */
const TRIGGER_CLASS: Record<AccountMenuVariant, string> = {
  sidebar: "w-full",
  navbar: cn(TOPBAR_CONTROL, "p-1"),
};

export function AccountMenu({
  user,
  variant = "navbar",
  active = false,
}: {
  user: ShellUser;
  variant?: AccountMenuVariant;
  /** Whether the page behind the row belongs to the account. Sidebar only. */
  active?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [portalPosition, setPortalPosition] = useState<{ top: number; left: number } | null>(
    null,
  );
  const { collapsed } = useSidebar();
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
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
      if (
        target &&
        containerRef.current &&
        !containerRef.current.contains(target) &&
        !panelRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }

    // The rail's account row sits inside the nav, which becomes a scrolling
    // column on very short viewports, so its panel is portalled and fixed.
    // Scrolling or resizing would leave a fixed panel pointing at the wrong
    // row, so close it rather than chase the trigger. Scrolling inside the
    // panel itself is fine.
    function handleViewportChange(event?: Event) {
      if (
        event &&
        event.type === "scroll" &&
        panelRef.current &&
        event.target instanceof Node &&
        panelRef.current.contains(event.target)
      ) {
        return;
      }
      setOpen(false);
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    if (variant === "sidebar") {
      window.addEventListener("resize", handleViewportChange);
      document.addEventListener("scroll", handleViewportChange, true);
    }

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      if (variant === "sidebar") {
        window.removeEventListener("resize", handleViewportChange);
        document.removeEventListener("scroll", handleViewportChange, true);
      }
    };
  }, [open, variant]);

  function toggleOpen() {
    if (!open && variant === "sidebar" && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const panelWidth = 240;
      const gutter = 8;
      // Open outside the rail, not outside the row: the row is inset by the
      // rail's own 12px padding, and anchoring to its right edge would put the
      // panel on top of the rail's border. The rail's edge is the seam the
      // member reads as "outside the sidebar".
      const railRight =
        triggerRef.current.closest("aside")?.getBoundingClientRect().right ?? rect.right;
      setPortalPosition({
        top: Math.max(gutter, Math.min(rect.top, window.innerHeight - 360)),
        left: Math.min(
          railRight + gutter,
          Math.max(gutter, window.innerWidth - panelWidth - gutter),
        ),
      });
    }
    setOpen((current) => !current);
  }

  const close = () => setOpen(false);
  // On the tablet rail the sidebar is icon-only whether or not the member
  // collapsed it on desktop, so the text follows the same rule as the nav links.
  const textVisibility = collapsed ? "sr-only" : "sr-only lg:not-sr-only";

  const panelContent = (
    <>
      <div className="px-2.5 pb-1.5 pt-1">
        <p className="truncate text-sm font-medium text-slate-900">{user.displayName}</p>
        <p className="truncate text-xs text-slate-500">@{user.username}</p>
      </div>

      <MenuLink
        href={profileHref(user.username)}
        icon={UserRound}
        label={t("accountMenu.yourProfile")}
        onSelect={close}
      />
      <MenuLink
        href={CONNECTIONS_HREF}
        icon={CircleInCircle}
        label={t("accountMenu.connections")}
        onSelect={close}
      />
      <MenuLink href="/account/edit" icon={UserCog} label={t("accountMenu.editProfile")} onSelect={close} />
      <MenuLink
        href="/settings/safety"
        icon={ShieldCheck}
        label={t("accountMenu.safety")}
        onSelect={close}
      />

      {/*
        The rail carries Messages and Feedback on desktop; the top-bar menu
        carries both for the phone, where the rail is not on screen. One
        destination, one href, no second navigation list.
      */}
      {variant === "navbar" ? (
        <>
          <MenuLink
            href={MESSAGES_HREF}
            icon={MessageCircle}
            label={t("accountMenu.messages")}
            onSelect={close}
          />
          <MenuLink
            href={FEEDBACK_HREF}
            icon={MessageSquarePlus}
            label={t("shell.feedback")}
            onSelect={close}
          />
        </>
      ) : null}

      {/*
        The interface language lives in the account menu because it is the one
        place every member visits and it needs no settings detour. The switcher
        writes the cookie and the profile in one action.
      */}
      <div className="mt-1 border-t border-slate-100 px-1.5 pb-1 pt-2">
        <LanguageSwitcher />
      </div>

      {/*
        Rendered only when the browser has actually offered an install prompt
        (see `install-app-button.tsx`), so there is no row to press twice.
      */}
      <InstallAppButton className={ITEM_CLASS} />

      <form action={signOutAction} className="mt-1 border-t border-slate-100 pt-1">
        <SignOutButton className={ITEM_CLASS} />
      </form>
    </>
  );

  const panelBody = (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{panelContent}</div>
  );

  return (
    <div
      ref={containerRef}
      className={cn("relative", variant === "sidebar" && "w-full")}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={
          variant === "sidebar"
            ? `${user.displayName} — ${t("accountMenu.accountMenu")}`
            : t("accountMenu.accountMenu")
        }
        title={variant === "sidebar" ? user.displayName : undefined}
        className={cn(
          "flex items-center gap-2 rounded-xl text-sm font-medium transition-colors",
          TRIGGER_CLASS[variant],
          variant === "sidebar" && "gap-3 lg:gap-5",
          variant === "sidebar" &&
            (collapsed
              ? "h-12 justify-center px-2"
              : "h-12 justify-center px-2 lg:justify-start lg:px-3"),
          variant === "sidebar" &&
            (active
              ? "bg-slate-100 font-semibold text-neutral-900"
              : "font-medium text-neutral-900 hover:bg-slate-50"),
        )}
      >
        <Avatar
          name={user.displayName}
          src={user.avatarUrl}
          size="sm"
          // On the bar the tile is 40px, so the picture fills it at 32 + 4 + 4.
          // In the rail the row is 56px, so the picture gets a 40px ring that
          // matches the reference's account row.
          // The reference puts a brand-500 ring around the picture in every
          // state, not only while the account is the current page. The tile and
          // the label carry the active state; the ring is the row's identity.
          className={cn(
            variant === "sidebar" && "size-10 ring-2 ring-brand-500",
          )}
        />
        {variant === "sidebar" ? (
          <span className={cn("min-w-0 flex-1 truncate text-start", textVisibility)}>
            {t("accountMenu.account")}
          </span>
        ) : null}
      </button>

      {open ? (
        variant === "sidebar" && portalPosition ? (
          createPortal(
            <div
              ref={panelRef}
              id={panelId}
              aria-label={t("accountMenu.account")}
              style={{ top: portalPosition.top, left: portalPosition.left }}
              className={cn(
                PANEL_SURFACE,
                "fixed max-h-[calc(100dvh-1rem)] w-60 p-1.5",
              )}
            >
              {panelBody}
            </div>,
            document.body,
          )
        ) : (
          <div
            ref={panelRef}
            id={panelId}
            aria-label={t("accountMenu.account")}
            className={cn(
              PANEL_SURFACE,
              TOPBAR_PANEL,
              "p-1.5",
              // Below `sm` the top-bar placement owns the width (it spans the
              // viewport's gutters); from `sm` up the panel keeps its own width.
              "sm:w-60",
            )}
          >
            {panelBody}
          </div>
        )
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
