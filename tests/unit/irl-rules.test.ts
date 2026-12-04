import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ACTIVITY_CARD_STATE_LABELS,
  IRL_ACTIVITIES,
  activityCardState,
  activityMeta,
  areaLabel,
  areaLabels,
  blobPosition,
  blobTone,
  cityAreaValues,
  cityLabel,
  dayCountCopy,
  dayLabel,
  daysSummary,
  findIrlActivity,
  findIrlCity,
  isIrlActivity,
  isIrlCityValue,
  isIrlDay,
  isIrlTime,
  isGatedIrlActivity,
  IRL_GATED_ACTIVITIES,
  IRL_OUTINGS_REQUIRED,
  irlActivityUnlocked,
  irlGateMessage,
  lineSummary,
  matchIrlCity,
  matchReason,
  meetupCopy,
  outingProgress,
  outingProgressCopy,
  resolveIrlCity,
  timeLabel,
  timesSummary,
  waitingActivities,
  waitingCardCopy,
  waitingCopy,
} from "@/features/irl/rules";
import {
  irlActivityHref,
  irlCityHref,
  irlCityStepHref,
  irlLineHref,
  irlStepHref,
  parseIrlStep,
} from "@/features/irl/filters";
import { irlLineSchema } from "@/features/irl/schemas";
import {
  IRL_CITIES,
  IRL_MAX_AREAS,
  SESSION_CATEGORY_VALUES,
} from "@/lib/constants";

const ALEXANDRIA = "alexandria";
const CAIRO = "cairo";

function lineInput(overrides: Record<string, unknown> = {}) {
  return {
    city: ALEXANDRIA,
    activity: "coffee",
    days: ["weekday"],
    times: [] as string[],
    areas: ["downtown"],
    ...overrides,
  };
}

describe("IRL activities", () => {
  it("draws only stored session categories, exactly once each", () => {
    const drawn = IRL_ACTIVITIES.map((activity) => activity.value);
    // The grid is deliberately shorter than the full vocabulary: the remaining
    // categories still have their own activity screen. What must never happen is
    // a card for a value the database would reject, or the same plan twice.
    for (const value of drawn) {
      expect(SESSION_CATEGORY_VALUES).toContain(value);
    }
    expect(new Set(drawn).size).toBe(drawn.length);
    expect(drawn).toEqual([
      "outdoors",
      "padel",
      "coffee",
      "games",
      "coworking",
      "movie-night",
      "reading",
      "dance",
      "music",
      "trivia",
    ]);
  });

  it("keeps every category — grid or off-grid — in the SQL constraint", () => {
    const sql = readFileSync(
      fileURLToPath(
        new URL("../../supabase/migrations/0030_irl_activity_categories.sql", import.meta.url),
      ),
      "utf8",
    );

    for (const category of SESSION_CATEGORY_VALUES) {
      expect(sql).toContain(`'${category}'`);
    }
  });

  it("uses only shipped illustrations and keeps a glyph for every card", () => {
    const illustrated = IRL_ACTIVITIES.filter((activity) => activity.image);
    expect(illustrated.map((activity) => activity.value)).toEqual([
      "outdoors",
      "padel",
      "coffee",
      "games",
    ]);
    for (const activity of IRL_ACTIVITIES) {
      if (activity.image) expect(activity.image.startsWith("/img/")).toBe(true);
      expect(activity.label.trim().length).toBeGreaterThan(0);
      expect(activity.emoji.length).toBeGreaterThan(0);
      expect(findIrlActivity(activity.value)?.label).toBe(activity.label);
    }
  });

  it("keeps every card labelled with an emoji", () => {
    for (const activity of IRL_ACTIVITIES) {
      expect(activity.label.trim().length).toBeGreaterThan(0);
      expect(activity.emoji.length).toBeGreaterThan(0);
    }
  });

  it("gives every activity a sentence of its own", () => {
    const blurbs = new Set<string>();
    for (const activity of IRL_ACTIVITIES) {
      expect(activity.blurb.trim().length).toBeGreaterThan(0);
      expect(activity.blurb.endsWith(".")).toBe(true);
      blurbs.add(activity.blurb);
    }
    expect(blurbs.size).toBe(IRL_ACTIVITIES.length);
  });

  it("names the card state without guessing when a count failed", () => {
    expect(activityCardState({ isMine: true, meetups: 3 })).toBe("in-line");
    expect(activityCardState({ isMine: true, meetups: null })).toBe("in-line");
    expect(activityCardState({ isMine: false, meetups: 2 })).toBe("meetup");
    expect(activityCardState({ isMine: false, meetups: 0 })).toBe("queue");
    expect(activityCardState({ isMine: false, meetups: null })).toBe("unknown");
    expect(ACTIVITY_CARD_STATE_LABELS["in-line"]).toBe("You're in line");
    expect(ACTIVITY_CARD_STATE_LABELS.unknown).toBe("Counts unavailable");
  });

  it("states a meetup count, or its absence, without inventing one", () => {
    expect(meetupCopy(null)).toBe("Meetup list unavailable right now");
    expect(meetupCopy(0)).toBe("No meetup scheduled yet");
    expect(meetupCopy(1)).toBe("1 meetup scheduled");
    expect(meetupCopy(4)).toBe("4 meetups scheduled");
  });

  it("recognises stored categories and falls back for anything else", () => {
    expect(isIrlActivity("coffee")).toBe(true);
    expect(isIrlActivity("trivia")).toBe(true);
    expect(isIrlActivity("not-a-category")).toBe(false);
    expect(activityMeta("coffee")).toMatchObject({ label: "Have coffee", emoji: "☕" });
    expect(activityMeta("coffee").blurb.length).toBeGreaterThan(0);
    // A category that is valid but not on the grid still reads as its real plan.
    expect(activityMeta("study")).toMatchObject({ label: "Study session", emoji: "📖" });
    expect(activityMeta("study").blurb.length).toBeGreaterThan(0);
    expect(activityMeta("not-a-category")).toMatchObject({
      label: "Something together",
      emoji: "✨",
    });
    expect(activityMeta("not-a-category").blurb.length).toBeGreaterThan(0);
  });
});

