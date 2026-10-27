import { interestLabel, sessionCategoryLabel, tribeCategoryLabel } from "@/lib/labels";
import {
  leafPersonCard,
  isSessionCategory,
} from "@/features/leaf/rules";
import type {
  LeafCard,
  LeafCommunityFact,
  LeafEventFact,
  LeafFacts,
  LeafIntent,
  LeafReply,
} from "@/features/leaf/types";

/**
 * Writes Leaf's answer from facts that were already read from the database.
 *
 * Nothing in this file invents a count, a name, a date or a link. Every branch
 * either names rows that arrived in `facts` or says plainly that there are none.
 * The optional AI layer may reword the returned `body`; it never sees the card
 * list, so a link cannot be rewritten or invented.
 */

const DATE_FORMAT = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** One person, community or event is "it"; everything else is "them". */
function countLabel(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

function eventWhen(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return "Time to be confirmed";
  return `${DATE_FORMAT.format(date)} UTC`;
}

function communityCard(fact: LeafCommunityFact): LeafCard {
  return {
    kind: "community",
    title: fact.name,
    href: `/tribes/${fact.slug}`,
    subtitle: [tribeCategoryLabel(fact.category), fact.city].filter(Boolean).join(" · ") || null,
    meta: countLabel(fact.memberCount, "member", "members"),
  };
}

function eventCard(fact: LeafEventFact): LeafCard {
  return {
    kind: "event",
    title: fact.title,
    href: `/events/${fact.id}`,
    subtitle: [eventWhen(fact.startsAt), fact.city].filter(Boolean).join(" · "),
    meta: [sessionCategoryLabel(fact.category), fact.communityName].filter(Boolean).join(" · ") || null,
  };
}

function actionCard(title: string, href: string, subtitle: string | null = null): LeafCard {
  return { kind: "action", title, href, subtitle, meta: null };
}

function windowPhrase(window: LeafFacts["window"]): string {
  if (window === "week") return "in the next 7 days";
  if (window === "month") return "in the next 30 days";
  return "coming up";
}

function eventsHref(facts: LeafFacts): string {
  const params = new URLSearchParams({ format: "in_person" });
  if (facts.window !== "any") params.set("within", facts.window);
  if (facts.city) params.set("city", facts.city);
  if (isSessionCategory(facts.category)) params.set("category", facts.category);
  return `/events?${params.toString()}`;
}

function planHref(facts: LeafFacts): string {
  const params = new URLSearchParams({ format: "in_person" });
  params.set("category", isSessionCategory(facts.category) ? facts.category : "coffee");
  if (facts.city) params.set("city", facts.city);
  return `/events/new?${params.toString()}`;
}

function peopleReply(prompt: string, facts: LeafFacts): { body: string; cards: LeafCard[] } {
  const asksForJobTitle = /\b(developers?|engineers?|programmers?|designers?)\b/i.test(prompt);

  if (facts.peopleFailed) {
    return {
      body: "I could not read Tribly's member directory just now. Try again in a moment, or open Discovery directly.",
      cards: [actionCard("Open Discovery", "/discover")],
    };
  }

  const cards: LeafCard[] = facts.people.map(leafPersonCard);

  if (facts.people.length === 0) {
    return {
      body: facts.city
        ? `I could not find discoverable members in ${facts.city} yet. Discovery grows as members fill in their profiles, and you can broaden the search there.`
        : "I do not have a city on your profile yet, so I cannot narrow members to your area. Add one to your profile, or browse everyone in Discovery.",
      cards: [actionCard("Browse members", "/discover")],
    };
  }

  const parts: string[] = [];
  if (facts.peopleBasis === "shared+city") {
    parts.push(
      `Here ${facts.people.length === 1 ? "is one member" : `are ${countLabel(facts.people.length, "member", "members")}`} in ${facts.city} who share an interest with you.`,
    );
  } else if (facts.peopleBasis === "shared") {
    parts.push(
      `Nobody in ${facts.city ?? "your city"} shares an interest with you yet, so here ${
        facts.people.length === 1 ? "is one member" : `are ${countLabel(facts.people.length, "member", "members")}`
      } elsewhere who do.`,
    );
  } else if (facts.peopleBasis === "city") {
    parts.push(
      `Here ${facts.people.length === 1 ? "is one discoverable member" : `are ${countLabel(facts.people.length, "discoverable member", "discoverable members")}`} in ${facts.city}. None of them share one of your listed interests yet.`,
    );
  }

  if (asksForJobTitle) {
    parts.push(
      "Tribly matches people on interests and what they want to do together, not job titles, so \u201cdeveloper\u201d is not a field I can search.",
    );
  }

  if (facts.citySource !== "prompt" && !facts.city) {
    parts.push("Add your city to your profile if you want the next answer narrowed to where you are.");
  }

  return {
    body: parts.join(" "),
    cards: [...cards, actionCard("See everyone", "/discover")],
  };
}

function communitiesReply(facts: LeafFacts): { body: string; cards: LeafCard[] } {
  if (facts.communitiesFailed) {
    return {
      body: "I could not read the community directory just now. Try again in a moment, or open Communities directly.",
      cards: [actionCard("Open Communities", "/tribes")],
    };
  }

  if (facts.communities.length === 0) {
    return {
      body: facts.communityBasis === "interests"
        ? "No community matching your interests is open to you right now — you may already belong to the ones that are. You can browse every community that is visible to you."
        : "I could not find a community you can join yet. You can browse the directory, or start one around an interest you care about.",
      cards: [actionCard("Browse communities", "/tribes")],
    };
  }

  const body =
    facts.communityBasis === "interests"
      ? `Based on the interests on your profile, these are the communities that fit best. I left out the ones you are already in.`
      : "Your profile does not list interests yet, so these are the communities with the most members that you can see and have not joined.";

  return {
    body,
    cards: [...facts.communities.map(communityCard), actionCard("See all communities", "/tribes")],
  };
}

function eventsReply(facts: LeafFacts): { body: string; cards: LeafCard[] } {
  const category = isSessionCategory(facts.category) ? facts.category : null;
  const activity = category ? ` for ${sessionCategoryLabel(category)}` : "";

  if (facts.eventsFailed) {
    return {
      body: "I could not read the events calendar just now. Try again in a moment, or open Events directly.",
      cards: [actionCard("Open Events", "/events?format=in_person")],
    };
  }

  if (!facts.city) {
    return {
      body: "Tell me a city — for example Cairo or Alexandria — and I will look for real in-person meetups there. You can also add your city to your profile so Leaf can use it next time.",
      cards: [actionCard("Browse in-person meetups", "/events?format=in_person")],
    };
  }

  if (facts.events.length === 0) {
    return {
      body: `I could not find an in-person meetup${activity} in ${facts.city} ${windowPhrase(facts.window)}. You can widen the date window or host the first one.`,
      cards: [
        actionCard("Open the filtered calendar", eventsHref(facts)),
        actionCard("Host a meetup", planHref(facts)),
      ],
    };
  }

  return {
    body: `Here ${facts.events.length === 1 ? "is one in-person meetup" : `are ${countLabel(facts.events.length, "in-person meetup", "in-person meetups")}`} in ${facts.city}${activity} ${windowPhrase(facts.window)}.`,
    cards: [...facts.events.map(eventCard), actionCard("See the full calendar", eventsHref(facts))],
  };
}

function planReply(facts: LeafFacts): { body: string; cards: LeafCard[] } {
  const category = isSessionCategory(facts.category) ? facts.category : "coffee";
  const city = facts.city;
  const managed = facts.managedCommunities;
  const first = managed[0] ?? null;

  // A failed read is not the same fact as "you manage nothing", so say which
  // one happened instead of guessing.
  const hostLine = facts.managedCommunitiesFailed
    ? "I could not read the communities you manage just now, so check who should host before you publish."
    : first
      ? `You manage ${first.name}${managed.length > 1 ? " and other communities below" : ""}, so you can publish the meetup inside ${managed.length > 1 ? "one of them" : "it"}.`
      : "You do not manage a community yet, so the general event form hosts this under your own name. You can also start a community first.";

  const steps = [
    "1. Choose a public venue and a time that suits the group.",
    `2. Open the event form with ${sessionCategoryLabel(category)}${city ? ` and ${city}` : ""} already selected.`,
    first
      ? `3. To keep the meetup inside ${first.name}, open that community's own event form instead; it links the event to the community.`
      : "3. Say in the description what the group will actually do together.",
    "4. Invite the people you want once the event exists.",
  ];

  const body = [
    `Here is a plan for your next meetup.`,
    hostLine,
    ...steps,
    city
      ? `I used ${city} on the general event form. Change it there if the venue is elsewhere.`
      : "Add your city to your profile, or name a city in the question, and I will prefill it on the form.",
  ].join("\n");

  const cards: LeafCard[] = managed.map(communityCard);
  cards.push(actionCard("Open the event form", planHref(facts), "Format, activity and city are preselected"));
  if (first) {
    cards.push(
      actionCard(`Host inside ${first.name}`, `/tribes/${first.slug}/events/new`, "The event belongs to the community"),
    );
  }
  if (facts.managedCommunitiesFailed) {
    cards.push(actionCard("Open your communities", "/tribes?membership=owned"));
  }

  return { body, cards };
}

function overviewReply(facts: LeafFacts): { body: string; cards: LeafCard[] } {
  return {
    body: "I can search the people, communities and meetups that are actually in Tribly. Ask me for members who share your interests, a community to join, or what is happening in a city. I can also lay out a plan for your next meetup.",
    cards: [
      actionCard("Find people", "/discover", "Members who share your interests"),
      actionCard("Browse communities", "/tribes"),
      actionCard("See meetups", "/events?format=in_person"),
      actionCard("Host a meetup", planHref(facts)),
    ],
  };
}

/**
 * The one entry point. The intent was already classified by `leafIntentFor`;
 * this function only chooses the wording and the cards for it.
 */
export function buildLeafReply({
  prompt,
  intent,
  facts,
}: {
  prompt: string;
  intent: LeafIntent;
  facts: LeafFacts;
}): LeafReply {
  const { body, cards } =
    intent === "people"
      ? peopleReply(prompt, facts)
      : intent === "communities"
        ? communitiesReply(facts)
        : intent === "events"
          ? eventsReply(facts)
          : intent === "plan"
            ? planReply(facts)
            : overviewReply(facts);

  return {
    intent,
    body,
    cards: cards.slice(0, 8),
    aiStatus: "off",
    aiNotice: null,
  };
}

/** A shared interest sentence for a person card's accessible description. */
export function sharedInterestLine(values: readonly string[]): string | null {
  const labels = values.filter(Boolean).slice(0, 3).map(interestLabel);
  if (labels.length === 0) return null;
  return `You both enjoy ${labels.join(", ")}`;
}
