import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CircleMembersDialog } from "@/features/circles/components/circle-members-dialog";
import { CircleSettingsDialog } from "@/features/circles/components/circle-settings-dialog";
import { CircleShareButton } from "@/features/circles/components/circle-share-button";
import { circlePath, circleStreakLabel } from "@/features/circles/rules";
import { FRIENDS_HREF } from "@/features/friends/rules";
import type { CircleDetail } from "@/features/circles/types";
import { circleIconEmoji } from "@/lib/labels";

/**
 * The identity strip every circle page shares.
 *
 * It is the reference's header: a back chevron in a rounded square, the coloured
 * disc, the name, the owner's line, the real member count with the faces the
 * viewer can read, the streak the chat has actually earned, and the owner's two
 * controls. The streak badge is absent when the streak is zero — a quiet circle
 * has no streak to claim.
 *
 * This is a Server Component: the dialogs it opens are the only client pieces,
 * and they take plain data. Nothing here is allowed to decide permission; the
 * owner-only controls are hidden for convenience and the database refuses them
 * anyway.
 */
export function CircleWorkspaceHeader({ circle }: { circle: CircleDetail }) {
  const streak = circleStreakLabel(circle.streak);
  const chatHref = circlePath(circle.id);

  return (
    <header className="flex flex-col gap-4 pb-4">
      <div className="flex flex-wrap items-start gap-3 sm:flex-nowrap sm:items-center">
        <Link
          href={FRIENDS_HREF}
          aria-label="Back to Connections"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Link>

        <span
          aria-hidden="true"
          className="flex size-14 shrink-0 items-center justify-center rounded-full text-2xl shadow-xs ring-1 ring-black/5 sm:size-16 sm:text-3xl"
          style={{
            backgroundColor: circle.color,
            backgroundImage:
              "linear-gradient(145deg, rgba(255,255,255,0.18), rgba(0,0,0,0.08))",
          }}
        >
          {circleIconEmoji(circle.icon)}
        </span>

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
            {circle.name}
          </h1>
          {circle.description ? (
            <p className="line-clamp-2 text-sm text-slate-500">{circle.description}</p>
          ) : null}

          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <CircleMembersDialog
              circleId={circle.id}
              memberCount={circle.memberCount}
              members={circle.members}
              isOwner={circle.isOwner}
            />

            {streak ? (
              <Link
                href={chatHref}
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200 transition-colors hover:bg-amber-100"
              >
                <span aria-hidden="true">🔥</span>
                {streak}
                <ChevronRight aria-hidden="true" className="size-3.5" />
              </Link>
            ) : null}
          </div>
        </div>

        <div className="ms-auto flex shrink-0 items-center gap-2">
          {circle.isOwner ? (
            <CircleShareButton circleId={circle.id} circleName={circle.name} />
          ) : null}
          <CircleSettingsDialog
            circleId={circle.id}
            circleName={circle.name}
            description={circle.description}
            color={circle.color}
            icon={circle.icon}
            isOwner={circle.isOwner}
          />
        </div>
      </div>
    </header>
  );
}
