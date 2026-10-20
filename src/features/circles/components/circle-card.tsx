import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { circleCardFaces, circleMemberSummary, circlePath } from "@/features/circles/rules";
import { circleIconEmoji } from "@/lib/labels";
import { cn } from "@/lib/utils";
import type { CircleSummary } from "@/features/circles/types";

/**
 * One circle as a coloured disc.
 *
 * The colour is the owner's choice, stored on the row; the icon is a stable slug
 * mapped to an emoji in `src/lib/labels.ts`. The faces are only the members the
 * database let this caller read, and the count below them is the same number, so
 * a circle cannot show a crowd it cannot back up.
 *
 * The size and vertical offset vary by position, which is what makes a shelf of
 * circles feel arranged rather than listed. They are presentation only: the same
 * circle is a normal link at every size, with the same accessible name.
 */
export function CircleCard({ circle, index }: { circle: CircleSummary; index: number }) {
  const { visible, hiddenCount } = circleCardFaces(circle.members);
  const size =
    index === 0
      ? "size-40 sm:size-52"
      : index % 3 === 1
        ? "size-32 sm:size-40"
        : "size-36 sm:size-44";
  const offset =
    index % 3 === 1 ? "sm:translate-y-6" : index % 3 === 2 ? "sm:-translate-y-3" : "";

  return (
    <Link
      href={circlePath(circle.id)}
      aria-label={`Open ${circle.name}, ${circleMemberSummary(circle.memberCount)}`}
      className={cn(
        "group relative flex shrink-0 flex-col items-center justify-center rounded-full p-4 text-center text-white shadow-sm ring-1 ring-black/5 transition-transform hover:-translate-y-0.5 focus-visible:outline-offset-4",
        size,
        offset,
      )}
      style={{
        backgroundColor: circle.color,
        backgroundImage:
          "linear-gradient(145deg, rgba(255,255,255,0.18), rgba(0,0,0,0.08))",
      }}
    >
      <span aria-hidden="true" className="text-2xl leading-none sm:text-3xl">
        {circleIconEmoji(circle.icon)}
      </span>
      <span className="mt-1.5 line-clamp-2 max-w-full break-words text-sm font-semibold leading-tight sm:text-base">
        {circle.name}
      </span>

      {visible.length > 0 ? (
        <span className="mt-2 flex items-center" aria-hidden="true">
          <span className="flex -space-x-2">
            {visible.map((member) => (
              <Avatar
                key={member.memberId}
                name={member.displayName}
                src={member.avatarUrl}
                size="sm"
                className="size-7 text-[10px] ring-2 ring-white/90"
              />
            ))}
          </span>
          {hiddenCount > 0 ? (
            <span className="ms-1 rounded-full bg-white/20 px-1.5 py-0.5 text-[10px] font-semibold leading-none">
              +{hiddenCount}
            </span>
          ) : null}
        </span>
      ) : null}

      <span className="mt-1.5 text-[10px] font-medium text-white/85 sm:text-xs">
        {circleMemberSummary(circle.memberCount)}
      </span>
    </Link>
  );
}