describe("IRL cities and areas", () => {
  it("finds a configured city and rejects an invented one", () => {
    expect(findIrlCity(ALEXANDRIA)?.label).toBe("Alexandria");
    expect(findIrlCity("atlantis")).toBeNull();
    expect(isIrlCityValue(CAIRO)).toBe(true);
    expect(isIrlCityValue("atlantis")).toBe(false);
  });

  it("opens on the requested city, then the line, then the profile area", () => {
    expect(
      resolveIrlCity({ requested: CAIRO, lineCity: ALEXANDRIA, profileCity: "Alexandria" }).value,
    ).toBe(CAIRO);

    expect(
      resolveIrlCity({ requested: "atlantis", lineCity: CAIRO, profileCity: "Alexandria" }).value,
    ).toBe(CAIRO);

    expect(
      resolveIrlCity({ requested: null, lineCity: null, profileCity: "Alexandria, Egypt" }).value,
    ).toBe(ALEXANDRIA);
    expect(resolveIrlCity({ profileCity: "cairo" }).value).toBe(CAIRO);
  });

  it("lets an explicit link beat the remembered city, and the cookie beat the line", () => {
    expect(
      resolveIrlCity({
        requested: ALEXANDRIA,
        cookieCity: CAIRO,
        lineCity: CAIRO,
        profileCity: "Cairo",
      }).value,
    ).toBe(ALEXANDRIA);

    expect(
      resolveIrlCity({
        requested: null,
        cookieCity: ALEXANDRIA,
        lineCity: CAIRO,
        profileCity: "Cairo",
      }).value,
    ).toBe(ALEXANDRIA);

    // A stale or hand-edited cookie is not a city, so it is ignored rather than
    // opening an empty grid.
    expect(
      resolveIrlCity({ cookieCity: "atlantis", lineCity: CAIRO, profileCity: null }).value,
    ).toBe(CAIRO);
  });

  it("recognises a profile area under another name, including Giza", () => {
    expect(matchIrlCity("Giza")?.value).toBe("giza");
    expect(matchIrlCity("Giza, Egypt")?.value).toBe("giza");
    expect(matchIrlCity("6th of October City")?.value).toBe("giza");
    expect(matchIrlCity("Alexandria, Egypt")?.value).toBe(ALEXANDRIA);
    expect(matchIrlCity("  cairo  ")?.value).toBe(CAIRO);
    expect(matchIrlCity("Nowhere")).toBeNull();
    expect(matchIrlCity(null)).toBeNull();
  });

  it("never fails to pick a city, so a stale filter opens the hub", () => {
    expect(resolveIrlCity({ requested: "atlantis", profileCity: "Nowhere" }).value).toBe(
      IRL_CITIES[0].value,
    );
    expect(resolveIrlCity({}).value).toBe(IRL_CITIES[0].value);
  });

  it("labels stored areas and title-cases an unknown value", () => {
    expect(areaLabel(ALEXANDRIA, "stanley-gleem")).toBe("Stanley & Gleem");
    expect(areaLabel(ALEXANDRIA, "not-listed")).toBe("Not Listed");
    expect(areaLabels(CAIRO, ["zamalek", "maadi"])).toEqual(["Zamalek", "Maadi"]);
  });

  it("falls back to a neutral city label rather than inventing one", () => {
    expect(cityLabel(CAIRO)).toBe("Cairo");
    expect(cityLabel(null)).toBe("your city");
    expect(cityLabel("atlantis")).toBe("your city");
  });

  it("lists exactly the configured areas for a city", () => {
    for (const city of IRL_CITIES) {
      expect(cityAreaValues(city.value)).toEqual(city.areas.map((area) => area.value));
    }
    expect(cityAreaValues("atlantis")).toEqual([]);
  });

  it("recognises only the stored day and time values", () => {
    expect(isIrlDay("weekday")).toBe(true);
    expect(isIrlDay("someday")).toBe(false);
    expect(isIrlTime("evening")).toBe(true);
    expect(isIrlTime("midnight")).toBe(false);
    expect(dayLabel("weekend")).toBe("Weekend");
    expect(timeLabel("morning")).toBe("Morning");
  });
});

