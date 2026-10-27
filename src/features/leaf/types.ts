/**
 * Leaf's own view models.
 *
 * Leaf is a reader first: every fact below is mapped from a row that arrived
 * through the member's RLS-scoped client. `LeafCard` is the only shape the
 * interface draws for a result, and every card's `href` is a real Tribly route.
 */

export type LeafIntent = "people" | "communities" | "events" | "plan" | "overview";

export type LeafCardKind = "person" | "community" | "event" | "action";

export type LeafCard = {
  kind: LeafCardKind;
  title: string;
  /** A same-origin Tribly path. Validated again when read back from the database. */
  href: string;
  subtitle: string | null;
  meta: string | null;
};

/** How the people list was narrowed, so the reply can say it honestly. */
export type LeafPeopleBasis = "shared+city" | "shared" | "city" | "none";

/** How the community list was narrowed, so the reply can say it honestly. */
export type LeafCommunityBasis = "interests" | "popular" | "none";

export type LeafPersonFact = {
  username: string;
  displayName: string;
  city: string | null;
  sharedInterests: number;
  sharedInterestValues: string[];
};

export type LeafCommunityFact = {
  slug: string;
  name: string;
  category: string;
  city: string | null;
  memberCount: number;
};

export type LeafEventFact = {
  id: string;
  title: string;
  startsAt: string;
  city: string | null;
  category: string;
  communityName: string | null;
};

/**
 * Everything one answer needs, decided on the server before any wording is
 * written. Keeping the facts separate from the sentences is what lets the text
 * be tested, and what lets the optional AI layer reword the text without ever
 * seeing or changing a link.
 */
export type LeafFacts = {
  /** The city the answer was narrowed to, from the question or the profile. */
  city: string | null;
  /** Where that city came from. */
  citySource: "prompt" | "profile" | "none";
  /** True when the question named a city but no rows exist for it. */
  interests: string[];
  people: LeafPersonFact[];
  peopleBasis: LeafPeopleBasis;
  peopleFailed: boolean;
  communities: LeafCommunityFact[];
  communityBasis: LeafCommunityBasis;
  communitiesFailed: boolean;
  events: LeafEventFact[];
  eventsFailed: boolean;
  window: "any" | "week" | "month";
  category: string | null;
  /** Communities the viewer owns or manages, offered by the planning answer. */
  managedCommunities: LeafCommunityFact[];
  managedCommunitiesFailed: boolean;
};

export type LeafAiStatus = "off" | "ok" | "failed";

export type LeafReply = {
  intent: LeafIntent;
  body: string;
  cards: LeafCard[];
  /** Whether the optional wording layer was absent, used, or failed. */
  aiStatus: LeafAiStatus;
  /** Shown only when a configured provider failed, so the answer is explained. */
  aiNotice: string | null;
};

export type LeafAskSuccess = {
  status: "success";
  /** Null on a database without 0047, where the answer is still real but unsaved. */
  conversationId: string | null;
  saved: boolean;
  request: string;
  reply: LeafReply;
  /** Explains a missing history migration instead of silently losing the turn. */
  persistenceNotice: string | null;
};

export type LeafAskFailure = {
  status: "error";
  message: string;
};

export type LeafAskResult = LeafAskSuccess | LeafAskFailure;

export type LeafChatMessage = {
  id: string;
  role: "user" | "assistant";
  body: string;
  cards: LeafCard[];
  intent: LeafIntent | null;
  createdAt: string;
};

export type LeafConversation = {
  id: string;
  title: string;
  updatedAt: string;
  messages: LeafChatMessage[];
};

export type LeafConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};
