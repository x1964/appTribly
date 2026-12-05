import "server-only";

import { cache } from "react";
import {
  COMMUNITY_GALLERY_BUCKET,
  COMMUNITY_GALLERY_URL_TTL_SECONDS,
  PAGINATION,
} from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { avatarPublicUrl, communityAssetPublicUrl } from "@/lib/supabase/storage";
import { likePattern, paginationRange, totalPages } from "@/lib/utils";
import {
  canRecommendCommunities,
  rankCommunityCandidates,
  type CommunityMatchProfile,
} from "@/lib/community-match";
import { memberSortWeight } from "@/features/tribes/rules";
import type { Database, Tables } from "@/types/database.types";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CommunityAffiliation,
  CommunityGalleryItem,
  Paginated,
  SidebarCommunity,
  TribeFilters,
  TribeInvitation,
  TribeMember,
  TribeSummary,
} from "@/types/domain";

/**
 * Tribe reads.
 *
 * `v_tribe_listing` already resolves the viewer's own membership and the member
 * counts; RLS decides which tribes a member may see at all (public ones, plus
 * the private ones they belong to).
 */

export type TribeSearchResult = Paginated<TribeSummary> & {
  failed: boolean;
  /**
   * Whether the requested `recommended` order was actually applied. False means
   * the directory fell back to its normal order because there was no completed
   * assessment (or no usable signal in it); the page then says so honestly.
   */
  recommended: boolean;
};

export type TribeSearchOptions = {
  /** The current assessment's matcher input, or null when there is none. */
  matchProfile?: CommunityMatchProfile | null;
};

/** Keeps only string-valued social links, because the JSON column is untrusted. */
function socialLinks(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
  );
}

function mapTribe(row: Tables<"v_tribe_listing">): TribeSummary {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    category: row.category,
    visibility: row.visibility,
    memberCount: row.member_count,
    pendingRequestCount: row.pending_request_count,
    viewerRole: row.viewer_role,
    viewerStatus: row.viewer_status,
    isOwner: row.is_owner,
    ownerUsername: row.owner_username,
    ownerDisplayName: row.owner_display_name,
    createdAt: row.created_at,
    messageCount: row.message_count,
    lastMessageAt: row.last_message_at,
    shortDescription: row.short_description,
    coverUrl: communityAssetPublicUrl(row.cover_path),
    avatarUrl: communityAssetPublicUrl(row.avatar_path),
    country: row.country,
    city: row.city,
    websiteUrl: row.website_url,
    socialLinks: socialLinks(row.social_links),
    requiresPassword: row.requires_password,
    isManager: row.is_manager,
  };
}

export async function searchTribes(
  filters: TribeFilters,
  options: TribeSearchOptions = {},
): Promise<TribeSearchResult> {
  const pageSize = PAGINATION.defaultPageSize;
  const { from, to } = paginationRange(filters.page, pageSize);
  const supabase = await createSupabaseServerClient();
  const matchProfile = options.matchProfile ?? null;

  let query = supabase.from("v_tribe_listing").select("*", { count: "exact" });

  if (filters.q) {
    const pattern = likePattern(filters.q);
    query = query.or(`name.ilike.${pattern},description.ilike.${pattern}`);
  }

  if (filters.category) query = query.eq("category", filters.category);

  // The viewer's own membership is already resolved on the view.
  if (filters.membership === "joined") {
    query = query.eq("viewer_status", "active");
  }
  if (filters.membership === "owned") query = query.eq("is_owner", true);
  // An invitation is a membership row with status `invited`; the view already
  // resolves the viewer's own status, so this is a filter, not a join.
  if (filters.membership === "invited") query = query.eq("viewer_status", "invited");

  /*
   * Recommended ordering happens in application code, not in SQL.
   *
   * The score is a weighted combination of the member's answers and the real
   * `category` / `member_count` columns, and it must be explainable reason by
   * reason. Fetching the visible set (already narrowed by RLS and the filters)
   * and ranking it with one pure function keeps the /tribes directory and the
   * assessment results using exactly the same definition. The fallback below
   * preserves the normal paged query when there is nothing to rank with.
   */
  const recommended = filters.sort === "recommended" && canRecommendCommunities(matchProfile);

  if (recommended && matchProfile) {
    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) {
      console.error("[tribes] recommended search failed:", error.message);
      return {
        items: [],
        total: 0,
        page: filters.page,
        pageSize,
        totalPages: 0,
        failed: true,
        recommended: false,
      };
    }

    const ranked = rankCommunityCandidates(matchProfile, (data ?? []).map(mapTribe));
    const total = ranked.length;
    const pageItems = ranked.slice(from, from + pageSize);

    return {
      items: pageItems,
      total,
      page: filters.page,
      pageSize,
      totalPages: totalPages(total, pageSize),
      failed: false,
      recommended: true,
    };
  }

  if (filters.sort === "members") {
    query = query.order("member_count", { ascending: false }).order("created_at", { ascending: false });
  } else if (filters.sort === "name") {
    query = query.order("name", { ascending: true });
  } else {
    query = query.order("created_at", { ascending: false });
  }

  const { data, error, count } = await query.range(from, to);

  if (error) {
    console.error("[tribes] tribe search failed:", error.message);
    return {
      items: [],
      total: 0,
      page: filters.page,
      pageSize,
      totalPages: 0,
      failed: true,
      recommended: false,
    };
  }

  const total = count ?? 0;

  return {
    items: (data ?? []).map(mapTribe),
    total,
    page: filters.page,
    pageSize,
    totalPages: totalPages(total, pageSize),
    failed: false,
    recommended: false,
  };
}

