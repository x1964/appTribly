"use client";

import { cn } from "@/lib/utils";
import type { AssessmentOption } from "@/features/assessment/questions";

/**
 * One question's option chips.
 *
 * A button list rather than native radios/checkboxes because each option may
 * carry a hint, and because the selection is held by the wizard until Continue
 * saves it. `aria-pressed` describes the state honestly for both modes; the
 * surrounding question supplies the group label.
 */
export function AnswerChips({
  options,
  selected,
  onToggle,
  single,
  max,
  labelledBy,
}: {
  options: readonly AssessmentOption[];
  selected: readonly string[];
  onToggle: (value: string) => void;
  /** Single-choice: one value replaces the previous one. */
  single: boolean;
  /** Multi-choice limit; ignored for single-choice. */
  max?: number;
  labelledBy: string;
}) {
  const atMaximum = !single && typeof max === "number" && selected.length >= max;

  return (
    <div
      role="group"
      aria-labelledby={labelledBy}
      className="grid gap-2 sm:grid-cols-2"
    >
      {options.map((option) => {
        const active = selected.includes(option.value);
        const blocked = atMaximum && !active;

        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            aria-disabled={blocked || undefined}
            onClick={() => {
              if (blocked) return;
              onToggle(option.value);
            }}
            className={cn(
              "flex min-h-11 items-start gap-2 rounded-lg border px-3 py-2.5 text-start text-sm transition-colors",
              active
                ? "border-brand-500 bg-brand-50 text-brand-950 ring-1 ring-brand-500"
                : "border-slate-300 bg-white text-slate-700 hover:border-slate-400 hover:bg-slate-50",
              blocked && "cursor-not-allowed opacity-50",
            )}
          >
            {option.emoji ? (
              <span aria-hidden="true" className="text-base leading-5">
                {option.emoji}
              </span>
            ) : null}
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium">{option.label}</span>
              {option.hint ? (
                <span className="text-xs leading-snug text-slate-500">{option.hint}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
