import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  IRL_ACTIVITIES,
  IRL_FEATURED_ACTIVITY,
  IRL_FEATURED_BADGE,
  featuredIrlActivity,
  homeLineHeadline,
  liveLineCards,
  quickJoinAvailability,
  queueStatusCopy,
  resolveIrlCity,
  resolveOptionalIrlCity,
  waitingActivities,
  waitingCardCopy,
  waitingCopy,
} from "@/features/irl/rules";
import { SESSION_CATEGORY_VALUES } from "@/lib/constants";

/**
 * The home page's IRL discovery section: its SQL contract, the pure rules behind
 * its cards, and the order it renders in.
 *
 * These do not execute Postgres. `npm run db:validate` parses the migration and
 * nothing here runs a query, so they cannot prove RLS or the aggregate's
 * behaviour — they pin the statements the feature rests on, so an edit cannot
 * quietly drop the visibility filter or the caller exclusion while the comment
 * still reads as if it were there.
 */

const sql = readFileSync(
  new URL("../../supabase/migrations/0051_irl_discovery_counts.sql", import.meta.url),
  "utf8",
);

function section(heading: string, end: string): string {
  const start = sql.indexOf(heading);
  expect(start).toBeGreaterThan(-1);
  const stop = sql.indexOf(end, start);
  return sql.slice(start, stop === -1 ? undefined : stop);
}

const discoverable = () =>
  section(
    "create or replace function public.irl_discoverable_waiting_counts(",
    "comment on function public.irl_discoverable_waiting_counts",
  );

describe("0051: the count matches the people you can discover", () => {
  it("returns one aggregate per activity, never a member row", () => {
    const fn = discoverable();
    expect(fn).toContain("returns table (activity_category text, waiting_count integer)");
    expect(fn).toContain("count(*)::integer as waiting_count");
    expect(fn).toContain("group by e.activity_category");
    expect(fn).not.toMatch(/returns\s+table\s*\([^)]*(username|display_name|member_id)/i);
  });

  it("applies the same eligibility as irl_city_lines()", () => {
    const fn = discoverable();
    // Live only.
    expect(fn).toContain("e.status = 'waiting'");
    expect(fn).toContain("e.expires_at > now()");
    // Never the caller: their own place in line is shown as a state, not a person.
    expect(fn).toContain("e.user_id is distinct from auth.uid()");
    expect(fn).toContain("auth.uid() is not null");
    // The city is a filter, compared the same way 0049 compares it.
    expect(fn).toContain("lower(btrim(e.city)) = lower(btrim(p_city))");
    // A private profile is never counted, because it is never discoverable.
    expect(fn).toContain("p.profile_visibility in ('public', 'unlisted')");
    // A block in either direction removes the row, as everywhere else.
    expect(fn).toContain("not public.blocks_exist_between(auth.uid(), e.user_id)");
    // A queue row without a profile is not a discoverable person either.
    expect(fn).toContain("join public.profiles p on p.id = e.user_id");
  });

  it("is a definer read with an empty search_path", () => {
    const fn = discoverable();
    expect(fn).toContain("security definer");
    expect(fn).toContain("stable");
    expect(fn).toContain("set search_path = ''");
  });

  it("leaves EXECUTE with signed-in members only", () => {
    expect(sql).toContain(
      "revoke execute on function public.irl_discoverable_waiting_counts(text) from public, anon",
    );
    expect(sql).toContain(
      "grant execute on function public.irl_discoverable_waiting_counts(text) to authenticated",
    );
  });

  it("brings the two older counts onto the same filters", () => {
    const activity = section(
      "create or replace function public.irl_activity_waiting_counts(",
      "comment on function public.irl_activity_waiting_counts",
    );
    const day = section(
      "create or replace function public.irl_day_waiting_counts(",
      "comment on function public.irl_day_waiting_counts",
    );

    for (const fn of [activity, day]) {
      expect(fn).toContain("p.profile_visibility in ('public', 'unlisted')");
      expect(fn).toContain("not public.blocks_exist_between(auth.uid(), e.user_id)");
      expect(fn).toContain("e.user_id is distinct from auth.uid()");
      expect(fn).toContain("e.expires_at > now()");
    }
  });

  it("adds no table, no write and no policy change", () => {
    expect(sql).not.toMatch(/create\s+table/i);
    expect(sql).not.toMatch(/insert\s+into/i);
    expect(sql).not.toMatch(/update\s+public\./i);
    expect(sql).not.toMatch(/create\s+policy/i);
    expect(sql).not.toMatch(/disable\s+row\s+level\s+security/i);
    expect(sql).not.toMatch(/service_role/i);
  });
});

