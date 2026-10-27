import Image from "next/image";
import Link from "next/link";
import {
  Globe,
  Lock,
  MailCheck,
  MapPin,
  MessageSquare,
  Settings2,
  Users,
} from "lucide-react";
import { CommunityAvatar } from "@/components/shared/community-avatar";
import { TribeMembershipButton } from "@/features/tribes/components/tribe-membership-button";
import { CopyLinkButton } from "@/features/feed/components/copy-link-button";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { COMMUNITY_SOCIAL_PLATFORMS } from "@/lib/constants";
import { tribeCoverTone } from "@/lib/community-artwork";
import { tribeCategoryLabel, tribeVisibilityLabel } from "@/lib/labels";
import { profileLocation } from "@/lib/location";
import { pluralize } from "@/lib/utils";
import type { TribeSummary } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * The identity strip every community page shares.
 *
 * The cover and logo are the uploaded objects; when the owner has not added them
 * the strip draws the deterministic gradient and the community's initial, so it
 * never borrows somebody else's picture. The member count, message count,
 * founding date and owner are stored values. A community that nobody has written
 * in says so rather than drawing a zero message badge.
 *
 * The join/leave control lives here as well as on the overview so every tab a
 * visitor can reach explains the same way in. What it *does* is still decided by
 * the database.
 */
export function TribeHeader({ tribe }: { tribe: TribeSummary }) {
  const place = profileLocation(tribe.country, tribe.city);
  const socials = COMMUNITY_SOCIAL_PLATFORMS.filter(
    (platform) => platform.value !== "website" && tribe.socialLinks[platform.value],
  );
  const coverTone = tribeCoverTone(tribe.slug);

  return (
    <header className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <div className="relative h-36 w-full overflow-hidden bg-slate-100 sm:h-52">
        {tribe.coverUrl ? (
          <Image
            src={tribe.coverUrl}
            alt={`Cover picture for ${tribe.name}`}
            fill
            unoptimized
            preload
            sizes="(min-width: 1152px) 1152px, 100vw"
            className="object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className={`relative h-full w-full overflow-hidden bg-gradient-to-br ${coverTone}`}
          >
            <span className="absolute -end-10 -top-16 size-56 rounded-full bg-white/10" />
            <span className="absolute -bottom-20 start-1/4 size-64 rounded-full bg-white/10" />
            <span className="absolute end-8 bottom-6 text-6xl font-black leading-none text-white/30">
              {tribe.name.trim().charAt(0).toUpperCase() || "?"}
            </span>
          </div>
        )}

        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-slate-950/45 via-slate-950/5 to-transparent"
        />
      </div>

      <div className="px-5 pb-5 sm:px-6">
        <div className="-mt-11 flex flex-wrap items-end justify-between gap-3 sm:-mt-12">
          <CommunityAvatar
            name={tribe.name}
            slug={tribe.slug}
            src={tribe.avatarUrl}
            size="xl"
            className="size-20 border-4 border-white shadow-sm ring-1 ring-slate-900/5 sm:size-24"
          />

          <div className="flex flex-wrap items-center gap-2 pb-1">
            <CopyLinkButton path={`/tribes/${tribe.slug}`} label="Share" variant="outline" />
            {tribe.isManager ? (
              <ButtonLink href={`/tribes/${tribe.slug}/settings`} variant="outline" size="sm">
                <Settings2 aria-hidden="true" className="size-4" />
                Settings
              </ButtonLink>
            ) : null}
            <TribeMembershipButton
              tribeId={tribe.id}
              visibility={tribe.visibility}
              viewerRole={tribe.viewerRole}
              viewerStatus={tribe.viewerStatus}
            />
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {tribe.name}
            </h1>
            <Badge tone="neutral">{tribeCategoryLabel(tribe.category)}</Badge>
            {tribe.visibility === "public" ? (
              <Badge tone="brand">
                <Globe aria-hidden="true" className="size-3" />
                Public
              </Badge>
            ) : (
              <Badge tone="outline">
                <Lock aria-hidden="true" className="size-3" />
                {tribeVisibilityLabel(tribe.visibility)}
              </Badge>
            )}
            {tribe.isOwner ? (
              <Badge tone="brand">You own this community</Badge>
            ) : tribe.isManager ? (
              <Badge tone="info">You manage this community</Badge>
            ) : null}
          </div>

          {tribe.shortDescription ? (
            <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
              {tribe.shortDescription}
            </p>
          ) : null}

          <p className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200">
              <Users aria-hidden="true" className="size-3.5" />
              {pluralize(tribe.memberCount, "member")}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200">
              <MessageSquare aria-hidden="true" className="size-3.5" />
              {tribe.messageCount === 0
                ? "No messages yet"
                : pluralize(tribe.messageCount, "message")}
            </span>
            {place ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-50 px-2.5 py-1 ring-1 ring-slate-200">
                <MapPin aria-hidden="true" className="size-3.5" />
                {place}
              </span>
            ) : null}
            <span>
              Since <LocalDateTime value={tribe.createdAt} mode="date" />
            </span>
            {tribe.ownerUsername ? (
              <span>
                Founded by{" "}
                <Link
                  href={profileHref(tribe.ownerUsername)}
                  className="font-medium text-slate-700 underline hover:text-slate-900"
                >
                  {tribe.ownerDisplayName ?? tribe.ownerUsername}
                </Link>
              </span>
            ) : null}
          </p>
        </div>

        {tribe.websiteUrl || socials.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
            {tribe.websiteUrl ? (
              <a
                href={tribe.websiteUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-brand-800 transition-colors hover:border-brand-200 hover:bg-brand-50"
              >
                <Globe aria-hidden="true" className="size-3.5" />
                Website
              </a>
            ) : null}
            {socials.map((platform) => (
              <a
                key={platform.value}
                href={tribe.socialLinks[platform.value]}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:text-slate-900"
              >
                <MailCheck aria-hidden="true" className="size-3.5" />
                {platform.label}
              </a>
            ))}
          </div>
        ) : null}
      </div>
    </header>
  );
}
