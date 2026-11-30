import { Users } from "lucide-react";
import { getPlatformMemberCount } from "@/features/marketing/queries";
import { memberCountLine } from "@/features/marketing/rules";
import { cn } from "@/lib/utils";

/**
 * The hero's live member line.
 *
 * It shows one real number — completed profiles on Tribly, read through
 * `platform_member_count()` — as a single sentence: "3,862 people on Tribly".
 * It is a server component with its own read, so the page wraps it in
 * `<Suspense>`: the static copy ships immediately and only this line streams.
 *
 * Failure is silent. A failed read, an unapplied migration or a count below one
 * renders nothing at all rather than "0 people on Tribly".
 */

export type MemberCountVariant = "dark" | "light";

export async function MemberCountBar({
  variant = "dark",
}: {
  variant?: MemberCountVariant;
}) {
  const line = memberCountLine(await getPlatformMemberCount());
  if (!line) return null;

  const dark = variant === "dark";

  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm leading-5",
        dark
          ? "border-white/15 bg-white/[0.07] text-brand-100 backdrop-blur-sm"
          : "border-slate-200 bg-white/90 text-slate-600 shadow-sm backdrop-blur",
      )}
    >
      <Users
        aria-hidden="true"
        className={cn(
          "size-4 shrink-0",
          dark ? "text-brand-300" : "text-brand-700",
        )}
      />
      <span>
        <span
          className={cn(
            "font-semibold tabular-nums",
            dark ? "text-white" : "text-slate-950",
          )}
        >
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
export function MemberCountBarFallback({
  variant = "dark",
}: {
  variant?: MemberCountVariant;
}) {
  const dark = variant === "dark";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-[2.125rem] w-[11rem] items-center rounded-full border",
        dark
          ? "border-white/15 bg-white/[0.05]"
          : "border-slate-200 bg-white/70",
      )}
    />
  );
}