/**
 * Communities whose category is one of the given interest categories.
 *
 * Maps a member's interests to community categories for any surface that
 * recommends communities. The categories come from the viewer's own interests
 * (`communityCategoriesForInterests`), so the list is a real consequence of
 * what the member picked rather than a fixed set of suggestions. Ordered by
 * real member count, then name — the same explainable ordering the directory
 * offers, never an invented "popularity".
 *
 * `v_tribe_listing` already filters to communities the viewer may see, so a
 * private community is only ever returned when they are a member of it.
 */
export async function getCommunitiesForCategories(
  categories: readonly string[],
  limit = 3,
): Promise<TribeSummary[]> {
  if (categories.length === 0) return [];

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("*")
    .in("category", [...categories])
    .order("member_count", { ascending: false })
    .order("name", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[tribes] community suggestions failed:", error.message);
    return [];
  }

  return (data ?? []).map(mapTribe);
}

/**
 * The member's own communities, as the sidebar draws them.
 *
 * Reads the same `v_tribe_listing` the directory reads, so a private community
 * appears only when the viewer is actually an active member of it. The rail is a
 * shortcut, not a second directory: it asks for four rows and orders them by the
 * community's real last activity, then by name so the order is stable when
 * nobody has written yet. A failed read returns an empty list rather than
 * inventing rows; the section then offers the directory instead.
 */
export async function getSidebarCommunities(limit = 4): Promise<SidebarCommunity[]> {
  const supabase = await createSupabaseServerClient();
  const [communitiesResult, unreadIds] = await Promise.all([
    supabase
      .from("v_tribe_listing")
      .select("id, slug, name, category, avatar_path")
      .eq("viewer_status", "active")
      .order("last_message_at", { ascending: false, nullsFirst: false })
      .order("name", { ascending: true })
      .limit(limit),
    getUnreadTribeIds(),
  ]);

  const { data, error } = communitiesResult;

  if (error) {
    console.error("[tribes] sidebar communities failed:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    avatarUrl: communityAssetPublicUrl(row.avatar_path),
    hasNewPosts: unreadIds.has(row.id),
  }));
}

/**
 * The communities with posts the member has not seen yet (0075).
 *
 * One RPC answers for every community at once; a missing migration or a failed
 * read returns an empty set — the dots simply stay dark rather than the shell
 * breaking over a badge.
 */
export async function getUnreadTribeIds(): Promise<Set<string>> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("unread_tribe_ids");

  if (error) {
    console.error("[tribes] unread communities failed:", error.message);
    return new Set();
  }

  // `setof uuid` arrives either as bare ids or as `{ unread_tribe_ids: id }`
  // rows depending on the PostgREST version; accept both rather than bet on one.
  const rows = (data ?? []) as unknown[];
  const ids = rows.map((row) =>
    typeof row === "string" ? row : (row as { unread_tribe_ids?: string }).unread_tribe_ids,
  );
  return new Set(ids.filter((id): id is string => Boolean(id)));
}

/**
 * Stamps "the member just opened this community" (0075).
 *
 * Called when the community workspace renders; the RPC is an idempotent
 * upsert guarded to active members, so repeat visits cost one write and a
 * non-member's visit writes nothing.
 */
export async function markTribeSeen(tribeId: string): Promise<void> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("mark_tribe_seen", { p_tribe: tribeId });
  if (error) {
    console.error("[tribes] mark community seen failed:", error.message);
  }
}

