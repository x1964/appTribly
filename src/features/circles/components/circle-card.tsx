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
        // Motion is shallow on purpose: the shelf is decorative arrangement, so
        // a disc lifts and brightens under the pointer instead of travelling.
        // `scale` composes with the shelf's own translate; a second translate
        // here would discard it.
        "group relative flex shrink-0 flex-col items-center justify-center rounded-full p-4 text-center text-white shadow-sm ring-1 ring-black/5 transition-[transform,box-shadow,filter] duration-300 ease-out hover:scale-[1.035] hover:shadow-xl hover:shadow-black/10 hover:brightness-[1.06] focus-visible:outline-offset-4 motion-reduce:hover:scale-100",
        size,
        offset,
      )}
      style={{
        backgroundColor: circle.color,
        backgroundImage:
          "linear-gradient(145deg, rgba(255,255,255,0.18), rgba(0,0,0,0.08))",
      }}
    >
      {/* A gloss that only appears under the pointer, so the disc reads as a
          surface rather than a flat chip. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_30%_18%,rgba(255,255,255,0.3),transparent_62%)] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      />
      <span
        aria-hidden="true"
        className="relative text-2xl leading-none transition-transform duration-300 ease-out group-hover:scale-110 motion-reduce:group-hover:scale-100 sm:text-3xl"
      >
        {circleIconEmoji(circle.icon)}
      </span>
      <span className="relative mt-1.5 line-clamp-2 max-w-full break-words text-sm font-semibold leading-tight sm:text-base">
        {circle.name}
      </span>

      {visible.length > 0 ? (
        <span className="mt-2 flex items-center" aria-hidden="true">
          <span className="flex [&>*+*]:-ms-2">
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