describe("featured plan", () => {
  it("is a real stored category the grid already draws", () => {
    const featured = featuredIrlActivity();
    expect(IRL_FEATURED_ACTIVITY).toBe("padel");
    expect(featured).not.toBeNull();
    expect(SESSION_CATEGORY_VALUES).toContain(featured!.value);
    expect(IRL_ACTIVITIES.map((activity) => activity.value)).toContain(featured!.value);
    // The shipped illustration is the only asset the card may name.
    expect(featured!.image).toBe("/img/padel.png");
  });

  it("shows the New spotlight badge from one product constant", () => {
    expect(IRL_FEATURED_BADGE).toBe("New");
    const source = readFileSync(
      new URL("../../src/features/irl/components/irl-discovery.tsx", import.meta.url),
      "utf8",
    );
    expect(source).toContain("{IRL_FEATURED_BADGE}");
    expect(source).not.toContain("Featured plan");
  });
});

describe("queueStatusCopy", () => {
  it("never invents a number when the count could not be read", () => {
    expect(queueStatusCopy(null)).toBe("Counts unavailable right now");
    expect(queueStatusCopy(null, true)).toBe("You're in the queue");
  });

  it("says the true thing at zero instead of hiding it", () => {
    expect(queueStatusCopy(0)).toBe("No one waiting yet — be first");
    expect(waitingCardCopy(0)).toBeNull();
  });

  it("uses the singular only for one", () => {
    expect(queueStatusCopy(1)).toBe("1 person waiting");
    expect(queueStatusCopy(7)).toBe("7 people waiting");
    expect(waitingCopy(1)).toBe("1 person waiting");
  });
});

describe("home line headline", () => {
  it("says the real count, singular only for one", () => {
    expect(homeLineHeadline(0)).toBe("No one in line yet");
    expect(homeLineHeadline(1)).toBe("1 person in line");
    expect(homeLineHeadline(8)).toBe("8 people in line");
  });

  it("never counts the viewer inside the aggregate", () => {
    // The database count excludes the caller, so own-line copy says "others".
    expect(homeLineHeadline(0, true)).toBe("You're first in line");
    expect(homeLineHeadline(1, true)).toBe("You and 1 other");
    expect(homeLineHeadline(4, true)).toBe("You and 4 others");
  });

  it("treats a failed or negative count as no one, not as a number", () => {
    expect(homeLineHeadline(-2)).toBe("No one in line yet");
    expect(homeLineHeadline(Number.NaN)).toBe("No one in line yet");
  });
});

describe("discovery counts rule", () => {  it("draws only real positive counts, and the viewer's own line at zero", () => {
    const rows = waitingActivities({ padel: 0, coffee: 3, games: -1 }, null);
    expect(rows.map((row) => row.value)).toEqual(["coffee"]);

    const mine = waitingActivities({ coffee: 2 }, "padel");
    expect(mine[0]).toEqual({ value: "padel", label: "Play padel", count: 0, isMine: true });
  });

  it("never repeats the spotlighted plan in a second list", () => {
    // The card is the only place padel is drawn on the home page.
    const source = readFileSync(
      new URL("../../src/features/irl/components/irl-discovery.tsx", import.meta.url),
      "utf8",
    );
    expect(source).not.toContain("People waiting");
    expect(source).not.toContain("waitingActivities");
  });
});

describe("resolveOptionalIrlCity", () => {
  it("answers null when nothing names a city", () => {
    // The home page must not silently treat the first supported city as "yours".
    expect(resolveOptionalIrlCity({})).toBeNull();
    expect(resolveOptionalIrlCity({ requested: "atlantis", profileCity: "Nowhere" })).toBeNull();
  });

  it("keeps the hub's precedence: request, cookie, line, profile", () => {
    expect(
      resolveOptionalIrlCity({
        requested: "cairo",
        cookieCity: "alexandria",
        lineCity: "alexandria",
        profileCity: "Alexandria",
      })?.value,
    ).toBe("cairo");
    expect(
      resolveOptionalIrlCity({ cookieCity: "cairo", lineCity: "alexandria" })?.value,
    ).toBe("cairo");
    expect(resolveOptionalIrlCity({ lineCity: "cairo", profileCity: "Alexandria" })?.value).toBe(
      "cairo",
    );
    // The profile is free text: a known alias still resolves.
    expect(resolveOptionalIrlCity({ profileCity: "Giza" })?.value).toBe("cairo");
  });

  it("ignores an unknown requested city rather than displaying it", () => {
    expect(resolveOptionalIrlCity({ requested: "atlantis", profileCity: "Alexandria" })?.value).toBe(
      "alexandria",
    );
  });

  it("leaves resolveIrlCity's fallback intact", () => {
    expect(resolveIrlCity({}).value).toBe("alexandria");
  });
});

