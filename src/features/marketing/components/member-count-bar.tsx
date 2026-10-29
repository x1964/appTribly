import { Users } from "lucide-react";
import { getPlatformMemberCount } from "@/features/marketing/queries";
import { memberCountLine } from "@/features/marketing/rules";

/**
 * The hero's live member line.
 *
 * It shows one real number — completed profiles on Tribly, read through
 * `platform_member_count()` — as a single sentence in the hero's eyebrow slot:
 * "3,862 people on Tribly". It is a server component with its own read, so the
 * page wraps it in `<Suspense>`: the static copy ships immediately and only this
 * line streams.
 *
 * Failure is silent. A failed read, an unapplied migration or a count below one
 * renders nothing at all rather than "0 people on Tribly".
 */
export async function MemberCountBar() {
  const line = memberCountLine(await getPlatformMemberCount());
  if (!line) return null;

  return (
    <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-4 py-1.5 text-sm leading-5 text-brand-100 backdrop-blur-sm">
      <Users aria-hidden="true" className="size-4 shrink-0 text-brand-300" />
      <span>
        <span className="font-semibold tabular-nums text-white">
          {line.number}
        </span>{" "}
        {line.noun} on Tribly
      </span>
    </p>
  );
}

/**
 * The slot the line will occupy while it streams.
 *
 * Same footprint as the real pill, so the hero does not jump when the number
 * arrives. Hidden from assistive tech: the real line is announced once, when it
 * exists.
 */
export function MemberCountBarFallback() {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-[2.125rem] w-[11rem] items-center rounded-full border border-white/15 bg-white/[0.05]"
    />
  );
}
