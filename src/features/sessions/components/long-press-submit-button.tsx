"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { cn } from "@/lib/utils";

const HOLD_MS = 560;
const MOVE_TOLERANCE = 10;

export function LongPressSubmitButton({
  children,
  pendingLabel = "RSVPing…",
  variant = "primary",
  size = "md",
  className,
}: {
  children: ReactNode;
  pendingLabel?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}) {
  const { pending } = useFormStatus();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const timerRef = useRef<number | null>(null);
  const startedAtRef = useRef<{ x: number; y: number } | null>(null);
  const longPressRef = useRef(false);
  const [progress, setProgress] = useState(0);
  const [pressing, setPressing] = useState(false);

  const clearPress = useCallback(() => {
    if (timerRef.current !== null) window.clearInterval(timerRef.current);
    timerRef.current = null;
    startedAtRef.current = null;
    setPressing(false);
    setProgress(0);
  }, []);

  const cancelPress = useCallback(() => {
    clearPress();
    longPressRef.current = false;
  }, [clearPress]);

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (pending || event.pointerType === "mouse" && event.button !== 0) return;
    buttonRef.current?.setPointerCapture(event.pointerId);
    startedAtRef.current = { x: event.clientX, y: event.clientY };
    longPressRef.current = false;
    setPressing(true);
    const startedAt = performance.now();
    timerRef.current = window.setInterval(() => {
      const next = Math.min(100, ((performance.now() - startedAt) / HOLD_MS) * 100);
      setProgress(next);
      if (next >= 100) {
        if (timerRef.current !== null) window.clearInterval(timerRef.current);
        timerRef.current = null;
        longPressRef.current = true;
        setPressing(false);
        buttonRef.current?.form?.requestSubmit(buttonRef.current);
      }
    }, 40);
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const start = startedAtRef.current;
    if (!start) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > MOVE_TOLERANCE) cancelPress();
  }

  function onClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (longPressRef.current) {
      event.preventDefault();
      event.stopPropagation();
      longPressRef.current = false;
    }
  }

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") cancelPress();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, [cancelPress]);

  return (
    <Button
      ref={buttonRef}
      type="submit"
      variant={variant}
      size={size}
      disabled={pending}
      className={cn("relative overflow-hidden", className)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={clearPress}
      onPointerCancel={cancelPress}
      onLostPointerCapture={clearPress}
      onClick={onClick}
      aria-label={pressing ? "Hold to RSVP" : undefined}
    >
      {pressing ? (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 start-0 bg-white/20 transition-[width] duration-75"
          style={{ width: `${progress}%` }}
        />
      ) : null}
      <span className="relative inline-flex items-center gap-1.5">
        {pending ? <TriblySpinner size="xs" /> : null}
        {pending ? pendingLabel : children}
      </span>
      {pressing ? <span className="sr-only">Keep holding to RSVP</span> : null}
    </Button>
  );
}
