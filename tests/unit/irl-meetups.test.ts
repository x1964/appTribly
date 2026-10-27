import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cityLabel, matchIrlCity } from "@/features/irl/rules";
import {
  canExpressInterest,
  meetupSectionCount,
  sessionState,
  type SessionStateInput,
} from "@/features/sessions/rules";

/**
 * Contract tests for supabase/migrations/0049_irl_meetups.sql, plus the pure
 * rules the Meetups surfaces use to decide what to draw.
 *
 * These are **not** a proof that RLS or the RPCs behave correctly in Postgres:
 * `npm run db:validate` only parses the SQL, and nothing here executes a
 * function. They pin the statements the feature depends on so a later edit
 * cannot quietly delete the visibility filter, the caller guard or the capacity
 * lock while the comment above it still reads as if it were there. Real
 * behaviour has to be checked against a database that has the migration
 * applied.
 */

const sql = readFileSync(
  new URL("../../supabase/migrations/0049_irl_meetups.sql", import.meta.url),
  "utf8",
);

function section(heading: string, end: string): string {
  const start = sql.indexOf(heading);
  expect(start).toBeGreaterThan(-1);
  const stop = sql.indexOf(end, start);
  return sql.slice(start, stop === -1 ? undefined : stop);
}

describe("0049: live lines reach the Meetups surfaces without a second record", () => {
  it("adds one cross-member read instead of copying a line into cowork_sessions", () => {
    expect(sql).toContain("create or replace function public.irl_city_lines(");
    // A line has no venue, seat or start instant. Writing it into the meetups
    // table would invent all three and create the duplicate record the feature
    // is not allowed to have.
    expect(sql).not.toMatch(/insert\s+into\s+public\.cowork_sessions/i);
    expect(sql).not.toMatch(/create\s+table/i);
  });

  it("is a definer read with an empty search_path and no public/anon EXECUTE", () => {
    const fn = section(
      "create or replace function public.irl_city_lines(",
      "comment on function public.irl_city_lines",
    );
    expect(fn).toContain("security definer");
    expect(fn).toContain("set search_path = ''");
    expect(fn).toContain("public.friendship_status(");
    expect(sql).toContain(
      "revoke execute on function public.irl_city_lines(text, text, integer) from public, anon",
    );
    expect(sql).toContain(
      "grant execute on function public.irl_city_lines(text, text, integer) to authenticated",
    );
  });

  it("only returns live, visible lines that are not the caller's own", () => {
    const fn = section(
      "create or replace function public.irl_city_lines(",
      "comment on function public.irl_city_lines",
    );
    expect(fn).toContain("e.status = 'waiting'");
    expect(fn).toContain("e.expires_at > now()");
    expect(fn).toContain("e.user_id is distinct from auth.uid()");
    expect(fn).toContain("p.profile_visibility in ('public', 'unlisted')");
    expect(fn).toContain("not public.blocks_exist_between(auth.uid(), e.user_id)");
    expect(fn).toContain("p_city is null or lower(btrim(e.city)) = lower(btrim(p_city))");
  });

  it("returns a real total and clamps the page size", () => {
    const fn = section(
      "create or replace function public.irl_city_lines(",
      "comment on function public.irl_city_lines",
    );
    expect(fn).toContain("(count(*) over ())::integer as total_count");
    expect(fn).toContain("limit least(greatest(coalesce(p_limit, 6), 1), 24)");
  });

  it("drops a line out of the active read when it is cancelled or expires", () => {
    // There is no second status column to keep in sync: a line is live while it
    // is `waiting` and unexpired, and the read says so in one place.
    expect(sql).toContain("e.status = 'waiting'");
    expect(sql).toContain("e.expires_at > now()");
  });

  it("indexes only live rows for the city read", () => {
    expect(sql).toContain("create index if not exists irl_queue_entries_live_city_idx");
    expect(sql).toContain("where status = 'waiting'");
  });
});

describe("0049: a community meetup is not joinable by id alone", () => {
  it("guards both write functions with the community's visibility", () => {
    const join = section(
      "create or replace function public.join_cowork_session",
      "comment on function public.join_cowork_session",
    );
    const interest = section(
      "create or replace function public.set_session_interest",
      "comment on function public.set_session_interest",
    );

    for (const fn of [join, interest]) {
      expect(fn).toContain("public.tribe_viewable_by(v_session.community_id, v_caller)");
      // The same answer for "hidden" and "missing", so the response does not
      // confirm that the row exists.
      expect(fn).toContain("raise exception 'SESSION_NOT_FOUND' using errcode = 'P0002'");
    }
  });

  it("keeps the seat atomic: lock, then count, then insert", () => {
    const join = section(
      "create or replace function public.join_cowork_session",
      "comment on function public.join_cowork_session",
    );
    const lock = join.indexOf("for update");
    const count = join.indexOf("select public.session_participant_count(p_session_id) into v_count");
    const insert = join.indexOf("insert into public.session_participants");
    expect(lock).toBeGreaterThan(-1);
    expect(count).toBeGreaterThan(lock);
    expect(insert).toBeGreaterThan(count);
    expect(join).toContain("if v_count >= v_session.capacity");
    expect(join).toContain("on conflict (session_id, user_id) do nothing");
  });

  it("leaves no new policy that would let anyone write the queue or a session", () => {
    expect(sql).not.toMatch(/using\s*\(\s*true\s*\)/i);
    expect(sql).not.toMatch(/disable\s+row\s+level\s+security/i);
    expect(sql).not.toMatch(/service_role/i);
  });
});

