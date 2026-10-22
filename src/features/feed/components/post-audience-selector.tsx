"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  Globe2,
  Lock,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  POST_VISIBILITY_OPTIONS,
  type PostAudience,
  type PostVisibility,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

const VISIBILITY_ICONS: Record<PostVisibility, LucideIcon> = {
  everyone: Globe2,
  friends: Users,
  specific_communities: Building2,
  only_me: Lock,
};

const POPOVER_WIDTH = 288;

export type AudienceSelection = {
  audience: PostAudience;
  /** Empty means the post is not attributed to a community. */
  tribeId: string;
};

/**
 * The audience trigger and the two surfaces behind it.
 *
 * The first surface is the small fixed popover the reference draws: four
 * choices, each with its own icon circle, sentence and check. Choosing
 * "Specific Communities" opens the second surface — a bottom sheet on a phone
 * and a centred dialog on a desktop — where the member picks one of the
 * communities they actually belong to.
 *
 * Tribly stores one `tribe_id` per post, so the picker is deliberately
 * single-select. The stored audience stays `everyone`; the community is what
 * narrows the post, exactly as `posts_select_visible` already did before this
 * selector existed. There is no `specific_communities` value in the database.
 *
 * The popover is portalled and positioned `fixed`, so it is not clipped by the
 * feed card, and it is marked `data-composer-popover` so the composer's
 * outside-click handler leaves it alone.
 */
