import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  INTEREST_GROUPS,
  INTEREST_OPTIONS,
  LEGACY_INTEREST_LABELS,
  interestOptionsByGroup,
} from "@/lib/constants";
import { interestLabel } from "@/lib/labels";
import { interestsSchema } from "@/features/profiles/schemas";

/**
 * The completeness guard for the interest catalogue.
 *
 * `INTEREST_OPTIONS` is the authoritative selectable list: onboarding, the
 * account editor, discovery filters and the SQL `profiles_interests_valid`
 * constraint are all built from it. This test pins the *whole* catalogue — every
 * label and every emoji — so a future edit cannot quietly rename an interest, drop
 * one, or leave a value that the database would reject. It also checks that every
 * value still stored from an earlier catalogue keeps a readable label.
 *
 * The expected list is written out in full on purpose: if it lived in
 * `constants.ts` the test would only be comparing the catalogue with itself.
 */

/** `[stored slug, displayed label, displayed emoji]`, in catalogue order. */
const EXPECTED_CATALOGUE: ReadonlyArray<readonly [string, string, string]> = [
  ["art", "Art", "🎨"],
  ["painting", "Painting", "🎨"],
  ["sketching", "Sketching", "✏️"],
  ["drawing", "Drawing", "🖍️"],
  ["graphic_design", "Graphic Design", "🎨"],
  ["creativity", "Creativity", "🎨"],
  ["calligraphy", "Calligraphy", "✒️"],
  ["origami", "Origami", "🎎"],
  ["photography", "Photography", "📸"],
  ["crafts", "Crafts", "🧶"],
  ["knitting", "Knitting", "🧶"],
  ["woodworking", "Woodworking", "🪵"],
  ["pottery", "Pottery", "🏺"],
  ["diy_projects", "DIY Projects", "🛠️"],
  ["3d_printing", "3D Printing", "🖨️"],
  ["reading", "Reading", "📚"],
  ["writing", "Writing", "✍️"],
  ["culture", "Culture", "🌍"],
  ["comic_books", "Comic Books", "📚"],
  ["anime_manga", "Anime & Manga", "🇯🇵"],
  ["philosophy", "Philosophy", "📜"],
  ["history", "History", "🏛️"],
  ["music", "Music", "🎵"],
  ["singing", "Singing", "🎤"],
  ["dancing", "Dancing", "💃"],
  ["stand_up_comedy", "Stand-up Comedy", "🎭"],
  ["magic_tricks", "Magic Tricks", "🎩"],
  ["juggling", "Juggling", "🤹‍♀️"],
  ["cosplay", "Cosplay", "🦸‍♀️"],
  ["swimming", "Swimming", "🏊‍♂️"],
  ["running", "Running", "🏃‍♂️"],
  ["gym", "Gym", "🏋️‍♂️"],
  ["archery", "Archery", "🎯"],
  ["golf", "Golf", "⛳"],
  ["tennis", "Tennis", "🎾"],
  ["basketball", "Basketball", "🏀"],
  ["soccer", "Soccer", "⚽"],
  ["volleyball", "Volleyball", "🏐"],
  ["table_tennis", "Table Tennis", "🏓"],
  ["martial_arts", "Martial Arts", "🥋"],
  ["parkour", "Parkour", "🏃‍♂️"],
  ["hiking", "Hiking", "🥾"],
  ["rock_climbing", "Rock Climbing", "🧗‍♂️"],
  ["skiing", "Skiing", "⛷️"],
  ["snowboarding", "Snowboarding", "🏂"],
  ["fishing", "Fishing", "🎣"],
  ["camping", "Camping", "🏕️"],
  ["horseback_riding", "Horseback Riding", "🏇"],
  ["scuba_diving", "Scuba Diving", "🤿"],
  ["surfing", "Surfing", "🏄‍♂️"],
  ["skydiving", "Skydiving", "🪂"],
  ["paragliding", "Paragliding", "🪁"],
  ["sailing", "Sailing", "⛵"],
  ["horse_racing", "Horse Racing", "🏇"],
  ["urban_exploration", "Urban Exploration", "🏙️"],
  ["cooking", "Cooking", "🍳"],
  ["baking", "Baking", "🧁"],
  ["veganism", "Veganism", "🥗"],
  ["coffee_roasting", "Coffee Roasting", "☕"],
  ["yoga", "Yoga", "🧘‍♀️"],
  ["meditation", "Meditation", "🧘‍♂️"],
  ["mindfulness", "Mindfulness", "🧘‍♀️"],
  ["personal_development", "Personal Development", "🎯"],
  ["ambition", "Ambition", "🌟"],
  ["tattoos", "Tattoos", "💉"],
  ["piercings", "Piercings", "💍"],
  ["travel", "Traveling", "✈️"],
  ["chess", "Chess", "♟️"],
  ["gaming", "Gaming", "🎮"],
  ["board_games", "Board Games", "🎲"],
  ["pets", "Pets", "🐕"],
  ["bird_watching", "Bird Watching", "🦜"],
  ["aquarium_keeping", "Aquarium Keeping", "🐠"],
  ["beekeeping", "Beekeeping", "🐝"],
  ["gardening", "Gardening", "🌱"],
  ["environmentalism", "Environmentalism", "🌍"],
  ["science", "Science", "🔬"],
  ["astronomy", "Astronomy", "🌌"],
  ["astrology", "Astrology", "♈"],
  ["space_exploration", "Space Exploration", "🚀"],
  ["psychology", "Psychology", "🧠"],
  ["cognitive_science", "Cognitive Science", "🧠"],
  ["mathematics", "Mathematics", "➗"],
  ["cryptography", "Cryptography", "🔐"],
  ["stargazing", "Stargazing", "🌠"],
  ["learning", "Learning", "🎓"],
  ["language_learning", "Language Learning", "🗣️"],
  ["sign_language", "Sign Language", "🤟"],
  ["critical_thinking", "Critical Thinking", "🧐"],
  ["problem_solving", "Problem Solving", "🧩"],
  ["debating", "Debating", "🗣️"],
  ["conversation", "Conversation", "💬"],
  ["coding", "Coding", "💻"],
  ["software_engineering", "Software Engineering", "💻"],
  ["web_development", "Web Development", "🌐"],
  ["mobile_development", "Mobile App Development", "📱"],
  ["game_development", "Game Development", "🕹️"],
  ["data_science", "Data Science", "📊"],
  ["machine_learning", "Machine Learning", "🤖"],
  ["ai", "AI", "🤖"],
  ["blockchain", "Blockchain", "⛓️"],
  ["cryptocurrency", "Cryptocurrency", "💰"],
  ["virtual_reality", "Virtual Reality", "🥽"],
  ["augmented_reality", "Augmented Reality", "📱"],
  ["robotics", "Robotics", "🦾"],
  ["drones", "Drones", "🛸"],
  ["iot", "IoT", "🏠"],
  ["cloud_computing", "Cloud Computing", "☁️"],
  ["cybersecurity", "Cybersecurity", "🔒"],
  ["ui_ux_design", "UX/UI Design", "🖌️"],
  ["startups", "Startups", "🚀"],
  ["entrepreneurship", "Entrepreneurship", "💼"],
  ["digital_marketing", "Digital Marketing", "📈"],
  ["ecommerce", "E-commerce", "🛒"],
  ["youtube", "YouTube", "📺"],
  ["content_creation", "Content Creation", "🎬"],
  ["social_media", "Social Media", "📱"],
  ["podcasting", "Podcasting", "🎙️"],
  ["blogging", "Blogging", "💻"],
  ["vlogging", "Vlogging", "📹"],
  ["volunteering", "Volunteering", "🤝"],
  ["community_building", "Community Building", "🏘️"],
  ["collecting_stamps", "Collecting Stamps", "📮"],
  ["collecting_coins", "Collecting Coins", "🪙"],
  ["antique_collecting", "Antique Collecting", "🏺"],
];

