import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { LeafCard, LeafCardKind } from "@/features/leaf/types";

const KIND_META: Record<LeafCardKind, { icon: LucideIcon; label: string; tint: string }> = {
  person: {
    icon: UserRound,
    label: "Member",
    tint: "bg-brand-50 text-brand-800 ring-brand-200",
  },
  community: {
    icon: Users,
    label: "Community",
    tint: "bg-sky-50 text-sky-800 ring-sky-200",
  },
  event: {
    icon: CalendarDays,
    label: "Event",
    tint: "bg-amber-50 text-amber-800 ring-amber-200",
  },
  action: {
    icon: Sparkles,
    label: "Open",
    tint: "bg-slate-100 text-slate-700 ring-slate-200",
  },
};

/**
 * One real result beside a Leaf reply.
 *
 * Every card links to the member, community or event it names, using the same
 * route the rest of the product uses. The component never builds a link from a
 * stored string without a check: `parseLeafCards` already dropped anything that
 * was not a same-origin path.
 */
export function LeafCardList({ cards }: { cards: readonly LeafCard[] }) {
  if (cards.length === 0) return null;

  return (
    <ul className="mt-3 grid gap-2 sm:grid-cols-2">
      {cards.map((card) => {
        const meta = KIND_META[card.kind];
        const Icon = meta.icon;
        return (
          <li key={`${card.kind}:${card.href}:${card.title}`}>
            <Link
              href={card.href}
              className="group flex h-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 transition-colors hover:border-brand-300 hover:bg-brand-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30"
            >
              <span
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg ring-1",
                  meta.tint,
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-slate-900">
                  {card.title}
                </span>
                {card.subtitle ? (
                  <span className="mt-0.5 block text-xs text-slate-600">{card.subtitle}</span>
                ) : null}
                {card.meta ? (
                  <span className="mt-1 block text-[11px] font-medium text-slate-500">
                    {card.meta}
                  </span>
                ) : null}
              </span>

              <ArrowUpRight
                aria-hidden="true"
                className="mt-1 size-4 shrink-0 text-slate-400 transition-colors group-hover:text-brand-700"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function LeafCardKindLabel({ kind }: { kind: LeafCardKind }) {
  return <>{KIND_META[kind].label}</>;
}