describe("IRL copy", () => {
  it("distinguishes a failed count from a real zero", () => {
    expect(waitingCopy(null)).toBe("Counts unavailable right now");
    expect(waitingCopy(0)).toBe("No one waiting yet — be first");
    expect(waitingCopy(1)).toBe("1 person waiting");
    expect(waitingCopy(7)).toBe("7 people waiting");
    expect(dayCountCopy(null)).toBe("—");
    expect(dayCountCopy(0)).toBe("Nobody yet");
    expect(dayCountCopy(1)).toBe("1 person");
    expect(dayCountCopy(4)).toBe("4 people");
  });

  it("draws no caption under a card nobody is waiting for", () => {
    expect(waitingCardCopy(null)).toBeNull();
    expect(waitingCardCopy(0)).toBeNull();
    expect(waitingCardCopy(1)).toBe("1 person waiting");
    expect(waitingCardCopy(6)).toBe("6 people waiting");
  });

  it("draws only the plans with real people waiting, in grid order", () => {
    expect(
      waitingActivities({ coworking: 1, coffee: 3, games: 0, dance: -2 }).map((row) => [
        row.value,
        row.count,
      ]),
    ).toEqual([
      ["coffee", 3],
      ["coworking", 1],
    ]);
  });

  it("keeps the viewer's own plan first, even when nobody else is waiting", () => {
    const rows = waitingActivities({ coffee: 2, coworking: 1 }, "coworking");
    expect(rows[0]).toMatchObject({ value: "coworking", count: 1, isMine: true });

    const alone = waitingActivities({}, "study");
    expect(alone).toEqual([
      { value: "study", label: "Study session", count: 0, isMine: true },
    ]);
  });

  it("keeps categories that are not on the grid after it, by label", () => {
    expect(
      waitingActivities({ wellness: 2, coffee: 1, study: 1 }).map((row) => row.value),
    ).toEqual(["coffee", "study", "wellness"]);
  });

  it("distinguishes a failed match read from no matches", () => {
    expect(lineSummary(null)).toBe("We could not check the line just now.");
    expect(lineSummary(0)).toBe("You are the first one waiting for this plan.");
    expect(lineSummary(1)).toBe("One person is free in the same area.");
    expect(lineSummary(3)).toBe("3 people are free in the same areas.");
  });

  it("summarises the days the member actually picked", () => {
    expect(daysSummary(["weekday"])).toBe("Weekdays");
    expect(daysSummary(["weekend"])).toBe("Weekends");
    expect(daysSummary(["weekend", "weekday"])).toBe("Weekdays and weekends");
    expect(daysSummary([])).toBe("Any day");
  });

  it("treats no chosen time as any time of day", () => {
    expect(timesSummary([])).toBe("Any time of day");
    expect(timesSummary(["evening"])).toBe("Evening");
    expect(timesSummary(["morning", "evening"])).toBe("Morning and Evening");
    expect(timesSummary(["morning", "afternoon", "evening"])).toBe(
      "Morning, Afternoon and Evening",
    );
    expect(timesSummary(["unknown"])).toBe("Any time of day");
  });

  it("explains a match using only the overlap it was given", () => {
    expect(matchReason(ALEXANDRIA, ["downtown"], ["weekday"])).toBe("Downtown · weekdays");
    expect(matchReason(ALEXANDRIA, ["downtown", "smouha"], ["weekend"])).toBe(
      "Downtown or Smouha · weekends",
    );
    expect(matchReason(ALEXANDRIA, [], [])).toBe("your area · any day");
  });
});

