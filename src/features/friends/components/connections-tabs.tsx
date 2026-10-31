"use client";

import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { CONNECTIONS_HREF } from "@/features/friends/rules";
import { cn } from "@/lib/utils";

export type ConnectionsTabId = "friends" | "requests";

const TABS: ReadonlyArray<{
  id: ConnectionsTabId;
  label: string;
  title: string;
}> = [
  {
    id: "friends",
    label: "Connections",
    title: "The members who accepted you, and who you accepted.",
  },
  {
    id: "requests",
    label: "Requests",
    title: "Requests waiting for your answer, and yours waiting on somebody else.",
  },
];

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
 * The two list views behind Connections, switched in the browser.
 *
 * Both views draw the same overview the page already read, so the server work
 * is identical whichever tab is open. The tabs used to be links, which meant a
 * full navigation — and the platform loading screen — to reveal data that was
 * already on the page. Both panels are rendered once and only the selected one
 * is shown, so a tab is a class change.
 *
 * `initialTab` is the view `?tab=` named when the page rendered, so a deep link,
 * a reload and a shared notification URL still open the right view. The
 * controls stay `<a href>`, so a cmd click, a middle click or a browser without
 * JavaScript still gets the real page. The address bar keeps the entry URL while
 * switching, because Next routes `replaceState` through its navigator and would
 * refetch the page.
 *
 * The counts come from the database, from the same read the lists draw — never a
 * placeholder — so a member with nothing to answer can see the zero without
 * opening the tab.
 */
export function ConnectionsTabs({
  initialTab,
  friendCount,
  requestCount,
  friendsPanel,
  requestsPanel,
}: {
  /** The view named by `?tab=` when the page was rendered. */
  initialTab: ConnectionsTabId;
  friendCount: number;
  requestCount: number;
  /** The server-rendered list of connections. */
  friendsPanel: ReactNode;
  /** The server-rendered requests, in and out. */
  requestsPanel: ReactNode;
}) {
  const [active, setActive] = useState<ConnectionsTabId>(initialTab);
  const base = useId();
  const controls = useRef(new Map<ConnectionsTabId, HTMLAnchorElement>());
  const counts: Record<ConnectionsTabId, number> = {
    friends: friendCount,
    requests: requestCount,
  };
  const panels: Record<ConnectionsTabId, ReactNode> = {
    friends: friendsPanel,
    requests: requestsPanel,
  };
  const activeIndex = Math.max(
    0,
    TABS.findIndex((tab) => tab.id === active),
  );

  function choose(tab: ConnectionsTabId, focus = false) {
    setActive(tab);
    if (focus) controls.current.get(tab)?.focus();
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
              ? TABS.length - 1 - activeIndex
              : 0;

    if (step === 0) return;

    event.preventDefault();
    const next = TABS[(activeIndex + step + TABS.length) % TABS.length];
    if (next) choose(next.id, true);
  }

  return (
    <div className="flex flex-col gap-4">
      <nav
        aria-label="Connections sections"
        className="-mx-4 overflow-x-auto overscroll-x-contain px-4 sm:mx-0 sm:px-0"
      >
        <div
          role="tablist"
          aria-orientation="horizontal"
          className="flex min-w-max items-center gap-1 border-b border-slate-200"
        >
          {TABS.map((tab) => {
            const selected = tab.id === active;
            return (
              <a
                key={tab.id}
                href={`${CONNECTIONS_HREF}?tab=${tab.id}`}
                role="tab"
                id={`${base}-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`${base}-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                title={tab.title}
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
                  choose(tab.id);
                }}
                onKeyDown={onKeyDown}
                className={cn(
                  "-mb-px inline-flex items-center gap-2 rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-1",
                  selected
                    ? "border-brand-600 text-brand-800"
                    : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900",
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                    selected ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-600",
                  )}
                >
                  {counts[tab.id].toLocaleString("en-US")}
                </span>
              </a>
            );
          })}
        </div>
      </nav>

      {TABS.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${base}-panel-${tab.id}`}
          aria-labelledby={`${base}-tab-${tab.id}`}
          // `hidden` on the wrapper (not a child) so a panel's own `flex` cannot
          // bring it back on screen.
          className={cn(tab.id !== active && "hidden")}
        >
          {panels[tab.id]}
        </div>
      ))}
    </div>
  );
}
