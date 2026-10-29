import { getPlatformMemberCount } from "@/features/marketing/queries";
import { foundingProgress, landingCopy } from "@/features/marketing/rules";
import { LANDING_CONFIG } from "@/lib/landing.config";

/**
 * The hero's honest progress block.
 *
 * It shows one real number — completed profiles on Tribly, read through
 * `platform_member_count()` — against the launch threshold from
 * `landing.config.ts`. It is a server component with its own read, so the hero
 * is wrapped in `<Suspense>`: the static copy ships immediately and only this
 * block streams.
 *
 * Failure is silent. A failed read or an unapplied migration renders nothing at
 * all rather than "0 founding members". A genuine zero does render, because the
 * database really did say zero and an empty bar is useful information at this
 * stage.
 *
 * The small print under the bar states the definition, so the number explains
 * itself instead of being a bare figure.
 */
export async function FoundingMembers() {
  const read = await getPlatformMemberCount();
  const progress = foundingProgress(read, LANDING_CONFIG.launchThreshold);
  const { progressLine } = landingCopy();

  if (!progress) return null;

  return (
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.05] p-5 text-left backdrop-blur-sm sm:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-200">
          Founding members
        </p>
        <p className="text-2xl font-semibold leading-none tabular-nums text-white">
          {progress.number}
        </p>
      </div>

      <div
        role="progressbar"
        aria-label={`Founding members: ${progress.number} of ${progress.target}`}
        aria-valuemin={0}
        aria-valuemax={progress.target}
        aria-valuenow={progress.count}
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/15"
      >
        <span
          aria-hidden="true"
          className="block h-full rounded-full bg-brand-400"
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      <p className="mt-3 text-sm leading-6 text-slate-300">{progressLine}</p>
      <p className="mt-1 text-xs leading-5 text-slate-400">
        Based on completed profiles.
      </p>
    </div>
  );
}

/**
 * The slot the block will occupy while it streams.
 *
 * Same footprint, so the hero does not jump when the number arrives. Hidden
 * from assistive tech: the real block is announced once, when it exists.
 */
export function FoundingMembersFallback() {
  return (
    <div
      aria-hidden="true"
      className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.05] p-5 sm:p-6"
    >
      <div className="flex items-baseline justify-between gap-4">
        <span className="h-3 w-32 rounded bg-white/10" />
        <span className="h-6 w-10 rounded bg-white/10" />
      </div>
      <div className="mt-3 h-1.5 rounded-full bg-white/10" />
      <div className="mt-3 h-4 w-64 max-w-full rounded bg-white/10" />
    </div>
  );
}
