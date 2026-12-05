"use client";

import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Archive } from "lucide-react";
import { setPostArchiveAction } from "@/features/feed/actions";
import { cn } from "@/lib/utils";

/**
 * Swipe-to-archive for a feed card (0074).
 *
 * A horizontal drag past the threshold archives the post: the card slides out
 * in the drag direction and the list drops the row. It is a pointer gesture,
 * so it only engages on touch and pen — a mouse keeps the text selectable and
 * the actions menu remains the desktop and keyboard path to the same action.
 *
 * Vertical intent is never captured: the wrapper declares `touch-action:
 * pan-y`, so the page keeps scrolling normally and the gesture only claims
 * the pointer once the drag is clearly horizontal.
 */

const ARCHIVE_THRESHOLD = 72;
const INTENT_SLOP = 10;
const EXIT_MS = 200;

export function SwipeToArchive({
  postId,
  enabled,
  onArchived,
  children,
}: {
  postId: string;
  enabled: boolean;
  /** Called once the archive is recorded, so the list can drop the row. */
  onArchived: () => void;
  children: ReactNode;
}) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const gesture = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    axis: "undecided" | "x" | "y";
  } | null>(null);

  if (!enabled) return <>{children}</>;

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (busy || event.pointerType === "mouse") return;
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: "undecided",
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;

    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;

    if (current.axis === "undecided") {
      if (Math.abs(dx) > INTENT_SLOP && Math.abs(dx) > Math.abs(dy) * 1.2) {
        current.axis = "x";
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
      } else if (Math.abs(dy) > INTENT_SLOP) {
        // Vertical scroll wins; release the gesture without capturing.
        gesture.current = null;
      }
      return;
    }

    if (current.axis === "x") setOffset(dx);
  }

  function finishGesture(event: PointerEvent<HTMLDivElement>, allowArchive: boolean) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (current.axis !== "x") return;

    if (allowArchive && Math.abs(offset) >= ARCHIVE_THRESHOLD) {
      void archivePost(Math.sign(offset) || 1);
    } else {
      setDragging(false);
      setOffset(0);
    }
  }

  async function archivePost(direction: number) {
    setBusy(true);
    const result = await setPostArchiveAction({ postId, archived: true });
    if (result.status !== "success") {
      // Spring back; the menu still offers the same action for a retry.
      setBusy(false);
      setDragging(false);
      setOffset(0);
      return;
    }

    // Slide the card fully out in the drag direction, then let the list drop it.
    setDragging(false);
    setOffset(direction * (window.innerWidth + 96));
    window.setTimeout(onArchived, EXIT_MS);
  }

  const revealing = Math.abs(offset) > INTENT_SLOP;

  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className={cn(
          "absolute inset-0 flex items-center justify-center gap-2 rounded-2xl bg-amber-50 text-amber-700 ring-1 ring-amber-200 transition-opacity duration-150",
          revealing ? "opacity-100" : "opacity-0",
        )}
      >
        <Archive aria-hidden="true" className="size-5" />
        <span className="text-sm font-semibold">Archive</span>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishGesture(event, true)}
        onPointerCancel={(event) => finishGesture(event, false)}
        style={{
          touchAction: "pan-y",
          transform: `translateX(${offset}px) rotate(${offset * 0.02}deg)`,
          transition: dragging || busy ? "none" : `transform ${EXIT_MS}ms ease-out`,
        }}
        className={cn("relative", busy && "pointer-events-none")}
      >
        {children}
      </div>
    </div>
  );
}
