import Image from "next/image";
import Link from "next/link";
import { MapPin, MessageSquare, Sparkles, UserPlus, Users } from "lucide-react";
import { CommunityAvatar } from "@/components/shared/community-avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { tribeCoverTone } from "@/lib/community-artwork";
import { formatRelativeTime } from "@/lib/datetime";
import { membershipRoleLabel, tribeCategoryLabel, tribeVisibilityLabel } from "@/lib/labels";
import { profileLocation } from "@/lib/location";
import { excerpt, pluralize } from "@/lib/utils";
import { isActiveMember } from "@/features/tribes/rules";
import type { TribeSummary } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * One community in the directory.
 *
 * The cover and logo are the uploaded objects when the owner added them (0044).
 * Without them the card draws the deterministic gradient and the community's
 * initial, so a community with no artwork still has an identity of its own
 * instead of a borrowed picture. Every number is a stored count.
 */
export function TribeCard({ tribe }: { tribe: TribeSummary }) {
  const isMember = isActiveMember(tribe.viewerRole, tribe.viewerStatus);
  const place = profileLocation(tribe.country, tribe.city);
  const introduction = tribe.shortDescription ?? tribe.description;

  return (
    <Card className="group flex h-full flex-col overflow-hidden rounded-2xl border-slate-200 transition duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md">
      <div className="relative h-24 w-full overflow-hidden bg-slate-100">
        {tribe.coverUrl ? (
          <Image
            src={tribe.coverUrl}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 1024px) 22rem, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            aria-hidden="true"
            className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${tribeCoverTone(
              tribe.slug,
            )}`}
          >
            <span className="text-3xl font-black leading-none text-white/35">
              {tribe.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
          </div>
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/25 to-transparent"
        />
      </div>

      <div className="flex flex-1 flex-col gap-3 px-5 pb-5">
        <div className="-mt-7 flex items-end justify-between gap-3">
          <CommunityAvatar
            name={tribe.name}
            slug={tribe.slug}
            src={tribe.avatarUrl}
            size="lg"
            className="size-14 border-4 border-white ring-1 ring-slate-900/5"
          />

          <div className="flex flex-wrap justify-end gap-1.5 pb-1">
            {tribe.visibility === "public" ? null : (
              <Badge tone="outline">
                {tribeVisibilityLabel(tribe.visibility)}
              </Badge>
            )}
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

        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-slate-900">
            <Link href={`/tribes/${tribe.slug}`} className="hover:text-brand-800">
              {tribe.name}
            </Link>
          </h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            <span>{tribeCategoryLabel(tribe.category)}</span>
            {place ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="flex items-center gap-1">
                  <MapPin aria-hidden="true" className="size-3" />
                  {place}
                </span>
              </>
            ) : null}
          </p>
        </div>

        <p className="line-clamp-3 text-sm leading-relaxed text-slate-600">
          {excerpt(introduction, 180)}
        </p>

        {/*
          Only a recommended ordering produces `match`. The reasons are the real
          category / activity / member-count facts the matcher used, so the card
          never just asserts "recommended" without saying why.
        */}
        {tribe.match ? (
          <div className="rounded-lg bg-brand-50 p-3 ring-1 ring-brand-100">
            <p className="flex items-center gap-1 text-[11px] font-semibold tracking-wide text-brand-800 uppercase">
              <Sparkles aria-hidden="true" className="size-3.5" />
              Why this community
            </p>
            <ul className="mt-1 list-disc space-y-0.5 ps-4 text-xs leading-relaxed text-brand-900">
              {tribe.match.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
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
            <span className="w-full truncate">
              Founded by{" "}
              <Link
                href={profileHref(tribe.ownerUsername)}
                className="underline hover:text-slate-700"
              >
                {tribe.ownerDisplayName ?? tribe.ownerUsername}
              </Link>
            </span>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
