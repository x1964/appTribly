import Link from "next/link";
import { Lock, MessageSquare, UserPlus, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatRelativeTime } from "@/lib/datetime";
import { membershipRoleLabel, tribeCategoryLabel } from "@/lib/labels";
import { excerpt, pluralize } from "@/lib/utils";
import { isActiveMember } from "@/features/tribes/rules";
import type { TribeSummary } from "@/types/domain";

const MAX_VISIBLE_TAGS = 5;

/** One tribe in the directory. */
export function TribeCard({ tribe }: { tribe: TribeSummary }) {
  const visibleTags = tribe.tags.slice(0, MAX_VISIBLE_TAGS);
  const hiddenTagCount = tribe.tags.length - visibleTags.length;
  const isMember = isActiveMember(tribe.viewerRole, tribe.viewerStatus);

  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-slate-900">
            <Link href={`/tribes/${tribe.slug}`} className="hover:text-brand-800">
              {tribe.name}
            </Link>
          </h3>
          <p className="text-xs text-slate-500">{tribeCategoryLabel(tribe.category)}</p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1">
          {tribe.visibility === "invite_only" ? (
            <Badge tone="outline">
              <Lock aria-hidden="true" className="size-3" />
              Invitation only
            </Badge>
          ) : tribe.visibility === "private" ? (
            <Badge tone="outline">
              <Lock aria-hidden="true" className="size-3" />
              Private
            </Badge>
          ) : null}
          {tribe.isOwner ? (
            <Badge tone="brand">Owner</Badge>
          ) : isMember ? (
            <Badge tone="info">{membershipRoleLabel(tribe.viewerRole)}</Badge>
          ) : tribe.viewerStatus === "invited" ? (
            <Badge tone="warning">
              <UserPlus aria-hidden="true" className="size-3" />
              Invitation waiting
            </Badge>
          ) : tribe.viewerStatus === "pending" ? (
            <Badge tone="warning">Request pending</Badge>
          ) : null}
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-600">{excerpt(tribe.description, 180)}</p>

      {visibleTags.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {visibleTags.map((tag) => (
            <Badge key={tag} tone="neutral">
              {tag}
            </Badge>
          ))}
          {hiddenTagCount > 0 ? <Badge tone="neutral">+{hiddenTagCount}</Badge> : null}
        </div>
      ) : null}

      <div className="mt-auto flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <Users aria-hidden="true" className="size-3.5" />
          {tribe.memberCount} {pluralize(tribe.memberCount, "member")}
        </span>
        {tribe.messageCount > 0 && tribe.lastMessageAt ? (
          <span className="flex items-center gap-1">
            <MessageSquare aria-hidden="true" className="size-3.5" />
            {tribe.messageCount} {pluralize(tribe.messageCount, "message")} ·{" "}
            {formatRelativeTime(tribe.lastMessageAt)}
          </span>
        ) : null}
        {tribe.ownerUsername ? (
          <span>
            Founded by{" "}
            <Link href={`/members/${tribe.ownerUsername}`} className="underline hover:text-slate-700">
              {tribe.ownerDisplayName ?? tribe.ownerUsername}
            </Link>
          </span>
        ) : null}
      </div>
    </Card>
  );
}
