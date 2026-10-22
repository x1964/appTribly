import Link from "next/link";
import type { ConnectionGameAnswer } from "@/features/connection-game/types";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { profileHref } from "@/lib/username";

/**
 * One answer, drawn the same way in the round and in the results.
 *
 * The viewer's own words are tinted so a room of eight can find them without
 * reading every name first. Nothing here is scored or ranked; the order is the
 * one the database returned, which is alphabetical by display name.
 */
export function ConnectionGameAnswerCard({
  answer,
  isViewer,
}: {
  answer: ConnectionGameAnswer;
  isViewer: boolean;
}) {
  return (
    <li
      className={cn(
        "rounded-2xl border p-3",
        isViewer ? "border-brand-200 bg-brand-50/70" : "border-slate-200 bg-slate-50/70",
      )}
    >
      <div className="flex items-center gap-2">
        <Avatar name={answer.displayName} src={answer.avatarUrl} size="sm" />
        <span className="min-w-0 flex-1">
          {answer.username ? (
            <Link
              href={profileHref(answer.username)}
              className="block truncate text-sm font-semibold text-slate-900 underline-offset-2 hover:underline"
              dir="auto"
            >
              {answer.displayName}
              {isViewer ? " (you)" : ""}
            </Link>
          ) : (
            <span className="block truncate text-sm font-semibold text-slate-900" dir="auto">
              {answer.displayName}
              {isViewer ? " (you)" : ""}
            </span>
          )}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700" dir="auto">
        {answer.answer}
      </p>
    </li>
  );
}
