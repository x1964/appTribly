import "server-only";

import { cache } from "react";
import { communityCategoriesForInterests } from "@/features/discovery/rules";
import {
  LEAF_HISTORY_LIMIT,
  LEAF_MESSAGES_PER_CONVERSATION,
  isLeafHistoryMissing,
  leafCityFor,
  leafCategoryFor,
  leafIntentFor,
  leafWindowBounds,
  leafWindowFor,
  parseLeafCards,
} from "@/features/leaf/rules";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sanitizeSearchTerm } from "@/lib/utils";
import type { Tables } from "@/types/database.types";
import type { ProfileRow } from "@/types/domain";
import type {
  LeafChatMessage,
  LeafCommunityFact,
  LeafConversation,
  LeafConversationSummary,
  LeafEventFact,
  LeafFacts,
  LeafIntent,
  LeafPersonFact,
} from "@/features/leaf/types";

/**
 * Leaf's reads.
 *
 * Every function goes through `createSupabaseServerClient()`, so the same RLS
 * that governs Discover, Communities and Events governs the assistant. Leaf has
 * no separate read model and no privileged client: it cannot show a member a
 * community they could not open, or a private profile they could not find.
 */

const INTENTS: readonly LeafIntent[] = ["people", "communities", "events", "plan", "overview"];

function isIntent(value: string | null): value is LeafIntent {
  return value !== null && (INTENTS as readonly string[]).includes(value);
}

function mapMessage(row: Tables<"leaf_messages">): LeafChatMessage {
  return {
    id: row.id,
    role: row.role === "assistant" ? "assistant" : "user",
    body: row.body,
    cards: parseLeafCards(row.cards),
    intent: isIntent(row.intent) ? row.intent : null,
    createdAt: row.created_at,
  };
}

export type LeafHistoryResult = {
  items: LeafConversationSummary[];
  /** True when 0047 has not been applied, so the page can say so. */
  unavailable: boolean;
  failed: boolean;
};

export const listLeafConversations = cache(async (): Promise<LeafHistoryResult> => {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("leaf_conversations")
    .select("id,title,updated_at")
    .order("updated_at", { ascending: false })
    .limit(LEAF_HISTORY_LIMIT);

  if (error) {
    if (isLeafHistoryMissing(error)) return { items: [], unavailable: true, failed: false };
    console.error("[leaf] failed to load conversations:", error.message);
    return { items: [], unavailable: false, failed: true };
  }

  return {
    items: (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      updatedAt: row.updated_at,
    })),
    unavailable: false,
    failed: false,
  };
});

export type LeafConversationResult = {
  conversation: LeafConversation | null;
  unavailable: boolean;
  failed: boolean;
};

