"use client";

import Link from "next/link";
import { areaPoint, CityMapArt } from "@/features/irl/components/city-map";
import { areaLabel, blobTone } from "@/features/irl/rules";
import type { IrlCity } from "@/features/irl/rules";
import { Avatar } from "@/components/ui/avatar";
import { profileHref } from "@/lib/username";
import { cn } from "@/lib/utils";
import type { IrlMatch } from "@/types/domain";

/**
 * The line, drawn on the city.
 *
 * The same schematic art the "Where?" step uses, read-only this time: the
 * member's own areas glow softly, every matched member is a real avatar pin on
 * the area they share with the viewer, and the pins arrive one after another so
 * the map reads as people joining rather than a static diagram.
 *
 * Positions come from `areaPoint` — hand-placed for Alexandria and Cairo, a
 * stable hash inside the land band for every other governorate — so a pin
 * always sits on a real area name, never a random dot.
 * When several people share one area their pins fan out around the point; the
 * caption stays honest: this is a sketch, not a street map.
 */

export const PIN_TONE_RINGS: Record<string, string> = {
  lime: "ring-[#b4ec4d]",
  orange: "ring-[#fb9a4b]",
  violet: "ring-[#bd8bf5]",
  sky: "ring-[#45b8ef]",
};

/** Fan offsets (in percent of the map box) for pins sharing one area point. */
const PIN_SLOTS = [
  { x: 0, y: -4.5 },
  { x: -6, y: 1 },
  { x: 6, y: 1 },
  { x: -3.5, y: 5 },
  { x: 3.5, y: 5 },
  { x: -9, y: -3 },
  { x: 9, y: -3 },
  { x: 0, y: 8 },
];

export function LineMap({
  city,
  myAreas,
  matches,
}: {
  city: IrlCity;
  /** The viewer's chosen area values. */
  myAreas: readonly string[];
  matches: readonly IrlMatch[];
}) {
  // One pin per (member, shared area); slots fan members who share a point.
  const pins: {
    key: string;
    match: IrlMatch;
    area: string;
    x: number;
    y: number;
    slot: number;
  }[] = [];
  const slotUse = new Map<string, number>();
  for (const match of matches) {
    for (const area of match.sharedAreas) {
      const point = areaPoint(city.value, area);
      const slotKey = `${area}`;
      const slot = slotUse.get(slotKey) ?? 0;
      slotUse.set(slotKey, slot + 1);
      const offset = PIN_SLOTS[slot % PIN_SLOTS.length]!;
      pins.push({
        key: `${match.memberId}:${area}`,
        match,
        area,
        x: point.x + offset.x,
        y: point.y + offset.y,
        slot,
      });
    }
  }

  const myPoints = myAreas.map((area) => ({
    area,
    point: areaPoint(city.value, area),
  }));
  const youPoint = myPoints[0]?.point ?? null;

  return (
    <div className="relative h-[380px] w-full overflow-hidden rounded-[1.7rem] bg-[#eef2e4] ring-1 ring-slate-900/5 sm:h-[420px]">
      <svg
        aria-hidden="true"
        viewBox="0 0 800 420"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
      >
        <defs>
          <linearGradient id={`irl-sea-${city.value}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#a9d9eb" />
            <stop offset="100%" stopColor="#c9e8f2" />
          </linearGradient>
          <linearGradient id={`irl-nile-${city.value}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#9fd3e8" />
            <stop offset="100%" stopColor="#bfe4f1" />
          </linearGradient>
        </defs>
        <CityMapArt cityValue={city.value} />
      </svg>

      {/* The viewer's own areas: a soft brand halo on each chosen point. */}
      {myPoints.map(({ area, point }) => (
        <span
          key={`me-${area}`}
          aria-hidden="true"
          style={{ left: `${point.x}%`, top: `${point.y}%` }}
          className="absolute size-9 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-500/15 ring-2 ring-brand-500/50"
        />
      ))}

      {/* The "You" marker on the first chosen area. */}
      {youPoint ? (
        <span
          style={{ left: `${youPoint.x}%`, top: `${youPoint.y}%` }}
          className="absolute -translate-x-1/2 -translate-y-full pb-1"
        >
          <span className="relative flex items-center gap-1 rounded-full bg-lime-300 px-2.5 py-1 text-[10px] font-bold text-lime-950 shadow-md ring-1 ring-lime-950/10">
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime-700 opacity-60" />
              <span className="relative inline-flex size-1.5 rounded-full bg-lime-800" />
            </span>
            You
          </span>
        </span>
      ) : null}

      {/* Matched members: one avatar pin per shared area. */}
      {pins.map((pin, index) => (
        <Link
          key={pin.key}
          href={profileHref(pin.match.username)}
          title={`${pin.match.displayName} · ${areaLabel(city.value, pin.area)}`}
          aria-label={`${pin.match.displayName}, ${areaLabel(city.value, pin.area)}`}
          style={{ left: `${pin.x}%`, top: `${pin.y}%`, animationDelay: `${index * 70}ms` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 animate-circle-in rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          <span
            className={cn(
              "block rounded-full ring-2 ring-offset-1 ring-offset-[#eef2e4] transition hover:scale-110",
              PIN_TONE_RINGS[blobTone(pin.match.memberId)] ?? "ring-slate-300",
            )}
          >
            <Avatar
              name={pin.match.displayName}
              src={pin.match.avatarUrl}
              size="sm"
              className="rounded-full"
            />
          </span>
        </Link>
      ))}

      <p className="pointer-events-none absolute bottom-2 right-3 rounded-full bg-white/75 px-2 py-0.5 text-[10px] font-medium text-slate-600">
        Area sketch · not to scale
      </p>

      {pins.length === 0 ? (
        <p className="pointer-events-none absolute bottom-3 left-3 rounded-full bg-white/75 px-2.5 py-1 text-[10px] font-semibold text-slate-600">
          Your areas are marked — people appear as they match
        </p>
      ) : null}
    </div>
  );
}