describe("feed placement", () => {
  const page = readFileSync(
    new URL("../../src/app/(platform)/feed/page.tsx", import.meta.url),
    "utf8",
  );

  it("orders the page: composer → filters → IRL lines → Meetups → feed", () => {
    const composer = page.indexOf("<PostComposer");
    const filters = page.indexOf("<FeedFilters");
    const irl = page.indexOf("<HomeIrlLines");
    const meetups = page.indexOf("<MeetupSection");
    const feed = page.indexOf("<FeedStream");

    expect(composer).toBeGreaterThan(-1);
    expect(filters).toBeGreaterThan(composer);
    expect(irl).toBeGreaterThan(filters);
    expect(meetups).toBeGreaterThan(irl);
    expect(feed).toBeGreaterThan(meetups);
  });

  it("mounts the IRL queue rail on the feed", () => {
    // Home answers "is anybody doing something near me?" with the real queues,
    // and the section above the posts is that answer.
    expect(page).toContain("<HomeIrlLines");
    const section = readFileSync(
      new URL("../../src/features/irl/components/home-irl-lines.tsx", import.meta.url),
      "utf8",
    );
    expect(section).toContain("getDiscoverableWaitingCounts");
    expect(section).toContain("getMyLine");
    expect(section).toContain("<IrlDiscovery");
  });

  it("reuses the shared live refresh instead of adding a second poller", () => {
    expect(page).toContain("<MeetupsLiveRefresh />");
    expect(page.match(/MeetupsLiveRefresh/g)?.length).toBe(2); // import + render
  });

  it("does not add a second queue read", () => {
    expect(page).not.toContain("getIrlFeedLines");
    expect(page).not.toContain("IrlLineFeedCard");
  });
});

describe("one-tap Interested", () => {
  const alexandria = resolveIrlCity({ requested: "alexandria" });

  it("writes the broadest true availability when nothing is saved", () => {
    expect(quickJoinAvailability(alexandria)).toEqual({
      days: ["weekday", "weekend"],
      times: [],
      areas: alexandria.areas.map((area) => area.value),
    });
  });

  it("keeps the member's own answers, so one tap cannot rewrite them", () => {
    expect(
      quickJoinAvailability(alexandria, {
        days: ["weekend"],
        times: ["evening"],
        areas: ["smouha"],
      }),
    ).toEqual({ days: ["weekend"], times: ["evening"], areas: ["smouha"] });
  });

  it("drops areas from another city instead of writing a value it rejects", () => {
    const cairo = resolveIrlCity({ requested: "cairo" });
    const availability = quickJoinAvailability(cairo, {
      days: ["weekday"],
      times: [],
      areas: ["smouha", cairo.areas[0].value],
    });

    expect(availability.areas).toContain(cairo.areas[0].value);
    expect(availability.areas).not.toContain("smouha");
    expect(availability.days).toEqual(["weekday"]);
  });

  it("never writes an unknown day or time from a stale row", () => {
    const availability = quickJoinAvailability(alexandria, {
      days: ["someday"],
      times: ["midnight"],
      areas: ["downtown"],
    });

    expect(availability.days).toEqual(["weekday", "weekend"]);
    expect(availability.times).toEqual([]);
    expect(availability.areas).toEqual(["downtown"]);
  });

  it("stays on the page and reports the real outcome", () => {
    const actions = readFileSync(
      new URL("../../src/features/irl/actions.ts", import.meta.url),
      "utf8",
    );
    const quickJoin = actions.slice(
      actions.indexOf("export async function joinIrlLineQuickAction"),
      actions.indexOf("* Leave the line and forget the plan."),
    );

    // A tap must not navigate to a picker: it returns a state the card draws.
    expect(quickJoin).not.toContain("redirect(");
    expect(quickJoin).toContain('revalidatePath("/feed")');
    expect(quickJoin).toContain("quickJoinAvailability(");
    // The row is still written as the caller, through the same queue table.
    expect(quickJoin).toContain("user_id: userId");
    expect(quickJoin).toContain('{ onConflict: "user_id" }');
  });

  it("renders Interested and Going, and no dead join link", () => {
    const card = readFileSync(
      new URL("../../src/features/irl/components/irl-discovery.tsx", import.meta.url),
      "utf8",
    );
    const controls = readFileSync(
      new URL("../../src/features/irl/components/irl-interest-actions.tsx", import.meta.url),
      "utf8",
    );

    expect(card).toContain("<IrlInterestActions");
    expect(card).not.toContain("Join queue");
    expect(controls).toContain("Interested");
    expect(controls).toContain("Going");
    expect(controls).toContain("joinIrlLineQuickAction");
    // Pressing Interested again must not cancel the place it just took.
    expect(controls).not.toContain("leaveIrlLineInlineAction");
    expect(controls).not.toContain("delete");
  });
});

