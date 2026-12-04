"use client";

import { useState } from "react";
import { MapPin, Minus, Plus } from "lucide-react";
import type { IrlCity } from "@/features/irl/rules";
import { cn } from "@/lib/utils";

/**
 * The map on the "Where?" step.
 *
 * A hand-drawn, schematic area map rather than a live tile map: it needs no API
 * key, no third-party request and no network at render time, and it shows
 * exactly what the product matches on — neighbourhoods, never streets or
 * addresses. The caption says so, so nobody mistakes it for driving directions.
 *
 * The pins are real buttons and the SVG is decorative, so the same choice is
 * available with a keyboard and a screen reader from the chips below the map.
 * The zoom control is real too: it scales the drawing and its pins together, so
 * a crowded area can be read without leaving the screen.
 */

export const AREA_POINTS: Record<string, Record<string, { x: number; y: number }>> = {
  alexandria: {
    downtown: { x: 40, y: 58 },
    "stanley-gleem": { x: 51, y: 37 },
    roushdy: { x: 60, y: 50 },
    smouha: { x: 71, y: 44 },
    montaza: { x: 63, y: 17 },
  },
  cairo: {
    "downtown-cairo": { x: 49, y: 52 },
    zamalek: { x: 43, y: 40 },
    maadi: { x: 53, y: 74 },
    heliopolis: { x: 70, y: 33 },
    "nasr-city": { x: 68, y: 50 },
    "new-cairo": { x: 83, y: 55 },
  },
};

/**
 * Where an area's pin sits on the sketch. Alexandria and Cairo have hand-placed
 * points; every other governorate falls back to a stable hash position inside
 * the land band so new cities need no coordinate table to get a usable map.
 */
export function areaPoint(
  cityValue: string,
  areaValue: string,
): { x: number; y: number } {
  const placed = AREA_POINTS[cityValue]?.[areaValue];
  if (placed) return placed;
  let hash = 0;
  const key = `${cityValue}:${areaValue}`;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return {
    x: 12 + (hash % 77),
    y: 18 + ((hash >>> 8) % 58),
  };
}

export function CityMapArt({ cityValue }: { cityValue: string }) {
  if (cityValue === "alexandria") return <AlexandriaArt />;
  if (cityValue === "cairo") return <CairoArt />;
  return <GenericCityArt cityValue={cityValue} />;
}

const ZOOM_STEP = 0.25;
const MAX_ZOOM = 1.5;

