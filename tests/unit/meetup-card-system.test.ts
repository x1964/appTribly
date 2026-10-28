import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * The Meetups surfaces share one card.
 *
 * These are source-level assertions, like the existing IRL placement tests:
 * they do not prove rendering, but they do catch the regression this design is
 * most likely to suffer — a second, slightly different card growing back in
 * the directory, a tribe list or the activity screens.
 */

const read = (path: string) =>
  readFileSync(new URL(`../../src/${path}`, import.meta.url), "utf8");

const card = read("features/sessions/components/meetup-card.tsx");
const sessionCard = read("features/sessions/components/session-card.tsx");
const meetupList = read("features/sessions/components/meetup-list.tsx");
const participation = read("features/sessions/components/meetup-participation.tsx");
const eventsPage = read("app/(platform)/events/page.tsx");

describe("one meetup card", () => {
  it("keeps the reference geometry in the single card implementation", () => {
    expect(card).toContain('"flex h-full min-h-0 w-full flex-col overflow-hidden rounded-2xl bg-white"');
    expect(card).toContain("border-2 border-brand-500");
    expect(card).toContain("border border-slate-100");
    expect(card).toContain("size-14");
    expect(card).toContain("bg-meetup-tile");
    expect(card).toContain("text-sm font-bold leading-tight text-slate-900");
    expect(card).toContain("mx-2.5 mt-auto flex items-center justify-between");
    expect(participation).toContain("bg-brand-500 text-brand-950");
    expect(participation).toContain("rounded-full");
  });

  it("prints the real place, and Online only for an online row", () => {
    expect(card).toContain('meetup.format === "online"');
    expect(card).toContain('? "Online"');
    expect(card).toContain("[meetup.city, meetup.locationText]");
  });

  it("shows a community badge only when the row belongs to a community", () => {
    expect(card).toContain("{meetup.communityName ? (");
    expect(card).toContain("{meetup.communityName}");
  });

  it("delegates the directory and preview lists instead of re-drawing a card", () => {
    expect(sessionCard).toContain("<MeetupCard");
    expect(sessionCard).not.toContain("SessionDateBadge");
    expect(sessionCard).not.toContain("SessionSeats");

    expect(meetupList).toContain("<MeetupCard");
    expect(meetupList).not.toContain("SessionJoinButton");
    expect(meetupList).not.toContain("SessionDateBadge");
  });

  it("renders the directory in the reference card grid", () => {
    expect(eventsPage).toContain("<SessionCard");
    expect(eventsPage).toContain("grid gap-3 sm:grid-cols-2");
  });
});