/**
 * The member's own communities for the Connections strip.
 *
 * `count` is the real number of active memberships, not the number of discs the
 * strip can fit, so the heading and the row cannot disagree when a member belongs
 * to more communities than fit on one line.
 */
export async function getMemberCommunities(limit = 12): Promise<{
  items: TribeSummary[];
  total: number;
  failed: boolean;
}> {
  const supabase = await createSupabaseServerClient();
  const { data, error, count } = await supabase
    .from("v_tribe_listing")
    .select("*", { count: "exact" })
    .eq("viewer_status", "active")
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .order("name", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[tribes] member communities failed:", error.message);
    return { items: [], total: 0, failed: true };
  }

  const items: TribeSummary[] = (data ?? []).map(mapTribe);
  return { items, total: count ?? 0, failed: false };
}

/**
 * The communities one member has joined, for their profile.
 *
 * Read from `tribe_memberships` rather than the listing view, because the view
 * only describes the *viewer's* membership. RLS decides what is actually
 * returned: another member may see the active memberships of public tribes, and
 * their own rows for private ones — so this is the member's visible set, never
 * an inferred one. A community the viewer is not allowed to see is simply not
 * listed.
 */
export const getCommunitiesForMember = cache(
  async (
    userId: string,
    limit = 24,
  ): Promise<{ items: TribeSummary[]; failed: boolean; truncated: boolean }> => {
    const supabase = await createSupabaseServerClient();

    const { data: memberships, error: membershipError } = await supabase
      .from("tribe_memberships")
      .select("tribe_id")
      .eq("user_id", userId)
      .eq("status", "active")
      // Bounds the id list below, and makes the cut deterministic: the most
      // recently joined communities are the ones shown first.
      .order("joined_at", { ascending: false })
      .limit(limit);

    if (membershipError) {
      console.error("[tribes] member communities failed:", membershipError.message);
      return { items: [], failed: true, truncated: false };
    }

    const ids = (memberships ?? []).map((row) => row.tribe_id);
    if (ids.length === 0) return { items: [], failed: false, truncated: false };

    const { data, error } = await supabase
      .from("v_tribe_listing")
      .select("*")
      .in("id", ids)
      .order("name", { ascending: true });

    if (error) {
      console.error("[tribes] member community names failed:", error.message);
      return { items: [], failed: true, truncated: false };
    }

    const items: TribeSummary[] = (data ?? []).map(mapTribe);
    return { items, failed: false, truncated: ids.length === limit };
  },
);

/**
 * Public communities the viewer has not joined, for the Discover shelf.
 *
 * The ordering is real member count, then newest, and the page re-ranks a small
 * slice by the viewer's own interest categories. The read is capped rather than
 * paged because the shelf draws four; "See all" opens the directory.
 */
export async function getDiscoverCommunities(limit = 12): Promise<TribeSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("*")
    .eq("visibility", "public")
    .or("viewer_status.is.null,viewer_status.neq.active")
    .order("member_count", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[tribes] discover communities failed:", error.message);
    return [];
  }

  return (data ?? []).map(mapTribe);
}

/** One tribe by slug, or null when it does not exist / is not visible to the viewer. */
export const getTribeBySlug = cache(async (slug: string): Promise<TribeSummary | null> => {
  const normalised = slug.trim().toLowerCase();
  if (!normalised) return null;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("*")
    .eq("slug", normalised)
    .maybeSingle();

  if (error) {
    console.error("[tribes] failed to load a tribe:", error.message);
    return null;
  }

  return data ? mapTribe(data) : null;
});

/**
 * The address of a tribe, by id.
 *
 * Used to build a redirect or a `revalidatePath` from a row that only knows the
 * tribe's id. It returns null rather than throwing: a missing slug means the
 * tribe is gone (or not readable), and every caller has a sane fallback.
 */
export async function getTribeSlug(tribeId: string): Promise<string | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tribes")
    .select("slug")
    .eq("id", tribeId)
    .maybeSingle();

  if (error) {
    console.error("[tribes] failed to resolve a tribe slug:", error.message);
    return null;
  }

  return data?.slug ?? null;
}

export type TribeMemberLists = {
  active: TribeMember[];
  pending: TribeMember[];
  invited: TribeMember[];
};

/**
 * Members of a tribe. RLS shows pending requests and unanswered invitations to
 * moderators only, so a plain member simply gets empty lists — the page does not
 * have to know.
 */
