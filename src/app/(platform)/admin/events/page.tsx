import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, Download } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import {
  getAdminCommunityEvents,
  getAdminEventRegistrations,
  getAdminEventStats,
  isPlatformAdmin,
} from "@/features/community-events/queries";
import {
  conversionPercent,
  eventWhenLabel,
  interestDisplayLabel,
  popularInterests,
  seatsLeft,
} from "@/features/community-events/rules";
import { AdminEventControls } from "@/features/community-events/components/admin-event-controls";
import { AdminAttendeeActions } from "@/features/community-events/components/admin-attendee-actions";
import { AdminUnavailable } from "@/features/admin/components/admin-console";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import type { RawSearchParams } from "@/features/discovery/filters";

/**
 * Private event operations: registrations, capacity, analytics and the CSV
 * export. Every read goes through an admin RPC that re-checks
 * `is_platform_admin()`; this page only arranges what the database returned.
 */
export default function AdminEventsPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<AdminEventsFallback />}>
      <AdminEventsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminEventsScreen({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const viewer = await requireViewer("/admin/events");
  if (viewer.status === "setup-required") return <SetupNotice area="Event admin" />;

  const params = await searchParams;
  const admin = await isPlatformAdmin();
  if (!admin) return <AdminUnavailable reason="not-authorized" />;

  const events = await getAdminCommunityEvents();
  if (events === null) return <AdminUnavailable reason="unavailable" />;

  const requested = Array.isArray(params.event) ? params.event[0] : params.event;
  const event = events.find((entry) => entry.id === requested) ?? events[0] ?? null;

  if (!event) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6">
        <BackLink />
        <Alert tone="info" title="No events yet">
          <p>Create the first community event and it will appear here.</p>
        </Alert>
      </div>
    );
  }

  const [registrations, stats] = await Promise.all([
    getAdminEventRegistrations(event.id),
    getAdminEventStats(event.id),
  ]);
  if (registrations === null) return <AdminUnavailable reason="unavailable" />;

  const confirmed = registrations.filter((row) => row.status === "confirmed");
  const left = seatsLeft(confirmed.length, event.capacity);
  const views = stats?.reduce((total, row) => total + row.views, 0) ?? event.totalViews;
  const conversion = conversionPercent(views, confirmed.length);
  const popular = popularInterests(confirmed);

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <BackLink />
        <a
          href={`/admin/events/export?event=${event.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-brand-300 hover:text-brand-800"
        >
          <Download aria-hidden="true" className="size-4" />
          Export CSV
        </a>
      </div>

      <header>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950">
          {event.titleAr ?? event.title}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {eventWhenLabel(event.startsAt, event.timezone, "en")} · {event.locationName} ·{" "}
          {event.status}
        </p>
      </header>

      {events.length > 1 ? (
        <nav className="flex flex-wrap gap-2" aria-label="Events">
          {events.map((entry) => (
            <Link
              key={entry.id}
              href={`/admin/events?event=${entry.id}`}
              className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                entry.id === event.id
                  ? "border-brand-600 bg-brand-500 text-brand-950"
                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
              }`}
            >
              {entry.titleAr ?? entry.title}
            </Link>
          ))}
        </nav>
      ) : null}

      {/* Overview */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Confirmed" value={String(confirmed.length)} hint={`of ${event.capacity} seats`} />
        <StatCard label="Seats left" value={String(left)} />
        <StatCard label="Page views" value={String(views)} />
        <StatCard
          label="Conversion"
          value={conversion === null ? "—" : `${conversion}%`}
          hint="views → registrations"
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-slate-900">Event settings</h2>
          <div className="mt-4">
            <AdminEventControls
              eventId={event.id}
              capacity={event.capacity}
              status={event.status}
            />
          </div>
          {popular.length > 0 ? (
            <div className="mt-6">
              <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Most popular interests
              </h3>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {popular.map((entry) => (
                  <li
                    key={entry.value}
                    className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-900 ring-1 ring-brand-100"
                  >
                    {entry.label} · {entry.count}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Daily stats ({stats?.length ?? 0} days)
          </h2>
          {stats && stats.length > 0 ? (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-start text-xs text-slate-500">
                    <th className="py-2 pe-4 text-start font-medium">Day</th>
                    <th className="py-2 pe-4 text-start font-medium">Views</th>
                    <th className="py-2 text-start font-medium">Registrations</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.map((row) => (
                    <tr key={row.day} className="border-b border-slate-100 last:border-0">
                      <td className="py-2 pe-4 text-slate-700">{row.day}</td>
                      <td className="py-2 pe-4 text-slate-700">{row.views}</td>
                      <td className="py-2 text-slate-700">{row.registrations}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-500">No stats recorded yet.</p>
          )}
        </section>
      </div>

      {/* Attendees */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            Attendees ({registrations.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Phone numbers are visible only here — never on the public page.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-start text-xs text-slate-500">
                <th className="px-5 py-3 text-start font-medium">Name</th>
                <th className="px-3 py-3 text-start font-medium">WhatsApp</th>
                <th className="px-3 py-3 text-start font-medium">Interests</th>
                <th className="px-3 py-3 text-start font-medium">Registered</th>
                <th className="px-3 py-3 text-start font-medium">Status</th>
                <th className="px-5 py-3 text-start font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {registrations.map((row) => (
                <tr key={row.id} className="border-b border-slate-50 last:border-0">
                  <td className="px-5 py-3 font-medium text-slate-900">{row.fullName}</td>
                  <td className="px-3 py-3 text-slate-600" dir="ltr">
                    +{row.phone}
                  </td>
                  <td className="px-3 py-3 text-slate-600">
                    {row.interests.length > 0
                      ? row.interests.map(interestDisplayLabel).join("، ")
                      : "—"}
                  </td>
                  <td className="px-3 py-3 text-slate-600">
                    {new Date(row.registeredAt).toLocaleString("en-GB", {
                      day: "numeric",
                      month: "short",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        row.status === "confirmed"
                          ? "bg-brand-50 text-brand-800 ring-1 ring-brand-200"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {row.status}
                    </span>
                  </td>
                  <td className="px-5 py-3">
                    <AdminAttendeeActions
                      registration={row}
                      event={{
                        title: event.title,
                        startsAt: event.startsAt,
                        timezone: event.timezone,
                        locationName: event.locationName,
                      }}
                    />
                  </td>
                </tr>
              ))}
              {registrations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                    No registrations yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-950">{value}</p>
      {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
    </div>
  );
}

function BackLink() {
  return (
    <Link
      href="/admin"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-800"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      Admin console
    </Link>
  );
}

function AdminEventsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <Skeleton className="h-8 w-48 rounded-lg" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-24 w-full rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-96 w-full rounded-2xl" />
    </div>
  );
}
