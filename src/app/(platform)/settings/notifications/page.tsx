import { Suspense } from "react";
import { requireViewer } from "@/features/auth/queries";
import { NotificationPreferencesForm } from "@/features/notifications/components/notification-preferences-form";
import { PushSubscriptionCard } from "@/features/notifications/components/push-subscription-card";
import {
  getNotificationPreferences,
} from "@/features/notifications/queries";
import { resolveLocale } from "@/features/i18n/server";
import { messages } from "@/lib/i18n/messages";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";

/**
 * Settings → Notifications.
 *
 * Two honest halves: the category switches (stored per member in
 * `notification_preferences`, absent row = all on) and this device's Web Push
 * subscription (`push_subscriptions`). Push delivery itself is not wired yet —
 * the card says so and only offers the button when a VAPID public key is
 * configured, rather than pretending a subscribe that can never fire.
 */
export default function NotificationSettingsPage() {
  return (
    <Suspense fallback={<NotificationsFallback />}>
      <NotificationsScreen />
    </Suspense>
  );
}

async function NotificationsScreen() {
  const viewer = await requireViewer("/settings/notifications");
  if (viewer.status === "setup-required") return <SetupNotice area="Notifications" />;

  const [prefs, locale] = await Promise.all([getNotificationPreferences(), resolveLocale()]);
  const copy = messages[locale].notificationSettings;
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null;

  return (
    <div className="flex flex-col gap-5">
      {prefs.unsupported ? (
        <Alert tone="warning" title={copy.unavailable}>
          <p>
            Apply{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/0078_member_locale_and_push.sql
            </code>{" "}
            to enable per-category switches and push subscriptions.
          </p>
        </Alert>
      ) : prefs.failed ? (
        <Alert tone="error" title={copy.saveError}>
          <p>Refresh the page to try again.</p>
        </Alert>
      ) : null}

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="text-base font-semibold text-slate-900">{copy.title}</h2>
        <p className="mt-1 text-sm leading-6 text-slate-600">{copy.body}</p>
        <div className="mt-4">
          {prefs.unsupported || prefs.failed ? null : (
            <NotificationPreferencesForm initial={prefs.preferences} />
          )}
        </div>
      </section>

      <PushSubscriptionCard vapidKey={vapidKey} />
    </div>
  );
}

function NotificationsFallback() {
  return (
    <div className="flex flex-col gap-5">
      <Skeleton className="h-64 w-full rounded-xl" />
      <Skeleton className="h-36 w-full rounded-xl" />
    </div>
  );
}