const CATALOGUE_LABEL = new Map(EXPECTED_CATALOGUE.map(([value, label]) => [value, label]));

const migrationSql = readFileSync(
  fileURLToPath(new URL("../../supabase/migrations/0016_interest_catalog.sql", import.meta.url)),
  "utf8",
);

/** The values inside the `profiles_interests_valid` array literal. */
function constraintValues(sql: string): string[] {
  const start = sql.indexOf("check (interests <@ array[");
  const end = sql.indexOf("]::text[]);", start);
  const block = sql.slice(start, end);
  return [...block.matchAll(/'([^']+)'/g)].map((match) => match[1]!);
}

describe("the interest catalogue is complete", () => {
  it("contains exactly the specified interests, with no omissions and no extras", () => {
    const expectedValues = EXPECTED_CATALOGUE.map(([value]) => value).sort();
    const actualValues = INTEREST_OPTIONS.map((option) => option.value).sort();
    expect(actualValues).toEqual(expectedValues);
    expect(INTEREST_OPTIONS).toHaveLength(125);
  });

  it("displays the exact label and emoji for every interest", () => {
    for (const [value, label, emoji] of EXPECTED_CATALOGUE) {
      const option = INTEREST_OPTIONS.find((candidate) => candidate.value === value);
      expect(option, `missing interest ${value}`).toBeDefined();
      expect(option?.label).toBe(label);
      expect(option?.emoji).toBe(emoji);
    }
  });

  it("has no duplicate stored values", () => {
    const values = INTEREST_OPTIONS.map((option) => option.value);
    expect(new Set(values).size).toBe(values.length);
  });
});

