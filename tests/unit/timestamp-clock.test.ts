import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTimestampClock } from "@/components/shared/timestamp-clock";

/**
 * The scheduling behind every live post timestamp: one timer for the page, armed
 * for the moment a post's own age changes rather than the wall clock's next
 * minute, and dropped when nothing is watching any more.
 */
describe("timestamp clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /** A post written at 12:00:00, read from `at`. */
  const CREATED = "2026-10-18T12:00:00.000Z";
  const MINUTE = 60_000;

  it("wakes at the post's own next minute, not the wall clock's", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:30.000Z"));
    const clock = createTimestampClock();
    const tick = vi.fn();
    clock.watch(Date.parse(CREATED), tick);

    // 12:00:30 -> 12:01:00 is thirty seconds, not the fifteen left in the
    // wall-clock minute.
    vi.advanceTimersByTime(29_999);
    expect(tick).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(tick).toHaveBeenCalledTimes(1);
    expect(clock.now()).toBe(Date.parse("2026-10-18T12:01:00.000Z"));
  });

  it("keeps waking on the post's lattice, an hour later", () => {
    vi.setSystemTime(new Date("2026-10-18T12:59:30.000Z"));
    const clock = createTimestampClock();
    const tick = vi.fn();
    clock.watch(Date.parse(CREATED), tick);

    vi.advanceTimersByTime(30_000);
    expect(clock.now()).toBe(Date.parse("2026-10-18T13:00:00.000Z"));

    // And arms itself again for the minute after that.
    vi.advanceTimersByTime(60_000);
    expect(clock.now()).toBe(Date.parse("2026-10-18T13:01:00.000Z"));
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("holds one timer for a whole page of timestamps", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:30.000Z"));
    const clock = createTimestampClock();
    const ticks = [vi.fn(), vi.fn(), vi.fn()];

    for (let index = 0; index < 30; index += 1) {
      clock.watch(Date.parse(CREATED) - index * 1_000, ticks[index % ticks.length]!);
    }

    expect(vi.getTimerCount()).toBe(1);

    // The soonest of them is the oldest post, a minute after its own creation.
    vi.advanceTimersByTime(29_999);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(1);
    expect(ticks.every((tick) => tick.mock.calls.length > 0)).toBe(true);
    expect(vi.getTimerCount()).toBe(1);
  });

  it("wakes for the soonest timestamp and not the one that subscribed first", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:00.000Z"));
    const clock = createTimestampClock();
    const older = vi.fn();
    const newer = vi.fn();

    // The older post is due at 12:01:00; the newer one not until 12:05:30.
    clock.watch(Date.parse("2026-10-18T12:00:00.000Z"), older);
    clock.watch(Date.parse("2026-10-18T12:04:30.000Z"), newer);

    vi.advanceTimersByTime(MINUTE);
    expect(older).toHaveBeenCalledTimes(1);
    expect(newer).toHaveBeenCalledTimes(1);
  });

  it("drops the timer once the last timestamp unmounts", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:30.000Z"));
    const clock = createTimestampClock();

    const stopFirst = clock.watch(Date.parse(CREATED), vi.fn());
    const stopSecond = clock.watch(Date.parse(CREATED), vi.fn());
    expect(vi.getTimerCount()).toBe(1);

    // One of two gone: the post is still on screen, so it keeps ticking.
    stopFirst();
    expect(vi.getTimerCount()).toBe(1);

    stopSecond();
    expect(vi.getTimerCount()).toBe(0);

    const tick = vi.fn();
    vi.advanceTimersByTime(10 * MINUTE);
    expect(tick).not.toHaveBeenCalled();
  });

  it("holds no timer for a timestamp that can never change", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:00.000Z"));
    const clock = createTimestampClock();

    clock.watch(Number.NaN, vi.fn());
    expect(vi.getTimerCount()).toBe(0);

    // One real timestamp alongside it is still served.
    clock.watch(Date.parse(CREATED), vi.fn());
    expect(vi.getTimerCount()).toBe(1);
  });

  it("reads the clock again when the first timestamp mounts", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:00.000Z"));
    const clock = createTimestampClock();
    expect(clock.now()).toBe(Date.parse("2026-10-18T12:00:00.000Z"));

    // Ten minutes pass with nothing on screen - the feed is open, its threads
    // are closed - and the clock was never asked to keep up.
    vi.setSystemTime(new Date("2026-10-18T12:10:00.000Z"));
    expect(clock.now()).toBe(Date.parse("2026-10-18T12:00:00.000Z"));

    clock.watch(Date.parse(CREATED), vi.fn());
    expect(clock.now()).toBe(Date.parse("2026-10-18T12:10:00.000Z"));
  });

  it("keeps to the minute grid for a post that is months old", () => {
    vi.setSystemTime(new Date("2026-10-18T12:00:30.000Z"));
    const clock = createTimestampClock();

    // 48 days old. A minute still divides the day, the hour and the week, so the
    // next change is at most a minute out however old the post is — the timer
    // never has to be armed far into the future on a stale post.
    clock.watch(Date.parse("2026-08-31T09:00:00.000Z"), vi.fn());

    vi.advanceTimersByTime(29_999);
    expect(clock.now()).toBe(Date.parse("2026-10-18T12:00:30.000Z"));

    vi.advanceTimersByTime(1);
    expect(clock.now()).toBe(Date.parse("2026-10-18T12:01:00.000Z"));
    expect(vi.getTimerCount()).toBe(1);
  });
});
