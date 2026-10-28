import Image from "next/image";
import { SessionCategoryIcon } from "@/features/sessions/components/session-category-icon";
import { resolveMeetupCover } from "@/features/sessions/covers";
import { cn } from "@/lib/utils";

/**
 * The picture at the top of a meetup card.
 *
 * `resolveMeetupCover()` decides between the host's chosen asset and the
 * activity's fallback. When neither applies, the card still has a finished
 * surface: a soft brand gradient with the activity glyph, not a broken image or
 * an empty grey box. The illustration is decorative (the card title and links
 * carry the name), so its alt text is empty on purpose.
 */
export function MeetupCover({
  coverKey,
  category,
  sizes = "(max-width: 640px) 88vw, 19rem",
  className,
}: {
  coverKey: string | null;
  category: string;
  /** Passed to next/image so the card can be used at any width. */
  sizes?: string;
  className?: string;
}) {
  const cover = resolveMeetupCover(coverKey, category);

  return (
    <div
      className={cn(
        "relative h-full w-full overflow-hidden",
        cover ? cover.tone : "bg-gradient-to-br from-brand-50 via-white to-slate-100",
        className,
      )}
    >
      {cover ? (
        <>
          <span
            aria-hidden="true"
            className="absolute -right-8 -top-10 size-32 rounded-full bg-white/55 blur-2xl"
          />
          <span
            aria-hidden="true"
            className="absolute -bottom-10 -left-8 size-28 rounded-full bg-white/40 blur-2xl"
          />
          <Image
            src={cover.src}
            alt=""
            fill
            sizes={sizes}
            className="object-contain p-5 drop-shadow-sm transition-transform duration-300 group-hover:scale-[1.04]"
          />
        </>
      ) : (
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex size-16 items-center justify-center rounded-2xl bg-white/80 text-brand-700 shadow-xs ring-1 ring-brand-100">
            <SessionCategoryIcon category={category} className="size-7" />
          </span>
        </span>
      )}
    </div>
  );
}
