"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
  type InterestGroup,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

type Group = {
  value: InterestGroup;
  label: string;
  emoji: string;
  interests: { value: string; label: string; emoji: string }[];
};

/**
 * The catalogue's groups, with the focus group and interest moved to the front.
 *
 * The list is the real `INTEREST_OPTIONS` catalogue, grouped by the same
 * `group` field onboarding uses — nothing here is a curated marketing subset.
 * When `landing.config.ts` names a focus interest, its group becomes the first
 * one and the interest itself becomes that group's first chip, so the reason
 * this page exists is the first thing the eye lands on.
 */
function buildGroups(focusInterest: string | null): Group[] {
  const groups: Group[] = INTEREST_GROUPS.map((group) => ({
    value: group.value,
    label: group.label,
    emoji: group.emoji,
    interests: INTEREST_OPTIONS.filter((option) => option.group === group.value).map(
      (option) => ({
        value: option.value,
        label: option.label,
        emoji: option.emoji,
      }),
    ),
  }));

  if (!focusInterest) return groups;

  const focusGroup = groups.find((group) =>
    group.interests.some((interest) => interest.value === focusInterest),
  );
  if (!focusGroup) return groups;

  const focus = focusGroup.interests.find(
    (interest) => interest.value === focusInterest,
  );
  if (!focus) return groups;

  const reordered: Group = {
    ...focusGroup,
    interests: [
      focus,
      ...focusGroup.interests.filter((interest) => interest.value !== focusInterest),
    ],
  };

  return [reordered, ...groups.filter((group) => group !== focusGroup)];
}

/**
 * How many groups are visible before "Show more".
 *
 * Three groups fill roughly two rows of chips on a laptop and one screen on a
 * phone, which is enough to show the shape of the catalogue without turning the
 * landing page into a directory.
 */
const INITIAL_GROUPS = 3;

export function InterestGrid({
  focusInterest = null,
}: {
  focusInterest?: string | null;
}) {
  const [expanded, setExpanded] = useState(false);
  const groups = buildGroups(focusInterest);
  const visible = expanded ? groups : groups.slice(0, INITIAL_GROUPS);
  const hiddenCount = groups.length - visible.length;

  return (
    <div>
      <div id="interest-groups" className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((group) => (
          <section key={group.value} aria-labelledby={`interest-group-${group.value}`}>
            <div className="flex items-baseline justify-between gap-3 border-b border-slate-200 pb-2">
              <h3
                id={`interest-group-${group.value}`}
                className="text-sm font-semibold text-slate-900"
              >
                <span aria-hidden="true" className="mr-1.5">
                  {group.emoji}
                </span>
                {group.label}
              </h3>
              <span className="text-xs tabular-nums text-slate-500">
                {group.interests.length}
              </span>
            </div>

            <ul className="mt-3 flex flex-wrap gap-2">
              {group.interests.map((interest) => {
                const isFocus = interest.value === focusInterest;
                return (
                  <li key={interest.value}>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                        isFocus
                          ? "border-brand-400 bg-brand-50 font-semibold text-brand-900"
                          : "border-slate-200 bg-white text-slate-700",
                      )}
                    >
                      <span aria-hidden="true">{interest.emoji}</span>
                      {interest.label}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      {hiddenCount > 0 || expanded ? (
        <div className="mt-10 flex flex-col items-center gap-3">
          <Button
            variant="outline"
            size="md"
            aria-expanded={expanded}
            aria-controls="interest-groups"
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded
              ? "Show fewer interests"
              : `Show all ${INTEREST_OPTIONS.length} interests`}
          </Button>
          <p className="sr-only" aria-live="polite">
            {expanded
              ? `Showing all ${groups.length} groups.`
              : `Showing ${visible.length} of ${groups.length} groups.`}
          </p>
        </div>
      ) : null}
    </div>
  );
}
