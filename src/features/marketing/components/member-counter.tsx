import { Users } from "lucide-react";
import { getPlatformMemberCount } from "@/features/marketing/queries";
import { memberCountCopy } from "@/features/marketing/rules";

/**
 * "3,862 people have set up their Tribly profile" — the real platform size.
 *
 * It is a server component with its own read, so the marketing page wraps it in
 * `<Suspense>`: the static hero ships immediately and the number streams in.
 * The wording is the definition: `platform_member_count()` counts completed
 * profiles, so the sentence says exactly that instead of "registered accounts".
 *
 * Failure is silent by design. A failed read, an unapplied 0050 or a genuine
 * zero all render nothing — never "0 people", which would be a false claim about
 * the platform, and never a cached old figure labelled as live.
 */
export async function MemberCounter() {
  const read = await getPlatformMemberCount();
  const copy = memberCountCopy(read.count);

  if (!copy) return null;

  return (
    <p className="flex items-center gap-2.5 text-sm text-slate-600">
      <span
        aria-hidden="true"
        className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-50 ring-1 ring-brand-200"
      >
        <Users aria-hidden="true" className="size-3.5 text-brand-700" />
      </span>
      <span>
        <span className="font-semibold tabular-nums text-slate-900">{copy.number}</span>{" "}
        {copy.sentence}
      </span>
    </p>
  );
}

/**
 * The slot the count will occupy while it streams in.
 *
 * Same height as the real line, so the hero does not jump when the number
 * arrives. Decorative and hidden from assistive tech; the text appears once.
 */
export function MemberCounterFallback() {
  return (
    <div aria-hidden="true" className="flex items-center gap-2.5">
      <span className="size-7 shrink-0 rounded-full bg-slate-100" />
      <span className="h-4 w-56 max-w-full rounded bg-slate-100" />
    </div>
  );
}