export const getTribeMembers = cache(async (tribeId: string): Promise<TribeMemberLists> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_member_list")
    .select("*")
    .eq("tribe_id", tribeId);

  if (error) {
    console.error("[tribes] failed to load tribe members:", error.message);
    return { active: [], pending: [], invited: [] };
  }

  const members = (data ?? []).map(
    (row): TribeMember => ({
      userId: row.user_id,
      username: row.username,
      displayName: row.display_name,
      avatarUrl: avatarPublicUrl(row.avatar_path),
      role: row.role,
      status: row.status,
      country: row.country ?? null,
      city: row.city,
      joinedAt: row.joined_at,
    }),
  );

  members.sort(
    (a, b) =>
      memberSortWeight(a.role, a.status) - memberSortWeight(b.role, b.status) ||
      a.joinedAt.localeCompare(b.joinedAt),
  );

  return {
    active: members.filter((member) => member.status === "active"),
    pending: members.filter((member) => member.status === "pending"),
    invited: members.filter((member) => member.status === "invited"),
  };
});

/**
 * The tribe invitations waiting for the viewer, newest first.
 *
 * Read through `v_tribe_invitation_list`, whose RLS limits it to the viewer's own
 * membership rows — there is no parameter to get somebody else's invitations.
 */
export const getMyTribeInvitations = cache(async (): Promise<TribeInvitation[]> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_invitation_list")
    .select("*")
    .order("invited_at", { ascending: false });

  if (error) {
    console.error("[tribes] failed to load tribe invitations:", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    tribeId: row.tribe_id,
    tribeSlug: row.tribe_slug,
    tribeName: row.tribe_name,
    tribeCategory: row.tribe_category,
    visibility: row.visibility,
    memberCount: row.member_count,
    invitedAt: row.invited_at,
    invitedByUsername: row.invited_by_username,
    invitedByDisplayName: row.invited_by_display_name,
  }));
});

// ---------------------------------------------------------------------------
// Community page: gallery, affiliations, posts and events
// ---------------------------------------------------------------------------

/**
 * The pictures in one community's gallery, newest first.
 *
 * The bucket is private, so the rows are signed together for this viewer. A
 * signature that cannot be minted leaves `url` null and the card says the
 * picture is unavailable instead of drawing a broken image.
 */
export const getCommunityGallery = cache(
  async (
    tribeId: string,
    limit = 60,
  ): Promise<{ items: CommunityGalleryItem[]; failed: boolean }> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("v_community_gallery_item_list")
      .select("*")
      .eq("tribe_id", tribeId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.error("[tribes] community gallery failed:", error.message);
      return { items: [], failed: true };
    }

    const rows = data ?? [];
    const urls = await signGalleryPaths(
      supabase,
      rows.map((row) => row.object_path),
    );

    return {
      items: rows.map((row) => ({
        id: row.id,
        tribeId: row.tribe_id,
        authorId: row.author_id,
        objectPath: row.object_path,
        caption: row.caption,
        createdAt: row.created_at,
        authorUsername: row.author_username,
        authorDisplayName: row.author_display_name,
        authorAvatarUrl: avatarPublicUrl(row.author_avatar_path),
        isAuthor: row.is_author,
        url: urls.get(row.object_path) ?? null,
      })),
      failed: false,
    };
  },
);

async function signGalleryPaths(
  supabase: SupabaseClient<Database>,
  paths: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return new Map();

  const { data, error } = await supabase.storage
    .from(COMMUNITY_GALLERY_BUCKET)
    .createSignedUrls(unique, COMMUNITY_GALLERY_URL_TTL_SECONDS);

  if (error) {
    console.error("[tribes] failed to sign gallery pictures:", error.message);
    return new Map();
  }

  const signed: Array<[string, string]> = [];
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) signed.push([entry.path, entry.signedUrl]);
  }
  return new Map(signed);
}

/** The communities this community has linked on its Tribes tab. */
export const getCommunityAffiliations = cache(
  async (tribeId: string): Promise<CommunityAffiliation[]> => {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase
      .from("v_community_affiliation_list")
      .select("*")
      .eq("tribe_id", tribeId)
      .order("name", { ascending: true });

    if (error) {
      console.error("[tribes] community affiliations failed:", error.message);
      return [];
    }

    return (data ?? []).map((row) => ({
      tribeId: row.tribe_id,
      affiliatedTribeId: row.affiliated_tribe_id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      shortDescription: row.short_description,
      avatarUrl: communityAssetPublicUrl(row.avatar_path),
      memberCount: row.member_count,
      createdAt: row.created_at,
    }));
  },
);
