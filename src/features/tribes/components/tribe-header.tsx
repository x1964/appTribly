import Link from "next/link";
import { Lock, MessageSquare, Users } from "lucide-react";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { Badge } from "@/components/ui/badge";
import { tribeCategoryLabel, tribeVisibilityLabel } from "@/lib/labels";
import { pluralize } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * The identity strip every tribe page shares.
 *
 * Counts and dates are the stored ones — the member count, the number of
 * messages actually written, the day the tribe was created. Nothing here is
 * inferred, and a tribe that nobody has written in says so by showing no message
 * count at all.
 */
export function TribeHeader({ tribe }: { tribe: TribeSummary }) {
  return (
    <header className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{tribe.name}</h1>
        <Badge tone="neutral">{tribeCategoryLabel(tribe.category)}</Badge>
        {tribe.visibility === "public" ? null : (
          <Badge tone="outline">
            <Lock aria-hidden="true" className="size-3" />
            {tribeVisibilityLabel(tribe.visibility)}
          </Badge>
        )}
        {tribe.isOwner ? <Badge tone="brand">You own this community</Badge> : null}
      </div>

      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <Users aria-hidden="true" className="size-3.5" />
          {pluralize(tribe.memberCount, "member")}
        </span>
        <span className="flex items-center gap-1">
          <MessageSquare aria-hidden="true" className="size-3.5" />
          {tribe.messageCount === 0
            ? "No messages yet"
            : pluralize(tribe.messageCount, "message")}
        </span>
        {tribe.ownerUsername ? (
          <span>
            Founded by{" "}
            <Link href={profileHref(tribe.ownerUsername)} className="underline hover:text-slate-700">
              {tribe.ownerDisplayName ?? tribe.ownerUsername}
            </Link>
          </span>
        ) : null}
        <span>
          Since <LocalDateTime value={tribe.createdAt} mode="date" />
        </span>
      </p>
    </header>
  );
}
