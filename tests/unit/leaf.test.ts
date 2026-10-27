import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LEAF_SUGGESTIONS,
  isLeafHistoryMissing,
  leafCategoryFor,
  leafCityFor,
  leafIntentFor,
  leafWindowBounds,
  leafWindowFor,
  parseLeafCards,
} from "@/features/leaf/rules";
import { buildLeafReply } from "@/features/leaf/replies";
import { leafQuestionSchema } from "@/features/leaf/schemas";
import type { LeafFacts } from "@/features/leaf/types";
import { RESERVED_USERNAMES } from "@/lib/constants";

function facts(overrides: Partial<LeafFacts> = {}): LeafFacts {
  return {
    city: null,
    citySource: "none",
    interests: [],
    people: [],
    peopleBasis: "none",
    peopleFailed: false,
    communities: [],
    communityBasis: "none",
    communitiesFailed: false,
    events: [],
    eventsFailed: false,
    window: "any",
    category: null,
    managedCommunities: [],
    managedCommunitiesFailed: false,
    ...overrides,
  };
}

describe("leafIntentFor", () => {
  it.each([
    ["Find developers near me who share my interests", "people"],
    ["Which communities should I join?", "communities"],
    ["What meetups are happening in Cairo this week?", "events"],
    ["Help me plan my community's next meetup", "plan"],
  ] as const)("routes %s to %s", (prompt, intent) => {
    expect(leafIntentFor(prompt)).toBe(intent);
  });

  it("falls back to the overview instead of guessing", () => {
    expect(leafIntentFor("Hello, what can you do?")).toBe("overview");
  });
});

describe("leaf suggestion list", () => {
  it("offers the four product questions, unchanged", () => {
    expect(LEAF_SUGGESTIONS).toEqual([
      "Find developers near me who share my interests",
      "Which communities should I join?",
      "What meetups are happening in Cairo this week?",
      "Help me plan my community's next meetup",
    ]);
  });
});

describe("reading the question", () => {
  it("recognises a configured city and ignores other words", () => {
    expect(leafCityFor("What is happening in Cairo this week?")).toBe("Cairo");
    expect(leafCityFor("anything in Alexandria?")).toBe("Alexandria");
    expect(leafCityFor("What is happening?" )).toBeNull();
  });

  it("recognises an activity from the shared catalogue", () => {
    expect(leafCategoryFor("coffee meetups in Cairo")).toBe("coffee");
    expect(leafCategoryFor("a board games night")).toBe("games");
    expect(leafCategoryFor("find me a hiking group")).toBe("outdoors");
    expect(leafCategoryFor("what is happening?")).toBeNull();
  });

  it("turns 'this week' into a rolling seven-day window", () => {
    const now = new Date("2026-10-27T10:00:00.000Z");
    expect(leafWindowFor("what is happening this week?")).toBe("week");
    expect(leafWindowFor("anything next month?")).toBe("month");
    expect(leafWindowFor("what is happening?")).toBe("any");

    const bounds = leafWindowBounds("week", now);
    expect(bounds.from).toBe("2026-10-27T10:00:00.000Z");
    expect(bounds.to).toBe("2026-11-03T10:00:00.000Z");
    expect(leafWindowBounds("any", now).to).toBeNull();
  });
});