describe("the interest catalogue is grouped", () => {
  it("gives every interest a declared group", () => {
    const groups = new Set(INTEREST_GROUPS.map((group) => group.value));
    for (const option of INTEREST_OPTIONS) {
      expect(groups.has(option.group)).toBe(true);
    }
  });

  it("leaves no declared group empty", () => {
    const grouped = interestOptionsByGroup();
    expect(grouped).toHaveLength(INTEREST_GROUPS.length);
    for (const group of grouped) {
      expect(group.options.length).toBeGreaterThan(0);
    }
  });

  it("does not lead with technology", () => {
    // Technology is one interest among many, not the product's default identity.
    expect(INTEREST_GROUPS[0]!.value).not.toBe("technology");
    const technology = INTEREST_OPTIONS.filter((option) => option.group === "technology").length;
    expect(INTEREST_OPTIONS.length - technology).toBeGreaterThan(technology);
  });

  it("can find an interest in every group by its label", () => {
    // The picker's search matches the whole catalogue, across every group.
    const search = (term: string) =>
      INTEREST_OPTIONS.filter((option) => option.label.toLowerCase().includes(term)).length;
    expect(search("photo")).toBeGreaterThan(0); // Arts
    expect(search("chess")).toBeGreaterThan(0); // Games
    expect(search("cyber")).toBeGreaterThan(0); // Technology
    expect(search("bird")).toBeGreaterThan(0); // Animals & Nature
  });
});

describe("the database constraint and the catalogue agree", () => {
  const sqlValues = constraintValues(migrationSql);

  it("accepts every selectable interest value", () => {
    for (const [value] of EXPECTED_CATALOGUE) {
      expect(sqlValues).toContain(value);
    }
  });

  it("keeps accepting every value that is still stored on an older profile", () => {
    for (const value of Object.keys(LEGACY_INTEREST_LABELS)) {
      expect(sqlValues).toContain(value);
    }
  });

  it("has a readable label for every value the constraint accepts", () => {
    for (const value of sqlValues) {
      const label = CATALOGUE_LABEL.get(value) ?? LEGACY_INTEREST_LABELS[value];
      expect(label, `no label for accepted value ${value}`).toBeDefined();
    }
  });

  it("resolves a legacy interest to its human label", () => {
    expect(interestLabel("football")).toBe("Football");
    expect(interestLabel("video_games")).toBe("Video games");
    expect(interestLabel("databases")).toBe("Databases");
    expect(interestLabel("not_a_real_interest")).toBe("Not A Real Interest");
  });
});

describe("the submission schema and the constraint agree", () => {
  const schema = interestsSchema();
  const pad = ["photography", "reading"];

  it("accepts every value the database constraint accepts, selectable or legacy", () => {
    // This is what lets an older profile keep a value it already holds without
    // the save being rejected, while the picker still only offers the current
    // catalogue.
    for (const value of constraintValues(migrationSql)) {
      if (pad.includes(value)) continue;
      const parsed = schema.safeParse({ interests: [...pad, value] });
      expect(parsed.success, `the schema rejects ${value}, which the database accepts`).toBe(true);
    }
  });

  it("rejects a value no catalogue ever had", () => {
    expect(schema.safeParse({ interests: [...pad, "teleportation"] }).success).toBe(false);
  });
});
