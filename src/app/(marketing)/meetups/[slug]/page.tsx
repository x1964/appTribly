import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { getCommunityEventBySlug, getEventSeatsLeft } from "@/features/community-events/queries";
import { MEETUP_COPY, meetupLang } from "@/features/community-events/copy";
import {
  eventWhenLabel,
  eventZoneLabel,
  type MeetupLang,
} from "@/features/community-events/rules";
import {
  RsvpForm,
  RsvpLangToggle,
  ShareEventButton,
} from "@/features/community-events/components/rsvp-form";
import { EventViewTracker } from "@/features/community-events/components/event-view-tracker";
import { Skeleton } from "@/components/ui/feedback";
import { eventSlugSchema } from "@/features/community-events/schemas";
import type { RawSearchParams } from "@/features/discovery/filters";

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<RawSearchParams>;

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}): Promise<Metadata> {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const parsed = eventSlugSchema.safeParse(slug);
  const lang = meetupLang(sp);
  const copy = MEETUP_COPY[lang];
  if (!parsed.success) return { title: copy.metaTitle };

  const event = await getCommunityEventBySlug(parsed.data);
  if (!event) return { title: copy.metaTitle };

  const title = lang === "ar" && event.titleAr ? event.titleAr : event.title;
  const description =
    (lang === "ar" ? event.descriptionAr : event.description) ?? copy.metaDescription;
  const when = eventWhenLabel(event.startsAt, event.timezone, lang);
  const place = lang === "ar" && event.locationNameAr ? event.locationNameAr : event.locationName;

  return {
    title,
    description,
    alternates: { canonical: `/meetups/${event.slug}` },
    openGraph: {
      type: "website",
      url: `/meetups/${event.slug}`,
      title: `${title} — Tribly`,
      description: `${description} — ${when} · ${place}`,
      siteName: "Tribly",
      locale: lang === "ar" ? "ar_EG" : "en_US",
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} — Tribly`,
      description: `${when} · ${place}`,
    },
  };
}

export default function MeetupPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<MeetupFallback />}>
      <MeetupScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function MeetupScreen({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const parsed = eventSlugSchema.safeParse(slug);
  const lang: MeetupLang = meetupLang(sp);
  const copy = MEETUP_COPY[lang];
  if (!parsed.success) notFound();

  const event = await getCommunityEventBySlug(parsed.data);
  if (!event) notFound();

  const [seatsLeftCount, zone] = await Promise.all([
    getEventSeatsLeft(event.slug),
    Promise.resolve(eventZoneLabel(event.timezone, event.startsAt)),
  ]);
  const remaining = seatsLeftCount;

  const title = lang === "ar" && event.titleAr ? event.titleAr : event.title;
  const description = lang === "ar" ? event.descriptionAr : event.description;
  const place = lang === "ar" && event.locationNameAr ? event.locationNameAr : event.locationName;
  const when = eventWhenLabel(event.startsAt, event.timezone, lang);
  const dir = copy.dir;

  return (
    <div dir={dir} lang={copy.htmlLang} className="bg-white">
      <EventViewTracker slug={event.slug} />

      {/* Hero */}
      <section className="border-b border-slate-100 bg-gradient-to-b from-brand-50/60 to-white">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-10 sm:px-6 sm:py-14">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold tracking-[0.18em] text-brand-700 uppercase">
              {copy.heroKicker}
            </p>
            <RsvpLangToggle slug={event.slug} lang={lang} />
          </div>

          <h1 className="text-balance text-3xl font-bold leading-[1.15] tracking-tight text-slate-950 sm:text-[2.6rem]">
            {title}
          </h1>

          <dl className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-600" />
              <div>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  {copy.whenLabel}
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 sm:text-base">
                  {when}
                  {zone ? <span className="text-slate-500"> ({zone})</span> : null}
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <MapPin aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-600" />
              <div>
                <dt className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  {copy.whereLabel}
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 sm:text-base">{place}</dd>
              </div>
            </div>
          </dl>

          {remaining !== null ? (
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-4 py-1.5 text-sm font-semibold text-brand-800">
              <Users aria-hidden="true" className="size-4" />
              {copy.seatsLabel(remaining, event.capacity)}
            </p>
          ) : null}

          {description ? (
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">
                {copy.aboutLabel}
              </h2>
              <p className="mt-2 text-base leading-8 text-slate-700">{description}</p>
            </div>
          ) : null}
        </div>
      </section>

      {/* RSVP */}
      <section className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
          <h2 className="text-xl font-bold text-slate-950 sm:text-2xl">{copy.formTitle}</h2>
          <p className="mt-1.5 text-sm leading-6 text-slate-600">{copy.formSubtitle}</p>
          <div className="mt-6">
            {remaining === 0 || event.status !== "published" ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <p className="font-semibold text-amber-900">{copy.closedTitle}</p>
                <p className="mt-1 text-sm leading-6 text-amber-800">{copy.closedBody}</p>
              </div>
            ) : (
              <RsvpForm event={event} lang={lang} seatsLeft={remaining} />
            )}
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center gap-3 text-center">
          <ShareEventButton
            label={copy.shareLabel}
            text={`${title} — ${when} · ${place}`}
          />
          <p className="max-w-md text-xs leading-5 text-slate-500">{copy.footerNote}</p>
          <Link
            href="/"
            className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
          >
            {copy.backToTribly}
          </Link>
        </div>
      </section>
    </div>
  );
}

function MeetupFallback() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Skeleton className="h-6 w-40 rounded-full" />
      <Skeleton className="mt-4 h-12 w-3/4 rounded-xl" />
      <div className="mt-6 grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-24 w-full rounded-2xl" />
      </div>
      <Skeleton className="mt-8 h-96 w-full rounded-3xl" />
    </div>
  );
}