export const getLeafConversation = cache(
  async (conversationId: string): Promise<LeafConversationResult> => {
    const supabase = await createSupabaseServerClient();
    const { data: conversation, error } = await supabase
      .from("leaf_conversations")
      .select("id,title,updated_at")
      .eq("id", conversationId)
      .maybeSingle();

    if (error) {
      if (isLeafHistoryMissing(error)) {
        return { conversation: null, unavailable: true, failed: false };
      }
      console.error("[leaf] failed to load a conversation:", error.message);
      return { conversation: null, unavailable: false, failed: true };
    }

    // RLS hides somebody else's conversation exactly as it hides a missing one.
    if (!conversation) return { conversation: null, unavailable: false, failed: false };

    const { data: messages, error: messagesError } = await supabase
      .from("leaf_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(LEAF_MESSAGES_PER_CONVERSATION);

    if (messagesError) {
      if (isLeafHistoryMissing(messagesError)) {
        return { conversation: null, unavailable: true, failed: false };
      }
      console.error("[leaf] failed to load a conversation's messages:", messagesError.message);
      return { conversation: null, unavailable: false, failed: true };
    }

    return {
      conversation: {
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updated_at,
        messages: (messages ?? []).map(mapMessage),
      },
      unavailable: false,
      failed: false,
    };
  },
);

function personFact(row: Tables<"v_profile_discovery">): LeafPersonFact {
  return {
    username: row.username,
    displayName: row.display_name,
    city: row.city,
    sharedInterests: row.shared_interests ?? 0,
    sharedInterestValues: row.shared_interest_values ?? [],
  };
}

function communityFact(row: Tables<"v_tribe_listing">): LeafCommunityFact {
  return {
    slug: row.slug,
    name: row.name,
    category: row.category,
    city: row.city,
    memberCount: row.member_count,
  };
}

function eventFact(row: Tables<"v_cowork_session_listing">): LeafEventFact {
  return {
    id: row.id,
    title: row.title,
    startsAt: row.starts_at,
    city: row.city,
    category: row.activity_category,
    communityName: row.community_name ?? null,
  };
}

type PeopleRead = {
  people: LeafPersonFact[];
  basis: LeafFacts["peopleBasis"];
  failed: boolean;
  city: string | null;
};

async function readPeople(
  interests: readonly string[],
  city: string | null,
): Promise<PeopleRead> {
  const supabase = await createSupabaseServerClient();
  const term = city ? sanitizeSearchTerm(city) : null;

  if (interests.length > 0) {
    // The strongest answer: real shared interests, in the member's city.
    if (term) {
      const { data, error } = await supabase
        .from("v_profile_discovery")
        .select("*")
        .ilike("city", term)
        .gt("shared_interests", 0)
        .order("shared_interests", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(4);

      if (error) {
        console.error("[leaf] people by interest and city failed:", error.message);
        return { people: [], basis: "none", failed: true, city };
      }
      if ((data ?? []).length > 0) {
        return { people: (data ?? []).map(personFact), basis: "shared+city", failed: false, city };
      }

      // Nobody there shares an interest yet. The city is still a real answer.
      const { data: cityOnly, error: cityError } = await supabase
        .from("v_profile_discovery")
        .select("*")
        .ilike("city", term)
        .order("shared_interests", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(4);

      if (cityError) {
        console.error("[leaf] people by city failed:", cityError.message);
        return { people: [], basis: "none", failed: true, city };
      }
      if ((cityOnly ?? []).length > 0) {
        return { people: (cityOnly ?? []).map(personFact), basis: "city", failed: false, city };
      }
    }

    // Either no city is set or the city is empty. Shared interests still work
    // anywhere, and the reply says that is what it did.
    const { data, error } = await supabase
      .from("v_profile_discovery")
      .select("*")
      .gt("shared_interests", 0)
      .order("shared_interests", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(4);

    if (error) {
      console.error("[leaf] people by shared interests failed:", error.message);
      return { people: [], basis: "none", failed: true, city };
    }

    return { people: (data ?? []).map(personFact), basis: "shared", failed: false, city };
  }

  // No interests on the profile: a city is the only honest narrowing.
  let query = supabase
    .from("v_profile_discovery")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(4);
  if (term) query = query.ilike("city", term);

  const { data, error } = await query;
  if (error) {
    console.error("[leaf] people without interests failed:", error.message);
    return { people: [], basis: "none", failed: true, city };
  }

  return {
    people: (data ?? []).map(personFact),
    basis: term ? "city" : "none",
    failed: false,
    city,
  };
}

type CommunitiesRead = {
  communities: LeafCommunityFact[];
  basis: LeafFacts["communityBasis"];
  failed: boolean;
};

async function readCommunities(interests: readonly string[]): Promise<CommunitiesRead> {
  const supabase = await createSupabaseServerClient();
  const categories = communityCategoriesForInterests(interests);

  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("*")
    .order("member_count", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(40);

  if (error) {
    console.error("[leaf] community suggestions failed:", error.message);
    return { communities: [], basis: "none", failed: true };
  }

  const joinable = (data ?? []).filter((row) => row.viewer_status !== "active");

  if (categories.length > 0) {
    const matching = joinable.filter((row) => categories.includes(row.category));
    if (matching.length > 0) {
      return {
        communities: matching.slice(0, 4).map(communityFact),
        basis: "interests",
        failed: false,
      };
    }
  }

  return {
    communities: joinable.slice(0, 4).map(communityFact),
    basis: joinable.length > 0 ? "popular" : "none",
    failed: false,
  };
}

type EventsRead = {
  events: LeafEventFact[];
  failed: boolean;
};

async function readEvents({
  city,
  window,
  category,
}: {
  city: string | null;
  window: LeafFacts["window"];
  category: string | null;
}): Promise<EventsRead> {
  if (!city) return { events: [], failed: false };
  const term = sanitizeSearchTerm(city);
  if (!term) return { events: [], failed: false };

  const supabase = await createSupabaseServerClient();
  const bounds = leafWindowBounds(window, new Date());

  let query = supabase
    .from("v_cowork_session_listing")
    .select("*")
    .eq("format", "in_person")
    .eq("status", "scheduled")
    .gt("starts_at", bounds.from)
    .ilike("city", term)
    .order("starts_at", { ascending: true })
    .order("id", { ascending: true })
    .limit(4);

  if (bounds.to) query = query.lte("starts_at", bounds.to);
  if (category) query = query.eq("activity_category", category);

  const { data, error } = await query;

  if (error) {
    console.error("[leaf] event suggestions failed:", error.message);
    return { events: [], failed: true };
  }

  return { events: (data ?? []).map(eventFact), failed: false };
}

type ManagedRead = {
  communities: LeafCommunityFact[];
  failed: boolean;
};

async function readManagedCommunities(): Promise<ManagedRead> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("v_tribe_listing")
    .select("*")
    .eq("viewer_status", "active")
    .eq("is_manager", true)
    .order("member_count", { ascending: false })
    .limit(3);

  if (error) {
    console.error("[leaf] managed communities failed:", error.message);
    return { communities: [], failed: true };
  }

  return { communities: (data ?? []).map(communityFact), failed: false };
}

/**
 * Reads exactly the facts one answer needs.
 *
 * The intent is classified before any query runs, so a calendar question does
 * not also read the member directory. The result is a plain object the wording
 * layer can be tested against.
 */
export async function loadLeafFacts({
  prompt,
  profile,
}: {
  prompt: string;
  profile: ProfileRow | null;
}): Promise<{ intent: LeafIntent; facts: LeafFacts }> {
  const intent = leafIntentFor(prompt);
  const promptCity = leafCityFor(prompt);
  const profileCity = profile?.city?.trim() || null;
  const city = promptCity ?? profileCity;
  const citySource = promptCity ? "prompt" : profileCity ? "profile" : "none";
  const interests = profile?.interests ?? [];
  const category = leafCategoryFor(prompt);
  const window = leafWindowFor(prompt);

  const facts: LeafFacts = {
    city,
    citySource,
    interests,
    people: [],
    peopleBasis: "none",
    peopleFailed: false,
    communities: [],
    communityBasis: "none",
    communitiesFailed: false,
    events: [],
    eventsFailed: false,
    window,
    category,
    managedCommunities: [],
    managedCommunitiesFailed: false,
  };

  if (intent === "people") {
    const people = await readPeople(interests, city);
    facts.people = people.people;
    facts.peopleBasis = people.basis;
    facts.peopleFailed = people.failed;
    facts.city = people.city;
  } else if (intent === "communities") {
    const communities = await readCommunities(interests);
    facts.communities = communities.communities;
    facts.communityBasis = communities.basis;
    facts.communitiesFailed = communities.failed;
  } else if (intent === "events") {
    const events = await readEvents({ city, window, category });
    facts.events = events.events;
    facts.eventsFailed = events.failed;
  } else if (intent === "plan") {
    const managed = await readManagedCommunities();
    facts.managedCommunities = managed.communities;
    facts.managedCommunitiesFailed = managed.failed;
  }

  return { intent, facts };
}