export function PostAudienceSelector({
  audience,
  tribeId,
  tribeOptions,
  onChange,
  disabled = false,
  collapsed = false,
}: {
  audience: PostAudience;
  tribeId: string;
  tribeOptions: ReadonlyArray<{ value: string; label: string }>;
  onChange: (selection: AudienceSelection) => void;
  disabled?: boolean;
  /** Hides the text label below `sm` so the collapsed row stays on one line. */
  collapsed?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [communityOpen, setCommunityOpen] = useState(false);
  const [pendingTribeId, setPendingTribeId] = useState(tribeId);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const dialogTitleId = useId();

  // The component is client-only, so portals can render immediately.
  const isMounted = true;

  const current: PostVisibility = tribeId ? "specific_communities" : audience;
  const selectedCommunity = tribeOptions.find((option) => option.value === tribeId);
  const label =
    current === "specific_communities"
      ? selectedCommunity?.label ?? "Community"
      : POST_VISIBILITY_OPTIONS.find((option) => option.value === current)?.label ??
        "Everyone";
  const CurrentIcon = VISIBILITY_ICONS[current];

  // Position the fixed popover against the trigger, flipping above it when the
  // lower half of the viewport is not tall enough. This is the reference's own
  // rule: 8px gap, 16px from every edge, 288px wide.
  useLayoutEffect(() => {
    if (!open) return;

    function place() {
      const trigger = triggerRef.current;
      if (!trigger) return;

      const rect = trigger.getBoundingClientRect();
      const height = panelRef.current?.offsetHeight || 320;
      let top = rect.bottom + 8;

      if (top + height > window.innerHeight - 16) {
        top = Math.max(16, rect.top - height - 8);
      }

      let left = rect.left;
      if (left + POPOVER_WIDTH > window.innerWidth - 16) {
        left = window.innerWidth - POPOVER_WIDTH - 16;
      }
      if (left < 16) left = 16;

      setPosition({ top, left });
    }

    place();
    const frame = requestAnimationFrame(place);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  // The popover's own dismissal. The composer's handler ignores anything inside
  // `[data-composer-popover]`, so an outside click closes this surface without
  // also collapsing the composer.
  useEffect(() => {
    if (!open) return;

    function onPointerDown(event: MouseEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      setOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  // Move focus into the popover so a keyboard user can choose immediately.
  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => {
      const selected = panelRef.current?.querySelector<HTMLButtonElement>(
        "[data-selected='true']",
      );
      const first = panelRef.current?.querySelector<HTMLButtonElement>("button");
      (selected ?? first)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!communityOpen) return;
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus());
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      setCommunityOpen(false);
    }

    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [communityOpen]);

  function choose(option: PostVisibility) {
    if (disabled) return;

    if (option === "specific_communities") {
      setOpen(false);
      setPendingTribeId(tribeId);
      setCommunityOpen(true);
      return;
    }

    onChange({ audience: option, tribeId: "" });
    setOpen(false);
  }

  function chooseCommunity() {
    if (!pendingTribeId) return;
    onChange({ audience: "everyone", tribeId: pendingTribeId });
    setCommunityOpen(false);
  }

  const triggerTone =
    current === "everyone"
      ? "border-brand-200/80 bg-brand-50 text-brand-800 hover:bg-brand-100/70"
      : current === "only_me"
        ? "border-slate-200 bg-slate-50 text-slate-500 hover:bg-slate-100"
        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={(event) => {
          event.stopPropagation();
          setOpen((value) => !value);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Audience: ${label}. Change who can see this post.`}
        title={label}
        className={cn(
          "inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 disabled:cursor-not-allowed disabled:opacity-60",
          triggerTone,
        )}
      >
        <CurrentIcon aria-hidden="true" className="size-4 shrink-0" />
        <span
          className={cn(
            "max-w-36 truncate",
            collapsed && "hidden min-[380px]:inline",
          )}
        >
          {label}
        </span>
        <ChevronDown aria-hidden="true" className="size-3 shrink-0 opacity-70" />
      </button>

      {isMounted && open && position
        ? createPortal(
            <div
              ref={panelRef}
              data-composer-popover
              role="dialog"
              aria-label="Who can see this post?"
              style={{ top: position.top, left: position.left }}
              className="fixed z-[9999] w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
            >
              <div className="border-b border-slate-100 p-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Who can see this post?
                </h3>
              </div>
              <div className="py-1">
                {POST_VISIBILITY_OPTIONS.map((option) => {
                  const Icon = VISIBILITY_ICONS[option.value];
                  const selected = current === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      data-selected={selected}
                      onClick={() => choose(option.value)}
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none",
                        selected && "bg-brand-50/70 hover:bg-brand-50",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-10 shrink-0 place-items-center rounded-full",
                          selected
                            ? "bg-brand-100 text-brand-800"
                            : "bg-slate-100 text-slate-500",
                        )}
                      >
                        <Icon aria-hidden="true" className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold text-slate-900">
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                          {option.description}
                        </span>
                      </span>
                      {selected ? (
                        <Check
                          aria-hidden="true"
                          className="mt-2 size-4 shrink-0 text-brand-700"
                        />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body,
          )
        : null}

      {isMounted && communityOpen
        ? createPortal(
            <div
              data-composer-popover
              data-composer-dialog
              className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/50 md:items-center md:p-4"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setCommunityOpen(false);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby={dialogTitleId}
                className="relative flex max-h-[85vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-xl md:rounded-2xl"
              >
                <div className="flex items-center gap-2 border-b border-slate-100 p-4">
                  <button
                    type="button"
                    onClick={() => setCommunityOpen(false)}
                    className="grid size-9 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    aria-label="Back"
                  >
                    <ArrowLeft aria-hidden="true" className="size-5" />
                  </button>
                  <h3
                    id={dialogTitleId}
                    className="min-w-0 flex-1 text-center text-sm font-semibold text-slate-900"
                  >
                    Select a community
                  </h3>
                  <button
                    ref={closeButtonRef}
                    type="button"
                    onClick={() => setCommunityOpen(false)}
                    className="grid size-9 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    aria-label="Close"
                  >
                    <X aria-hidden="true" className="size-5" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  {tribeOptions.length === 0 ? (
                    <div className="px-4 py-10 text-center">
                      <span className="mx-auto grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500">
                        <Building2 aria-hidden="true" className="size-6" />
                      </span>
                      <p className="mt-3 text-sm font-semibold text-slate-900">
                        No communities yet
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-slate-500">
                        Join a community before sharing a post with one.
                      </p>
                      <Link
                        href="/tribes"
                        onClick={() => setCommunityOpen(false)}
                        className="mt-4 inline-flex h-9 items-center rounded-full border border-slate-300 px-4 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        Find a community
                      </Link>
                    </div>
                  ) : (
                    <>
                      <p className="mb-3 px-1 text-xs leading-relaxed text-slate-500">
                        A Tribly post can be shared with one community.
                      </p>
                      <ul className="space-y-2">
                        {tribeOptions.map((option) => {
                          const selected = option.value === pendingTribeId;
                          return (
                            <li key={option.value}>
                              <button
                                type="button"
                                onClick={() => setPendingTribeId(option.value)}
                                aria-pressed={selected}
                                className={cn(
                                  "flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors",
                                  selected
                                    ? "border-brand-300 bg-brand-50"
                                    : "border-slate-200 bg-white hover:bg-slate-50",
                                )}
                              >
                                <span
                                  className={cn(
                                    "grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold",
                                    selected
                                      ? "bg-brand-100 text-brand-800"
                                      : "bg-slate-100 text-slate-600",
                                  )}
                                >
                                  {option.label.slice(0, 1).toUpperCase()}
                                </span>
                                <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-900">
                                  {option.label}
                                </span>
                                {selected ? (
                                  <Check
                                    aria-hidden="true"
                                    className="size-4 shrink-0 text-brand-700"
                                  />
                                ) : null}
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>

                {tribeOptions.length > 0 ? (
                  <div className="border-t border-slate-100 p-4">
                    <button
                      type="button"
                      disabled={!pendingTribeId}
                      onClick={chooseCommunity}
                      className={cn(
                        "h-11 w-full rounded-xl px-4 text-sm font-semibold transition-colors",
                        pendingTribeId
                          ? "bg-brand-500 text-brand-950 hover:bg-brand-600"
                          : "cursor-not-allowed bg-slate-100 text-slate-400",
                      )}
                    >
                      Select
                    </button>
                  </div>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