describe("live line cards", () => {
  it("draws every live queue, not one spotlighted plan", () => {
    const rows = liveLineCards({ padel: 2, coffee: 5, games: 1 });

    expect(rows.map((row) => row.value)).toEqual(["coffee", "padel", "games"]);
  });

  it("puts the plan with real demand first", () => {
    const rows = liveLineCards({ coffee: 1, padel: 9, games: 4 });

    expect(rows.map((row) => row.value)).toEqual(["padel", "games", "coffee"]);
    expect(rows.map((row) => row.count)).toEqual([9, 4, 1]);
  });

  it("pins the viewer's own line above the busier plans", () => {
    const rows = liveLineCards({ padel: 9, coffee: 2, games: 0 }, "games");

    expect(rows[0]).toEqual({ value: "games", label: "Play board games", count: 0, isMine: true });
    expect(rows.map((row) => row.value)).toEqual(["games", "padel", "coffee"]);
  });

  it("does not let a failed count invent a queue", () => {
    expect(liveLineCards({ coffee: -1, padel: Number.NaN })).toEqual([]);
  });
});

describe("discovery card routing", () => {
  const source = readFileSync(
    new URL("../../src/features/irl/components/irl-discovery.tsx", import.meta.url),
    "utf8",
  );

  it("hands the card's city and activity to the real actions", () => {
    const controls = readFileSync(
      new URL("../../src/features/irl/components/irl-interest-actions.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("city={city.value}");
    expect(source).toContain("activity={row.value}");
    expect(controls).toContain("irlActivityHref(city, activity)");
  });

  it("is one line card, with no waiting list or second person rail", () => {
    expect(source).not.toContain("People waiting");
    expect(source).not.toContain("In line right now");
    expect(source).not.toContain("IrlLineFeedCard");
  });
});

describe("IRL lines rail", () => {
  const card = readFileSync(
    new URL("../../src/features/irl/components/irl-discovery.tsx", import.meta.url),
    "utf8",
  );
  const carousel = readFileSync(
    new URL("../../src/features/irl/components/line-carousel.tsx", import.meta.url),
    "utf8",
  );

  it("puts the lines side by side in one rail", () => {
    expect(card).toContain("<LineCarousel");
    expect(card).toContain("rows.map((row)");
    // One card per line, never a wrapped grid of unrelated boxes. The width is
    // a share of the rail so a phone always shows the next card peeking, and a
    // cap so a wide phone does not draw one card edge to edge.
    expect(card).toContain("w-[80vw] max-w-[19rem] shrink-0 snap-start");
    expect(carousel).toContain("snap-x snap-mandatory");
    expect(carousel).toContain("overflow-x-auto");
    // A swipe that reaches the end must not chain to the page and reveal the
    // body beside the layout.
    expect(carousel).toContain("overscroll-x-contain");
  });

  it("draws no wrapper or heading around the cards", () => {
    // The Meetups section already owns the title; a second frame here would be
    // chrome around the same idea.
    expect(card).not.toContain("IRL lines</");
    expect(card).not.toContain("Most-waited plans first");
    expect(card).not.toContain(">Open IRL<");
    expect(card).not.toContain("<section");
    expect(card).not.toContain("aria-labelledby");
  });

  it("offers a real button to move right, and back again", () => {
    expect(carousel).toContain('aria-label="Next IRL lines"');
    expect(carousel).toContain('aria-label="Previous IRL lines"');
    expect(carousel).toContain("scrollBy({");
    // Arrows appear only while there is somewhere to go.
    expect(carousel).toContain("edges.atEnd");
    expect(carousel).toContain("edges.atStart");
  });

  it("keeps each line's card self-contained", () => {
    // Plan, its visual, the real count and both actions live inside the card,
    // not in a shared footer that could look like it belongs to another line.
    const cardMarkup = card.slice(card.indexOf("rows.map((row)"), card.indexOf("</LineCarousel>"));

    expect(cardMarkup).toContain('<ActivityVisual value={row.value} size="card"');
    expect(cardMarkup).toContain("homeLineHeadline(row.count, row.isMine)");
    expect(cardMarkup).toContain("<IrlInterestActions");
    expect(cardMarkup).toContain("activity={row.value}");
  });
});