describe("0049: hosting cannot be used as a bulk-write endpoint", () => {
  it("enforces a per-host burst and daily window in the table trigger", () => {
    const fn = section(
      "create or replace function public.enforce_meetup_host_rate()",
      "comment on function public.enforce_meetup_host_rate",
    );
    expect(fn).toContain("interval '10 minutes'");
    expect(fn).toContain("interval '24 hours'");
    expect(fn).toContain("if v_recent >= 3 then");
    expect(fn).toContain("raise exception 'HOSTING_TOO_FAST'");
    expect(fn).toContain("if v_daily >= 12 then");
    expect(fn).toContain("raise exception 'HOSTING_TOO_MANY'");
    // The count must be about the new row's host, not about whoever is calling.
    expect(fn).toContain("s.host_id = new.host_id");
    // A direct API call could supply created_at; the trigger stamps it instead.
    expect(fn).toContain("new.created_at := now()");

    expect(sql).toContain("create trigger cowork_sessions_host_rate");
    expect(sql).toContain("before insert on public.cowork_sessions");
  });
});

describe("Meetups lifecycle rules", () => {
  const start = "2026-05-01T10:00:00.000Z";
  const before = new Date("2026-05-01T09:00:00.000Z");
  const after = new Date("2026-05-01T11:00:00.000Z");

  function state(overrides: Partial<SessionStateInput> = {}): SessionStateInput {
    return {
      status: "scheduled",
      startsAt: start,
      isHost: false,
      isJoined: false,
      availablePlaces: 2,
      now: before,
      ...overrides,
    };
  }

  it("shows an active meetup, then a full one, then a past one", () => {
    expect(sessionState(state())).toBe("open");
    expect(sessionState(state({ availablePlaces: 0 }))).toBe("full");
    expect(sessionState(state({ availablePlaces: 0, now: after }))).toBe("past");
  });

  it("never shows a cancelled meetup in the active list", () => {
    expect(sessionState(state({ status: "cancelled" }))).toBe("cancelled");
    // Cancellation outranks the clock: a cancelled meetup stays cancelled.
    expect(sessionState(state({ status: "cancelled", now: after }))).toBe("cancelled");
  });

  it("prefers the member's own membership over the remaining seat count", () => {
    expect(sessionState(state({ isJoined: true, availablePlaces: 0 }))).toBe("joined");
    expect(sessionState(state({ isHost: true }))).toBe("hosting");
  });

  it("offers interest only for a future scheduled meetup the member is not in", () => {
    expect(
      canExpressInterest({
        status: "scheduled",
        startsAt: start,
        isHost: false,
        isJoined: false,
        now: before,
      }),
    ).toBe(true);
    expect(
      canExpressInterest({
        status: "scheduled",
        startsAt: start,
        isHost: false,
        isJoined: false,
        now: after,
      }),
    ).toBe(false);
    expect(
      canExpressInterest({
        status: "scheduled",
        startsAt: "not-a-date",
        isHost: false,
        isJoined: false,
        now: before,
      }),
    ).toBe(false);
  });

  it("does not draw a section for an empty read, and never prints zero", () => {
    expect(meetupSectionCount({ items: [], total: 0 })).toBeNull();
    expect(meetupSectionCount({ items: [{ id: "a" }], total: 4 })).toBe(4);
  });
});

describe("IRL city filtering on the Meetups surfaces", () => {
  it("maps a stored meetup city label to the catalogue value", () => {
    // Meetups store the label ("Alexandria"); lines store the value
    // ("alexandria"). The directory has to translate before asking for lines.
    expect(matchIrlCity("Alexandria")?.value).toBe("alexandria");
    expect(matchIrlCity("alexandria")?.value).toBe("alexandria");
  });

  it("returns null for a city the IRL catalogue does not know", () => {
    // A legacy free-text city must not fall back to "every city's lines".
    expect(matchIrlCity("Somewhere else")).toBeNull();
    expect(cityLabel(null)).toBe("your city");
  });
});