describe("IRL waiting-screen geometry", () => {
  const ids = ["member-1", "member-2", "a-very-long-member-identifier", "x", ""];

  it("keeps every disc inside the safe band", () => {
    for (const id of ids) {
      for (let index = 0; index < 20; index += 1) {
        const position = blobPosition(id, index);
        expect(position.top).toBeGreaterThanOrEqual(10);
        expect(position.top).toBeLessThanOrEqual(82);
        expect(position.left).toBeGreaterThanOrEqual(5);
        expect(position.left).toBeLessThanOrEqual(92);
      }
    }
  });

  it("is deterministic, so a refresh does not move people around", () => {
    expect(blobPosition("member-1", 3)).toEqual(blobPosition("member-1", 3));
    expect(blobTone("member-1")).toBe(blobTone("member-1"));
  });

  it("gives every member a stable tone from the palette", () => {
    for (const id of ids) {
      expect(["lime", "orange", "violet", "sky"]).toContain(blobTone(id));
    }
  });
});

describe("IRL step state", () => {
  it("keeps only known days and times, without duplicates", () => {
    expect(
      parseIrlStep({
        days: ["weekday", "weekday", "someday"],
        times: ["evening", "midnight", "evening"],
      }),
    ).toEqual({ days: ["weekday"], times: ["evening"] });
  });

  it("accepts comma-separated values and enforces the per-step caps", () => {
    expect(parseIrlStep({ days: "weekend,weekday", times: "morning,afternoon,evening" })).toEqual({
      days: ["weekend", "weekday"],
      times: ["morning", "afternoon", "evening"],
    });
    expect(parseIrlStep({ days: ["weekday", "weekend", "weekday"] }).days).toHaveLength(2);
  });

  it("treats missing or empty params as no preference", () => {
    expect(parseIrlStep({})).toEqual({ days: [], times: [] });
    expect(parseIrlStep({ days: "", times: [] })).toEqual({ days: [], times: [] });
  });

  it("builds shareable step links and omits empty preferences", () => {
    expect(irlStepHref(ALEXANDRIA, "coffee", "when")).toBe(
      "/irl/meetups/coffee/when?city=alexandria",
    );
    const href = irlStepHref(
      ALEXANDRIA,
      "coffee",
      "where",
      { days: ["weekday", "weekend"], times: ["evening"] },
    );
    const url = new URL(href, "https://tribly.test");
    expect(url.pathname).toBe("/irl/meetups/coffee/where");
    expect(url.searchParams.get("city")).toBe("alexandria");
    expect(url.searchParams.get("days")).toBe("weekday,weekend");
    expect(url.searchParams.get("times")).toBe("evening");
  });

  it("encodes values and exposes the city, activity and line entry points", () => {
    expect(irlCityHref("new york")).toBe("/irl?city=new%20york");
    expect(irlCityHref()).toBe("/irl");
    expect(irlCityStepHref("cairo")).toBe("/irl/meetups/city?city=cairo");
    expect(irlCityStepHref()).toBe("/irl/meetups/city");
    expect(irlActivityHref(ALEXANDRIA, "coffee")).toBe(
      "/irl/meetups/coffee?city=alexandria",
    );
    expect(irlActivityHref("new york", "games")).toBe(
      "/irl/meetups/games?city=new%20york",
    );
    expect(irlLineHref()).toBe("/irl/meetups/line");
  });

  it("opens the city filter on the hub and keeps the line flow in one folder", () => {
    // `/irl` is the hub; the journey still lives under `/irl/meetups`, so a
    // shared step link can only ever point at a screen that exists.
    expect(new URL(irlCityHref(ALEXANDRIA), "https://tribly.test").pathname).toBe("/irl");

    for (const href of [
      irlCityStepHref(ALEXANDRIA),
      irlActivityHref(ALEXANDRIA, "coffee"),
      irlStepHref(ALEXANDRIA, "coffee", "when"),
      irlStepHref(ALEXANDRIA, "coffee", "time"),
      irlStepHref(ALEXANDRIA, "coffee", "where"),
      irlLineHref(),
    ]) {
      expect(new URL(href, "https://tribly.test").pathname.startsWith("/irl/meetups")).toBe(
        true,
      );
    }
  });
});

