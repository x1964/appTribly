import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { Suspense } from "react";
import { listPublishedCommunityEvents } from "@/features/community-events/queries";
import { MEETUP_COPY, meetupLang, otherLang } from "@/features/community-events/copy";
import { eventWhenLabel, type MeetupLang } from "@/features/community-events/rules";
import { Skeleton } from "@/components/ui/feedback";
import type { RawSearchParams } from "@/features/discovery/filters";

export const metadata: Metadata = {
  title: "Tribly Meetups — real-life meetups in Alexandria",
  description:
    "Tribly organizes real-life meetups around shared interests in Alexandria, Egypt. See upcoming events and RSVP.",
};

export default function MeetupsIndexPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  return (
    <Suspense fallback={<MeetupsFallback />}>
      <MeetupsScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function MeetupsScreen({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const params = await searchParams;
  const lang: MeetupLang = meetupLang(params);
  const copy = MEETUP_COPY[lang];
  const events = await listPublishedCommunityEvents();

  return (
    <div dir={copy.dir} lang={copy.htmlLang} className="bg-white">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">
              {lang === "ar" ? "فعاليات Tribly" : "Tribly meetups"}
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">{copy.footerNote}</p>
          </div>
          <a
            href={`/meetups?lang=${otherLang(lang)}`}
            className="inline-flex min-h-9 shrink-0 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700"
          >
            {copy.langToggleLabel}
          </a>
        </div>

        {events.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 text-center">
            <p className="font-semibold text-slate-800">
              {lang === "ar" ? "مفيش فعاليات قادمة دلوقتي" : "No upcoming meetups right now"}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              {lang === "ar"
                ? "تابع Tribly — أول meetup في سموحة قريب."
                : "Follow Tribly — the first Smouha meetup is coming soon."}
            </p>
          </div>
        ) : (
          <ul className="flex flex-col gap-4">
            {events.map((event) => {
              const title = lang === "ar" && event.titleAr ? event.titleAr : event.title;
              const place =
                lang === "ar" && event.locationNameAr ? event.locationNameAr : event.locationName;
              return (
                <li key={event.id}>
                  <Link
                    href={`/meetups/${event.slug}${lang === "en" ? "?lang=en" : ""}`}
                    className="block rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-brand-300 hover:bg-brand-50/40 sm:p-6"
                  >
                    <h2 className="text-lg font-bold text-slate-950">{title}</h2>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays aria-hidden="true" className="size-4 text-brand-600" />
                        {eventWhenLabel(event.startsAt, event.timezone, lang)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin aria-hidden="true" className="size-4 text-brand-600" />
                        {place}
                      </span>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function MeetupsFallback() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-10 sm:px-6">
      <Skeleton className="h-10 w-56 rounded-xl" />
      {[0, 1].map((key) => (
        <Skeleton key={key} className="h-28 w-full rounded-2xl" />
      ))}
    </div>
  );
}
