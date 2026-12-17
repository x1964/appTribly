"use client";

import { useActionState, useState, useTransition } from "react";
import { useI18n } from "@/components/shared/i18n";
import { Button } from "@/components/ui/button";
import {
  IRL_CITIES,
  IRL_DAYS,
  IRL_TIMES,
  SESSION_CATEGORIES,
  type IrlDay,
  type IrlTime,
} from "@/lib/constants";
import { cn } from "@/lib/utils";
import { cancelMeetupRequestAction, requestMeetupAction } from "@/features/irl/actions";
import { IDLE_MEETUP_REQUEST } from "@/features/irl/meetup-request";
import type { MyMeetupRequest } from "@/features/irl/queries";

/**
 * The categories `meetup_requests.activity_category` accepts (the 0023 list —
 * the wider session grid adds gated plans that are not requestable).
 */
const REQUESTABLE_ACTIVITIES = new Set([
  "coworking",
  "coffee",
  "study",
  "outdoors",
  "games",
  "creative",
  "community",
  "food",
  "wellness",
]);

const FIELD_CLASS =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100";

function cityLabel(value: string): string {
  return IRL_CITIES.find((city) => city.value === value)?.label ?? value;
}

function activityLabel(value: string): string {
  return SESSION_CATEGORIES.find((category) => category.value === value)?.label ?? value;
}

/**
 * "Request a meetup" — the cold-start CTA on empty meetup surfaces.
 *
 * One card, one ask: city + activity + optional availability, submitted to
 * `create_meetup_request()`. When the member already has open requests the
 * card lists them with a withdraw action instead of the form — the database
 * keeps one open row per member per place anyway, and a second identical ask
 * would only refresh the first.
 */
export function MeetupRequestCard({
  requests = [],
  defaultCity,
  defaultActivity,
  className,
}: {
  /** The member's open requests, when any exist. */
  requests?: MyMeetupRequest[];
  defaultCity?: string | null;
  defaultActivity?: string | null;
  className?: string;
}) {
  const { t, messages } = useI18n();
  const copy = messages.meetupRequest;
  const [state, formAction, pending] = useActionState(requestMeetupAction, IDLE_MEETUP_REQUEST);
  const [withdrawing, startWithdraw] = useTransition();
  const [days, setDays] = useState<IrlDay[]>([]);
  const [times, setTimes] = useState<IrlTime[]>([]);

  function toggle<T extends string>(list: T[], value: T, set: (next: T[]) => void) {
    set(list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value]);
  }

  if (requests.length > 0) {
    return (
      <div className={cn("rounded-2xl border border-brand-200 bg-brand-50 p-5", className)}>
        <p className="text-sm font-semibold text-brand-900">{copy.title}</p>
        <p className="mt-1 text-sm text-brand-800">{copy.requestActiveBody}</p>
        <ul className="mt-3 flex flex-col gap-2">
          {requests.map((request) => (
            <li
              key={request.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 ring-1 ring-brand-100"
            >
              <span className="text-sm font-medium text-slate-800">
                {activityLabel(request.activityCategory)} · {cityLabel(request.city)}
              </span>
              <form
                action={() => {
                  startWithdraw(async () => {
                    await cancelMeetupRequestAction(
                      request.city,
                      request.activityCategory,
                    );
                  });
                }}
              >
                <Button
                  type="submit"
                  variant="outline"
                  size="sm"
                  disabled={withdrawing}
                >
                  {withdrawing ? t("common.loading") : copy.cancel}
                </Button>
              </form>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className={cn("rounded-2xl border border-slate-200 bg-white p-5", className)}>
      <p className="text-sm font-semibold text-slate-900">{copy.title}</p>
      <p className="mt-1 text-sm leading-6 text-slate-600">{copy.body}</p>

      <form action={formAction} className="mt-4 flex flex-col gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            {copy.cityLabel}
            <select name="city" required defaultValue={defaultCity ?? ""} className={FIELD_CLASS}>
              <option value="" disabled>
                {t("common.required")}
              </option>
              {IRL_CITIES.map((city) => (
                <option key={city.value} value={city.value}>
                  {city.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            {copy.activityLabel}
            <select
              name="activity"
              required
              defaultValue={defaultActivity ?? ""}
              className={FIELD_CLASS}
            >
              <option value="" disabled>
                {t("common.required")}
              </option>
              {SESSION_CATEGORIES.filter((category) =>
                REQUESTABLE_ACTIVITIES.has(category.value),
              ).map((activity) => (
                <option key={activity.value} value={activity.value}>
                  {activity.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-slate-700">{copy.daysLabel}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {IRL_DAYS.map((day) => {
              const selected = days.includes(day.value);
              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggle(days, day.value, setDays)}
                  className={cn(
                    "min-h-11 rounded-full border px-4 text-sm font-medium transition-colors",
                    selected
                      ? "border-brand-600 bg-brand-50 text-brand-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                  )}
                >
                  {day.value === "weekday" ? t("labels.weekday") : t("labels.weekend")}
                </button>
              );
            })}
          </div>
          {days.map((day) => (
            <input key={day} type="hidden" name="days" value={day} />
          ))}
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-slate-700">{copy.timesLabel}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {IRL_TIMES.map((time) => {
              const selected = times.includes(time.value);
              return (
                <button
                  key={time.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggle(times, time.value, setTimes)}
                  className={cn(
                    "min-h-11 rounded-full border px-4 text-sm font-medium transition-colors",
                    selected
                      ? "border-brand-600 bg-brand-50 text-brand-800"
                      : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
                  )}
                >
                  {t(`labels.${time.value}`)}
                </button>
              );
            })}
          </div>
          {times.map((time) => (
            <input key={time} type="hidden" name="times" value={time} />
          ))}
        </fieldset>

        {state.status === "error" ? (
          <p className="text-sm text-red-600" role="alert">
            {state.message}
          </p>
        ) : null}
        {state.status === "success" ? (
          <div
            className={cn(
              "rounded-xl border p-3 text-sm",
              state.thresholdReached
                ? "border-brand-300 bg-brand-50 text-brand-900"
                : "border-slate-200 bg-slate-50 text-slate-700",
            )}
            role="status"
          >
            <p className="font-semibold">
              {state.thresholdReached ? copy.thresholdTitle : copy.successTitle}
            </p>
            <p className="mt-0.5">
              {state.thresholdReached
                ? copy.thresholdBody
                : copy.successBody(state.interestedCount)}
            </p>
          </div>
        ) : null}

        <div>
          <Button type="submit" disabled={pending}>
            {pending ? copy.submitting : copy.submit}
          </Button>
        </div>
      </form>
    </div>
  );
}