describe("leafQuestionSchema", () => {
  it("accepts a real question with or without a conversation", () => {
    expect(leafQuestionSchema.safeParse({ prompt: "Find people near me" }).success).toBe(true);
    expect(
      leafQuestionSchema.safeParse({
        prompt: "Find people near me",
        conversationId: "11111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(true);
  });

  it("rejects empty, too short and overlong text", () => {
    expect(leafQuestionSchema.safeParse({ prompt: "  " }).success).toBe(false);
    expect(leafQuestionSchema.safeParse({ prompt: "a" }).success).toBe(false);
    expect(leafQuestionSchema.safeParse({ prompt: "x".repeat(501) }).success).toBe(false);
  });

  it("rejects a conversation id that is not a uuid", () => {
    expect(
      leafQuestionSchema.safeParse({ prompt: "Find people", conversationId: "../feed" }).success,
    ).toBe(false);
  });
});

describe("parseLeafCards", () => {
  it("keeps same-origin cards and drops everything else", () => {
    const cards = parseLeafCards([
      {
        kind: "person",
        title: "Sara",
        href: "/sara",
        subtitle: "Cairo",
        meta: "2 shared interests",
      },
      { kind: "person", title: "Offsite", href: "https://example.com" },
      { kind: "person", title: "Protocol relative", href: "//example.com" },
      { kind: "unknown", title: "Nope", href: "/feed" },
      { kind: "event", title: "", href: "/events/1" },
    ]);

    expect(cards).toEqual([
      {
        kind: "person",
        title: "Sara",
        href: "/sara",
        subtitle: "Cairo",
        meta: "2 shared interests",
      },
    ]);
  });

  it("survives a non-array value", () => {
    expect(parseLeafCards(null)).toEqual([]);
    expect(parseLeafCards({ kind: "person" })).toEqual([]);
  });

  it("caps the list at eight cards", () => {
    const cards = parseLeafCards(
      Array.from({ length: 12 }, (_, index) => ({
        kind: "action",
        title: `Card ${index}`,
        href: `/feed`,
      })),
    );
    expect(cards).toHaveLength(8);
  });
});

describe("buildLeafReply", () => {
  it("links each member card to their real profile address", () => {
    const reply = buildLeafReply({
      prompt: "Find people near me who share my interests",
      intent: "people",
      facts: facts({
        city: "Cairo",
        citySource: "profile",
        people: [
          {
            username: "sara",
            displayName: "Sara Ahmed",
            city: "Cairo",
            sharedInterests: 2,
            sharedInterestValues: ["Photography", "Hiking"],
          },
        ],
        peopleBasis: "shared+city",
      }),
    });

    expect(reply.cards[0]).toMatchObject({ kind: "person", href: "/sara" });
    expect(reply.cards.at(-1)).toMatchObject({ kind: "action", href: "/discover" });
    expect(reply.body).toContain("Cairo");
  });

  it("says there is no match instead of inventing one", () => {
    const reply = buildLeafReply({
      prompt: "Find people near me who share my interests",
      intent: "people",
      facts: facts({ city: "Alexandria", citySource: "prompt" }),
    });

    expect(reply.cards).toHaveLength(1);
    expect(reply.cards[0]?.href).toBe("/discover");
    expect(reply.body).toContain("could not find");
  });

  it("links communities and filters already-joined ones out upstream", () => {
    const reply = buildLeafReply({
      prompt: "Which communities should I join?",
      intent: "communities",
      facts: facts({
        communityBasis: "interests",
        communities: [
          {
            slug: "cairo-photography",
            name: "Cairo Photography",
            category: "photography",
            city: "Cairo",
            memberCount: 42,
          },
        ],
      }),
    });

    expect(reply.cards[0]).toMatchObject({
      kind: "community",
      href: "/tribes/cairo-photography",
    });
    expect(reply.cards[0]?.meta).toBe("42 members");
  });

  it("links events and offers the same filtered calendar", () => {
    const reply = buildLeafReply({
      prompt: "What meetups are happening in Cairo this week?",
      intent: "events",
      facts: facts({
        city: "Cairo",
        citySource: "prompt",
        window: "week",
        events: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            title: "Coffee and cameras",
            startsAt: "2026-10-29T17:00:00.000Z",
            city: "Cairo",
            category: "coffee",
            communityName: "Cairo Photography",
          },
        ],
      }),
    });

    expect(reply.cards[0]).toMatchObject({
      kind: "event",
      href: "/events/11111111-1111-4111-8111-111111111111",
    });
    expect(reply.cards.at(-1)?.href).toContain("/events?format=in_person");
    expect(reply.cards.at(-1)?.href).toContain("within=week");
  });

  it("plans from the communities the viewer really manages", () => {
    const reply = buildLeafReply({
      prompt: "Help me plan my community's next meetup",
      intent: "plan",
      facts: facts({
        city: "Cairo",
        citySource: "profile",
        category: "coffee",
        managedCommunities: [
          {
            slug: "cairo-photography",
            name: "Cairo Photography",
            category: "photography",
            city: "Cairo",
            memberCount: 42,
          },
        ],
      }),
    });

    expect(reply.body).toContain("Cairo Photography");
    expect(reply.cards.map((card) => card.href)).toContain("/events/new?format=in_person&category=coffee&city=Cairo");
    expect(reply.cards.map((card) => card.href)).toContain("/tribes/cairo-photography/events/new");
  });

  it("does not claim the viewer manages nothing when that read failed", () => {
    const reply = buildLeafReply({
      prompt: "Help me plan my community's next meetup",
      intent: "plan",
      facts: facts({ managedCommunitiesFailed: true }),
    });

    expect(reply.body).toContain("could not read the communities you manage");
    expect(reply.body).not.toContain("You do not manage a community yet");
    expect(reply.cards.map((card) => card.href)).toContain("/tribes?membership=owned");
  });
});

describe("history migration detection", () => {
  it("treats a missing relation or function as 'not applied yet'", () => {
    expect(isLeafHistoryMissing({ code: "42P01" })).toBe(true);
    expect(isLeafHistoryMissing({ code: "PGRST202" })).toBe(true);
    expect(
      isLeafHistoryMissing({ message: 'relation "public.leaf_conversations" does not exist' }),
    ).toBe(true);
    expect(isLeafHistoryMissing({ code: "42501", message: "permission denied" })).toBe(false);
    expect(isLeafHistoryMissing(null)).toBe(false);
  });
});

describe("0047_leaf_assistant.sql", () => {
  const sql = readFileSync(
    new URL("../../supabase/migrations/0047_leaf_assistant.sql", import.meta.url),
    "utf8",
  );

  it("reserves the leaf route in the database as well as the app", () => {
    expect(RESERVED_USERNAMES.has("leaf")).toBe(true);
    const functionStart = sql.indexOf("create or replace function public.is_reserved_username");
    expect(functionStart).toBeGreaterThan(-1);
    expect(sql.slice(functionStart)).toContain("'leaf'");
  });

  it("enables RLS and gives the owner only a SELECT policy", () => {
    expect(sql).toContain("alter table public.leaf_conversations enable row level security");
    expect(sql).toContain("alter table public.leaf_messages enable row level security");
    expect(sql).toContain("create policy leaf_conversations_select_own");
    expect(sql).toContain("create policy leaf_messages_select_own");
    expect(sql).toContain("using (owner_id = auth.uid())");
    expect(sql).toContain("c.owner_id = auth.uid()");

    // No write policy anywhere: the policy section only ever says `for select`.
    const policyStart = sql.indexOf("create policy leaf_conversations_select_own");
    const policySection = sql.slice(policyStart, sql.indexOf("grant select on public.leaf_conversations"));
    expect(policySection).toContain("for select");
    expect(policySection).not.toContain("for insert");
    expect(policySection).not.toContain("for update");
    expect(policySection).not.toContain("for delete");
    expect(policySection).not.toContain("for all");
  });

  it("grants only SELECT from the tables", () => {
    expect(sql).toContain("grant select on public.leaf_conversations to authenticated");
    expect(sql).toContain("grant select on public.leaf_messages to authenticated");
    expect(sql).not.toContain("grant insert");
    expect(sql).not.toContain("grant update");
    expect(sql).not.toContain("grant delete");
  });

  it("writes the turn through one security definer function", () => {
    const start = sql.indexOf("create or replace function public.append_leaf_turn");
    expect(start).toBeGreaterThan(-1);
    const fn = sql.slice(start);

    expect(fn).toContain("security definer");
    expect(fn).toContain("set search_path = ''");
    expect(fn).toContain("v_caller uuid := auth.uid()");
    expect(fn).toContain("LEAF_CONVERSATION_NOT_FOUND");
    expect(fn).toContain("LEAF_RATE_LIMITED");
    expect(fn).toContain("LEAF_CONVERSATION_FULL");
    expect(fn).toContain("for update");
    expect(fn).not.toContain("p_owner_id");
  });

  it("only lets an authenticated caller execute the writer", () => {
    expect(sql).toContain(
      "revoke execute on function public.append_leaf_turn(uuid, text, text, text, jsonb)",
    );
    expect(sql).toContain(
      "grant execute on function public.append_leaf_turn(uuid, text, text, text, jsonb)",
    );
    expect(sql).toContain("to authenticated;");
  });
});
