import Link from "next/link";
import { Building2 } from "lucide-react";
import type { TribeSummary } from "@/types/domain";

interface TribesTabProps {
  ownTribes: { items: TribeSummary[]; total: number; failed: boolean };
}

export function TribesTab({ ownTribes }: TribesTabProps) {
  if (ownTribes.failed || !ownTribes.items?.length) {
    return (
      <div className="py-12 text-center">
        <Building2 className="mx-auto h-12 w-12 text-slate-300" />
        <h3 className="mt-3 text-lg font-medium text-slate-900">No tribes yet</h3>
        <p className="mt-1 text-slate-500">
          {ownTribes.failed
            ? "Could not load tribes."
            : "This member hasn't joined any tribes."}
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {ownTribes.items.map((tribe) => (
        <Link
          key={tribe.id}
          href={`/tribes/${tribe.slug}`}
          className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-brand-300 hover:shadow-md"
        >
          <div className="flex items-center gap-3">
            <div className="grid size-12 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <Building2 aria-hidden="true" className="size-6" />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-slate-900 truncate">{tribe.name}</h3>
              <p className="text-sm text-slate-500">@{tribe.slug}</p>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}