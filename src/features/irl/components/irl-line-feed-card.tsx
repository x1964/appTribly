import Link from "next/link";
import { CalendarDays, Clock3, MapPin, Radio, Sparkles } from "lucide-react";
import { activityMeta, areaLabels, cityLabel, daysSummary, timesSummary } from "@/features/irl/rules";
import { profileHref } from "@/lib/username";
import { cn } from "@/lib/utils";
import { MeetupCover } from "@/features/sessions/components/meetup-cover";
import type { IrlFeedLine, IrlQueueEntry } from "@/types/domain";
import { IrlLineJoinButton } from "@/features/irl/components/irl-line-join-button";
import { buttonClasses } from "@/components/ui/button";

type Props =
  | { entry: IrlQueueEntry; line?: never }
  | { line: IrlFeedLine; entry?: never };

export function IrlLineFeedCard(props: Props) {
  const isOwn = "entry" in props;
  const data = isOwn ? props.entry! : props.line!;
  const meta = activityMeta(data.activityCategory);
  const sharedInterests = isOwn ? [] : props.line!.sharedInterests;

  return (
    <article
      className={cn(
        "group flex min-h-[13.25rem] w-[17.5rem] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-[0_8px_24px_-18px_rgba(15,23,42,0.45)] transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgba(15,23,42,0.5)] sm:w-[19rem]",
        isOwn ? "ring-1 ring-brand-100" : null,
      )}
    >
      <div className="flex min-w-0 flex-1 gap-3.5 p-4">
        <span className="relative size-[4.25rem] shrink-0 overflow-hidden rounded-xl bg-amber-50 text-slate-900 ring-1 ring-amber-100">
          <MeetupCover coverKey={null} category={data.activityCategory} sizes="4.25rem" className="absolute inset-0" />
        </span>
        <div className="min-w-0 pt-0.5">
          <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wide text-brand-800">
            <Radio aria-hidden="true" className="size-3.5" />
            {isOwn ? "Your live line" : "Live near you"}
          </p>
          <h3 className="mt-1 truncate text-base font-semibold leading-tight text-slate-900" dir="auto">
            {isOwn ? meta.label : `${props.line!.displayName} · ${meta.label}`}
          </h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-slate-700">
            <CalendarDays aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
            {daysSummary(data.days)}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400">
            <Clock3 aria-hidden="true" className="size-3.5 shrink-0" />
            {timesSummary(data.times)}
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
            <MapPin aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="truncate" dir="auto">{areaLabels(data.city, data.areas).join(", ")} · {cityLabel(data.city)}</span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t border-slate-100 px-4 py-3">
        {isOwn ? (
          <>
            <span className="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-slate-500">
              <span aria-hidden="true" className="size-2 rounded-full bg-brand-500" />
              Active now
            </span>
            {/*
              This was a third green (`lime-300`) sitting beside the Join
              button's brand green on the same footer. It is the shared primary
              in pill shape now, so the two actions read as one system.
            */}
            <Link
              href="/irl/meetups/line"
              className={buttonClasses("primary", "sm", "shrink-0 px-4 text-xs", "pill")}
            >
              Open line
            </Link>
          </>
        ) : (
          <>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[0.6875rem] font-semibold text-violet-800"><Sparkles aria-hidden="true" className="size-3.5" />{sharedInterests.length} shared {sharedInterests.length === 1 ? "interest" : "interests"}</p>
              <Link href={profileHref(props.line!.username)} className="text-[0.6875rem] text-slate-500 hover:underline">View profile</Link>
            </div>
            {sharedInterests.length > 0 ? (
              <IrlLineJoinButton memberId={props.line!.memberId} displayName={props.line!.displayName} status={props.line!.friendshipStatus} />
            ) : (
              <span className="shrink-0 text-[0.6875rem] font-medium text-slate-400">No shared interests</span>
            )}
          </>
        )}
      </div>
    </article>
  );
}
