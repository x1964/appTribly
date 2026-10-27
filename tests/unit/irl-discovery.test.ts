import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  IRL_ACTIVITIES,
  IRL_FEATURED_ACTIVITY,
  IRL_FEATURED_BADGE,
  featuredIrlActivity,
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

describe("discovery counts rule", () => {
  it("draws only real positive counts, and the viewer's own line at zero", () => {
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

describe("home page placement", () => {
  const page = readFileSync(
    new URL("../../src/app/(platform)/feed/page.tsx", import.meta.url),
    "utf8",
  );

  it("orders the page: composer → filters → Meetups (IRL box) → feed", () => {
    const composer = page.indexOf("<PostComposer");
    const filters = page.indexOf("<FeedFilters");
    const meetups = page.indexOf("<MeetupSection");
    const discovery = page.indexOf("<IrlDiscovery");
    const feed = page.indexOf("<FeedStream");

    expect(composer).toBeGreaterThan(-1);
    expect(filters).toBeGreaterThan(composer);
    expect(meetups).toBeGreaterThan(filters);
    // The IRL box is the Meetups section's lead, not a block above the composer.
    expect(discovery).toBeGreaterThan(meetups);
    expect(feed).toBeGreaterThan(discovery);
  });

  it("renders the IRL box exactly once", () => {
    expect(page.match(/<IrlDiscovery\b/g)?.length).toBe(1);
  });

  it("reuses the shared live refresh instead of adding a second poller", () => {
    expect(page).toContain("<MeetupsLiveRefresh />");
    expect(page.match(/MeetupsLiveRefresh/g)?.length).toBe(2); // import + render
  });

  it("does not add a second queue read", () => {
    // The compact box needs only the aggregate and the viewer's own line.
    expect(page).not.toContain("getIrlFeedLines");
    expect(page).not.toContain("IrlLineFeedCard");
  });
});

describe("discovery card routing", () => {
  const source = readFileSync(
    new URL("../../src/features/irl/components/irl-discovery.tsx", import.meta.url),
    "utf8",
  );

  it("opens the activity named on each card, not the spotlighted one", () => {
    expect(source).toContain("irlActivityHref(city.value, featured.value)");
  });

  it("is one line card, with no waiting list or second person rail", () => {
    expect(source).not.toContain("People waiting");
    expect(source).not.toContain("In line right now");
    expect(source).not.toContain("IrlLineFeedCard");
  });
});
