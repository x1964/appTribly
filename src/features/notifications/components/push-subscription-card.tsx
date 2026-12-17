"use client";

import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import {
  subscribePushAction,
  unsubscribePushAction,
} from "@/features/notifications/actions";
import { cn } from "@/lib/utils";

type PushState = "checking" | "off" | "on" | "unsupported" | "denied" | "unconfigured";

/** The VAPID public key arrives base64url-encoded; PushManager wants bytes. */
function applicationServerKey(vapidKey: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (vapidKey.length % 4)) % 4);
  const base64 = (vapidKey + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * "Push on this device" — the subscribe half of Web Push.
 *
 * Delivery itself is not built yet (there is no sender and no VAPID keypair on
 * the server), so the card is honest about that: with no public key configured
 * it explains the state instead of offering a button that cannot work. When a
 * key is configured the flow is the real one — permission prompt, service
 * worker subscription, then the endpoint is stored through the server action
 * under the member's own session.
 */
export function PushSubscriptionCard({ vapidKey }: { vapidKey: string | null }) {
  const { messages } = useI18n();
  const copy = messages.notificationSettings;
  const [state, setState] = useState<PushState>("checking");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;

    async function detect() {
      if (!vapidKey) {
        setState("unconfigured");
        return;
      }
      if (
        typeof window === "undefined" ||
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setState("unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (!cancelled) setState(subscription ? "on" : "off");
      } catch {
        if (!cancelled) setState("off");
      }
    }

    void detect();
    return () => {
      cancelled = true;
    };
  }, [vapidKey]);

  function enable() {
    setMessage(null);
    startTransition(async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setState(permission === "denied" ? "denied" : "off");
          return;
        }

        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: applicationServerKey(vapidKey ?? ""),
        });

        const json = subscription.toJSON();
        const result = await subscribePushAction({
          endpoint: subscription.endpoint,
          keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
          userAgent: navigator.userAgent,
        });

        if (result.status === "error") {
          setMessage(result.message);
          setState("off");
          return;
        }
        setState("on");
      } catch {
        setMessage(copy.saveError);
        setState("off");
      }
    });
  }

  function disable() {
    setMessage(null);
    startTransition(async () => {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (subscription) {
          const result = await unsubscribePushAction(subscription.endpoint);
          if (result.status === "error") {
            setMessage(result.message);
            return;
          }
          await subscription.unsubscribe();
        }
        setState("off");
      } catch {
        setMessage(copy.saveError);
      }
    });
  }

  const body =
    state === "on"
      ? copy.pushOn
      : state === "unsupported"
        ? copy.pushUnsupported
        : state === "denied"
          ? copy.pushDenied
          : state === "unconfigured"
            ? copy.pushNotConfigured
            : copy.pushOff;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <h2 className="text-base font-semibold text-slate-900">{copy.pushTitle}</h2>
      <p className="mt-1 text-sm leading-6 text-slate-600">{copy.pushBody}</p>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        {state === "on" ? (
          <Button type="button" variant="outline" onClick={disable} disabled={pending}>
            {pending ? copy.saving : copy.pushDisable}
          </Button>
        ) : state === "off" ? (
          <Button type="button" onClick={enable} disabled={pending || !vapidKey}>
            {pending ? copy.saving : copy.pushEnable}
          </Button>
        ) : null}
        <p
          className={cn(
            "text-sm",
            state === "on" ? "font-medium text-brand-800" : "text-slate-500",
          )}
          role="status"
        >
          {body}
        </p>
      </div>
      {message ? (
        <p className="mt-2 text-sm font-medium text-red-600" role="alert">
          {message}
        </p>
      ) : null}
    </section>
  );
}