describe("irlLineSchema", () => {
  it("accepts a real plan and defaults the optional time to none", () => {
    const parsed = irlLineSchema.safeParse(lineInput());
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.times).toEqual([]);
  });

  it("accepts both days and several real areas", () => {
    const parsed = irlLineSchema.safeParse(
      lineInput({
        days: ["weekday", "weekend"],
        times: ["morning", "evening"],
        areas: ["downtown", "smouha"],
      }),
    );
    expect(parsed.success).toBe(true);
  });

  it("rejects a city or activity the product does not know", () => {
    expect(irlLineSchema.safeParse(lineInput({ city: "atlantis" })).success).toBe(false);
    expect(irlLineSchema.safeParse(lineInput({ activity: "skydiving" })).success).toBe(false);
  });

  it("requires at least one day and at most two", () => {
    expect(irlLineSchema.safeParse(lineInput({ days: [] })).success).toBe(false);
    expect(
      irlLineSchema.safeParse(lineInput({ days: ["weekday", "weekend", "weekday"] })).success,
    ).toBe(false);
  });

  it("requires at least one area and caps the list", () => {
    expect(irlLineSchema.safeParse(lineInput({ areas: [] })).success).toBe(false);
    expect(
      irlLineSchema.safeParse(
        lineInput({
          areas: Array.from({ length: IRL_MAX_AREAS + 1 }, (_, index) => `area-${index}`),
        }),
      ).success,
    ).toBe(false);
  });

  it("rejects an area that is real but belongs to another city", () => {
    expect(irlLineSchema.safeParse(lineInput({ areas: ["zamalek"] })).success).toBe(false);
    expect(
      irlLineSchema.safeParse(lineInput({ city: CAIRO, areas: ["zamalek"] })).success,
    ).toBe(true);
  });

  it("rejects blank areas and more than three times", () => {
    expect(irlLineSchema.safeParse(lineInput({ areas: ["   "] })).success).toBe(false);
    expect(
      irlLineSchema.safeParse(lineInput({ times: ["morning", "afternoon", "evening", "morning"] }))
        .success,
    ).toBe(false);
  });
});

describe("the outing gate", () => {
  it("gates exactly the last four grid plans", () => {
    expect(IRL_GATED_ACTIVITIES).toEqual(["reading", "dance", "music", "trivia"]);
    for (const activity of IRL_ACTIVITIES) {
      expect(isGatedIrlActivity(activity.value)).toBe(
        IRL_GATED_ACTIVITIES.includes(
          activity.value as (typeof IRL_GATED_ACTIVITIES)[number],
        ),
      );
    }
    // The gate is a product decision on real categories: every gated value is
    // still a stored session category the database accepts.
    for (const value of IRL_GATED_ACTIVITIES) {
      expect(SESSION_CATEGORY_VALUES).toContain(value);
    }
  });

  it("unlocks only at the required count, and a failed read never unlocks", () => {
    expect(irlActivityUnlocked(null)).toBe(false);
    expect(irlActivityUnlocked(0)).toBe(false);
    expect(irlActivityUnlocked(IRL_OUTINGS_REQUIRED - 1)).toBe(false);
    expect(irlActivityUnlocked(IRL_OUTINGS_REQUIRED)).toBe(true);
    expect(irlActivityUnlocked(IRL_OUTINGS_REQUIRED + 4)).toBe(true);
  });

  it("reports honest progress, clamped and never negative", () => {
    expect(outingProgress(null)).toEqual({ done: 0, remaining: IRL_OUTINGS_REQUIRED });
    expect(outingProgress(0)).toEqual({ done: 0, remaining: IRL_OUTINGS_REQUIRED });
    expect(outingProgress(1)).toEqual({ done: 1, remaining: 2 });
    expect(outingProgress(99)).toEqual({ done: IRL_OUTINGS_REQUIRED, remaining: 0 });
    expect(outingProgress(-3)).toEqual({ done: 0, remaining: IRL_OUTINGS_REQUIRED });
  });

  it("words the locked card and the locked screen without inventing counts", () => {
    expect(outingProgressCopy(null)).toBe(
      `Unlocks after ${IRL_OUTINGS_REQUIRED} real meetups`,
    );
    expect(outingProgressCopy(0)).toBe(`Unlocks after ${IRL_OUTINGS_REQUIRED} real meetups`);
    expect(outingProgressCopy(1)).toBe("2 outings to unlock");
    expect(outingProgressCopy(2)).toBe("1 outing to unlock");
    expect(outingProgressCopy(3)).toBe("Unlocked");

    expect(irlGateMessage(null)).toContain("could not check");
    expect(irlGateMessage(0)).toContain(`${IRL_OUTINGS_REQUIRED} real meetups`);
    expect(irlGateMessage(1)).toContain("2 more to go");
    expect(irlGateMessage(2)).toContain("one more real meetup");
  });
});
