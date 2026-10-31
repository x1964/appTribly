"use client";

import {
  createContext,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import type { ProfileCardTab } from "@/features/profiles/components/profile-card";

/**
 * The profile's open section, shared by everything on the page that can change
 * it.
 *
 * It lives above both columns because two different surfaces point at the same
 * sections: the tab list beside the posts, and the counted tiles in the identity
 * card. Reading and writing one piece of state is what keeps a click on
 * "Communities" in either place free of a request — the second surface is not a
 * link to a page, it is the same switch.
 */
const ProfileTabsContext = createContext<{
  active: string;
  select: (id: string) => void;
} | null>(null);

function useProfileTabs() {
  const value = useContext(ProfileTabsContext);
  if (!value) {
    throw new Error("ProfilePanel and ProfileTabLink need a ProfileTabsProvider");
  }
  return value;
}

/** A plain left click is ours; every other click belongs to the browser. */
function isPlainClick(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/**
 * The open section of one profile, held in the browser.
 *
 * `initialTab` is the section the URL named when the page was rendered, so a
 * shared link and a reload still land where they should. After that, flipping
 * sections is local state: no request, no spinner, no scroll reset.
 *
 * The address bar deliberately keeps the entry URL while the member switches.
 * Rewriting it with the History API would describe the view more honestly, but
 * Next.js routes `replaceState` through its own navigator, which refetches the
 * page — precisely the round trip this removes. A section that needs to be
 * linked to is linked to from outside, not copied out of the bar after a click.
 */
export function ProfileTabsProvider({
  initialTab,
  children,
}: {
  /** The section named by `?tab=` when the page was rendered. */
  initialTab: string;
  children?: ReactNode;
}) {
  const [active, setActive] = useState(initialTab);
  const value = useMemo(() => ({ active, select: setActive }), [active]);

  return <ProfileTabsContext.Provider value={value}>{children}</ProfileTabsContext.Provider>;
}

/**
 * The content column of a member's profile: the section switcher and the
 * section it selects.
 *
 * Every section is rendered on the server, once, and stays mounted. Choosing one
 * is therefore a class change in the browser — the section is already there — so
 * a tab feels like a tab and not like a second page. A section whose data is
 * slow streams in behind its own `<Suspense>` from the page, so the identity
 * card and the tab bar arrive first and a tab opened before its content landed
 * shows a placeholder rather than an empty frame.
 *
 * This is an ARIA tab list, not a row of links: the controls select panels on
 * the same page, and a screen reader should hear that with `aria-selected`.
 * Each control is still an `<a href>`, so a middle click or a cmd click opens
 * the section in a new tab, and a visitor without JavaScript gets a full page.
 */
export function ProfilePanel({
  tabs,
  panels,
}: {
  tabs: ProfileCardTab[];
  /** The server-rendered content of each section, keyed by tab id. */
  panels: Record<string, ReactNode>;
}) {
  const { active, select } = useProfileTabs();
  const base = useId();
  const controls = useRef(new Map<string, HTMLAnchorElement>());
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => tab.id === active),
  );

  if (tabs.length === 0) {
    return <div className="min-h-24">{panels[active]}</div>;
  }

  function choose(tab: ProfileCardTab, focus = false) {
    select(tab.id);
    if (focus) controls.current.get(tab.id)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLAnchorElement>) {
    const step =
      event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowLeft"
          ? -1
          : event.key === "Home"
            ? -activeIndex
            : event.key === "End"
              ? tabs.length - 1 - activeIndex
              : 0;

    if (step === 0) return;

    event.preventDefault();
    const next = tabs[(activeIndex + step + tabs.length) % tabs.length];
    if (next) choose(next, true);
  }

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-200 bg-white p-2 sm:p-3">
        <div
          role="tablist"
          aria-label="Profile sections"
          aria-orientation="horizontal"
          className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {tabs.map((tab) => {
            const selected = tab.id === active;
            return (
              <a
                key={tab.id}
                href={tab.href}
                role="tab"
                id={`${base}-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`${base}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                ref={(node) => {
                  if (node) {
                    controls.current.set(tab.id, node);
                  } else {
                    controls.current.delete(tab.id);
                  }
                }}
                onClick={(event) => {
                  if (!isPlainClick(event)) return;
                  event.preventDefault();
                  choose(tab);
                }}
                onKeyDown={onKeyDown}
                className={cn(
                  "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm leading-5 font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-1",
                  selected
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                {tab.icon ? (
                  <span
                    aria-hidden="true"
                    className={cn(
                      "hidden sm:inline-flex",
                      selected ? "text-white" : "text-slate-400",
                    )}
                  >
                    {tab.icon}
                  </span>
                ) : null}
                {tab.label}
                {typeof tab.count === "number" && tab.count > 0 ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold tabular-nums",
                      selected ? "bg-white/20 text-white" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {tab.count.toLocaleString("en-US")}
                  </span>
                ) : null}
              </a>
            );
          })}
        </div>
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-panel-${tab.id}`}
          aria-labelledby={`${base}-tab-${tab.id}`}
          // `hidden` alone is enough for assistive technology, and the wrapper
          // carries it rather than a child, so a panel's own `flex` utility
          // cannot bring it back on screen.
          className={cn("min-h-24", tab.id !== active && "hidden")}
        >
          {panels[tab.id]}
        </div>
      ))}
    </Card>
  );
}

/**
 * A link that opens a profile section instead of a page.
 *
 * The identity card's counted tiles use this so "Communities 4" selects the
 * Communities section in place. `href` is kept for the cases where the browser
 * is right and we are not: a middle click, a cmd click, or no JavaScript.
 */
export function ProfileTabLink({
  tab,
  href,
  className,
  children,
}: {
  tab: string;
  href: string;
  className?: string;
  children: ReactNode;
}) {
  const { select } = useProfileTabs();

  return (
    <a
      href={href}
      className={className}
      onClick={(event) => {
        if (!isPlainClick(event)) return;
        event.preventDefault();
        select(tab);
      }}
    >
      {children}
    </a>
  );
}