export function CityMap({
  city,
  selected,
  onToggle,
}: {
  city: IrlCity;
  selected: readonly string[];
  onToggle: (area: string) => void;
}) {
  const [zoom, setZoom] = useState(1);

  return (
    <div className="relative size-full overflow-hidden bg-[#eef2e4]">
      <div
        className="absolute inset-0 transition-transform duration-200 ease-out"
        style={{ transform: `scale(${zoom})`, transformOrigin: "50% 50%" }}
      >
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

          <g opacity="0.85">
            {city.areas.map((area) => {
              const point = areaPoint(city.value, area.value);
              return (
                <circle
                  key={area.value}
                  cx={(point.x / 100) * 800}
                  cy={(point.y / 100) * 420}
                  r="3.5"
                  fill="#0f172a"
                  opacity="0.35"
                />
              );
            })}
          </g>
        </svg>

        <div className="absolute inset-0">
          {city.areas.map((area) => {
            const point = areaPoint(city.value, area.value);
            const active = selected.includes(area.value);
            return (
              <button
                key={area.value}
                type="button"
                aria-pressed={active}
                onClick={() => onToggle(area.value)}
                style={{ left: `${point.x}%`, top: `${point.y}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 focus-visible:outline-offset-4"
              >
                <span
                  className={cn(
                    "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-sm transition sm:text-xs",
                    active
                      ? "border-brand-700 bg-brand-600 text-white shadow-brand-900/20"
                      : "border-white/70 bg-white/95 text-slate-700 hover:border-brand-300 hover:text-brand-900",
                  )}
                >
                  <MapPin aria-hidden="true" className="size-3" />
                  {area.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="absolute right-3 top-3 flex flex-col overflow-hidden rounded-xl bg-white shadow-md ring-1 ring-slate-900/10">
        <button
          type="button"
          aria-label="Zoom in"
          onClick={() => setZoom((value) => Math.min(MAX_ZOOM, value + ZOOM_STEP))}
          disabled={zoom >= MAX_ZOOM}
          className="inline-flex size-9 items-center justify-center text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <Plus aria-hidden="true" className="size-4" />
        </button>
        <span aria-hidden="true" className="h-px bg-slate-200" />
        <button
          type="button"
          aria-label="Zoom out"
          onClick={() => setZoom((value) => Math.max(1, value - ZOOM_STEP))}
          disabled={zoom <= 1}
          className="inline-flex size-9 items-center justify-center text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
        >
          <Minus aria-hidden="true" className="size-4" />
        </button>
      </div>

      <p className="pointer-events-none absolute bottom-2 right-3 rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-medium text-slate-600">
        Area sketch · not to scale
      </p>
    </div>
  );
}

export function AlexandriaArt() {
  return (
    <>
      <rect width="800" height="420" fill="#eef2e4" />
      <path
        d="M0 0 H800 V70 C 700 78 620 90 548 116 C 470 144 392 166 316 212 C 236 260 146 286 0 300 Z"
        fill="url(#irl-sea-alexandria)"
      />
      <path
        d="M0 300 C 146 286 236 260 316 212 C 392 166 470 144 548 116 C 620 90 700 78 800 70"
        fill="none"
        stroke="#ffffff"
        strokeWidth="5"
        opacity="0.75"
      />

      {/* Lake Mariout, south-west of the city */}
      <ellipse cx="130" cy="384" rx="128" ry="42" fill="#cfe9ee" />
      <ellipse cx="130" cy="384" rx="128" ry="42" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.8" />

      {/* Roads: the coast road, the corniche and two inland links */}
      <path d="M0 322 C 170 310 280 264 380 208 C 490 146 640 108 800 100" fill="none" stroke="#e6c98d" strokeWidth="6" />
      <path d="M-20 356 C 160 344 300 300 420 250 C 540 200 660 170 820 160" fill="none" stroke="#ffffff" strokeWidth="7" />
      <path d="M300 420 C 330 350 380 310 448 278 C 520 244 600 220 700 210" fill="none" stroke="#ffffff" strokeWidth="5" />
      <path d="M610 420 C 600 340 590 280 610 220 C 626 168 660 130 700 100" fill="none" stroke="#e6c98d" strokeWidth="4" />

      {/* Green patches so the land is not a flat fill */}
      <ellipse cx="560" cy="330" rx="90" ry="54" fill="#dceccf" opacity="0.9" />
      <ellipse cx="720" cy="300" rx="70" ry="60" fill="#dceccf" opacity="0.75" />
    </>
  );
}

export function CairoArt() {
  return (
    <>
      <rect width="800" height="420" fill="#f1efe3" />
      <path
        d="M356 0 C 382 70 342 140 366 210 C 390 278 348 348 378 420 L 438 420 C 408 348 450 278 426 210 C 402 140 442 70 416 0 Z"
        fill="url(#irl-nile-cairo)"
      />
      <ellipse cx="398" cy="192" rx="24" ry="58" fill="#e9f4e4" />
      <path
        d="M356 0 C 382 70 342 140 366 210 C 390 278 348 348 378 420"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        opacity="0.7"
      />

      {/* Bridges and the two big east-west roads */}
      <path d="M150 120 C 280 132 520 132 760 118" fill="none" stroke="#ffffff" strokeWidth="7" />
      <path d="M120 268 C 280 258 540 262 790 276" fill="none" stroke="#e6c98d" strokeWidth="6" />
      <path d="M180 360 C 330 340 520 340 720 356" fill="none" stroke="#ffffff" strokeWidth="5" />
      <path d="M560 0 C 548 110 560 220 540 330 C 532 370 540 396 558 420" fill="none" stroke="#ffffff" strokeWidth="6" />
      <path d="M300 0 C 306 90 320 170 314 260 C 308 340 322 390 338 420" fill="none" stroke="#e6c98d" strokeWidth="4" />

      <ellipse cx="650" cy="372" rx="96" ry="40" fill="#dceccf" opacity="0.8" />
      <ellipse cx="222" cy="200" rx="64" ry="42" fill="#e4edd7" opacity="0.7" />
    </>
  );
}

/**
 * The schematic backdrop for every governorate without bespoke artwork: a
 * landmass, a watercourse, a road network and green pockets. It is honest
 * about being a sketch — the pins are the product, the geography is a hint.
 */
export function GenericCityArt({ cityValue }: { cityValue: string }) {
  return (
    <>
      <rect width="800" height="420" fill="#f2f1e6" />
      <path
        d="M300 0 C 340 80 300 160 330 240 C 356 310 330 370 350 420 L 420 420 C 400 370 426 310 400 240 C 370 160 410 80 370 0 Z"
        fill={`url(#irl-nile-${cityValue})`}
      />
      <path
        d="M300 0 C 340 80 300 160 330 240 C 356 310 330 370 350 420"
        fill="none"
        stroke="#ffffff"
        strokeWidth="4"
        opacity="0.7"
      />

      <path d="M40 130 C 220 110 420 118 780 96" fill="none" stroke="#ffffff" strokeWidth="7" />
      <path d="M30 300 C 240 286 460 292 790 272" fill="none" stroke="#e6c98d" strokeWidth="6" />
      <path d="M140 420 C 220 340 260 260 300 190 C 330 130 350 70 370 0" fill="none" stroke="#ffffff" strokeWidth="5" />
      <path d="M520 420 C 500 330 510 250 500 170 C 492 100 500 50 512 0" fill="none" stroke="#e6c98d" strokeWidth="4" />

      <ellipse cx="620" cy="340" rx="110" ry="48" fill="#dceccf" opacity="0.85" />
      <ellipse cx="180" cy="230" rx="80" ry="52" fill="#e4edd7" opacity="0.75" />
      <ellipse cx="660" cy="140" rx="70" ry="40" fill="#e4edd7" opacity="0.6" />
    </>
  );
}
