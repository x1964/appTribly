import { describe, expect, it } from "vitest";
import {
  eventWhenLabel,
  isEgyptianPhone,
  normalizeEgyptianPhone,
  reminderLink,
  reminderMessage,
  seatsLabelFor,
  seatsLeft,
  whatsappLink,
} from "@/features/community-events/rules";
import { rsvpSchema } from "@/features/community-events/schemas";

const EVENT = {
  title: "Tribly Smouha Meetup",
  when: "Monday 7 December 2026, 6:30 PM",
  place: "سموحة، الإسكندرية",
};

describe("normalizeEgyptianPhone", () => {
  it("accepts the local mobile form", () => {
    expect(normalizeEgyptianPhone("01012345678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("011 1234 5678")).toBe("201112345678");
    expect(normalizeEgyptianPhone("012-345-67890")).toBe("201234567890");
    expect(normalizeEgyptianPhone("01598765432")).toBe("201598765432");
  });

  it("accepts international and 00-prefixed forms", () => {
    expect(normalizeEgyptianPhone("+201012345678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("00201012345678")).toBe("201012345678");
    expect(normalizeEgyptianPhone("201012345678")).toBe("201012345678");
  });

  it("strips spaces and dashes", () => {
    expect(normalizeEgyptianPhone("+20 100 123 4567")).toBe("201001234567");
  });

  it("rejects non-Egyptian and malformed numbers", () => {
    expect(normalizeEgyptianPhone("0501234567")).toBeNull(); // landline-ish
    expect(normalizeEgyptianPhone("+14155552671")).toBeNull(); // US
    expect(normalizeEgyptianPhone("12345")).toBeNull();
    expect(normalizeEgyptianPhone("")).toBeNull();
    expect(normalizeEgyptianPhone(null)).toBeNull();
    expect(normalizeEgyptianPhone("0101234567")).toBeNull(); // 10 digits
  });

  it("isEgyptianPhone mirrors the normaliser", () => {
    expect(isEgyptianPhone("01012345678")).toBe(true);
    expect(isEgyptianPhone("+442071234567")).toBe(false);
  });
});

describe("whatsapp links and reminders", () => {
  it("builds a wa.me link with an encoded message", () => {
    const link = whatsappLink("201012345678", "أهلاً أحمد");
    expect(link).toContain("https://wa.me/201012345678?text=");
    const params = new URL(link).searchParams;
    expect(params.get("text")).toBe("أهلاً أحمد");
  });

  it("writes the Arabic day-before reminder with name, event, when and place", () => {
    const message = reminderMessage("day_before", "أحمد محمد علي", EVENT, "ar");
    expect(message).toContain("أحمد");
    expect(message).toContain("Tribly Smouha Meetup");
    expect(message).toContain("سموحة");
    expect(message).toContain("7 December 2026");
    expect(message).not.toContain("محمد"); // first name only
  });

  it("writes the two-hour reminder distinctly", () => {
    const day = reminderMessage("day_before", "Sara", EVENT, "ar");
    const two = reminderMessage("two_hours", "Sara", EVENT, "ar");
    expect(two).not.toBe(day);
    expect(two).toContain("ساعتين");
  });

  it("supports English reminders", () => {
    const message = reminderMessage("day_before", "Sara Smith", EVENT, "en");
    expect(message).toContain("Sara");
    expect(message).toContain("reminder");
  });

  it("reminderLink composes phone and message", () => {
    const link = reminderLink("two_hours", { name: "Ali", phone: "201012345678" }, EVENT, "ar");
    expect(link.startsWith("https://wa.me/201012345678?text=")).toBe(true);
  });
});

describe("dates and seats", () => {
  it("formats the event moment in its timezone", () => {
    const label = eventWhenLabel("2026-12-07T16:30:00Z", "Africa/Cairo", "en");
    expect(label).toContain("7");
    expect(label).toContain("December");
    expect(label).toContain("2026");
  });

  it("returns the raw value for an invalid date instead of inventing one", () => {
    expect(eventWhenLabel("not-a-date", "Africa/Cairo", "en")).toBe("not-a-date");
  });

  it("never reports negative seats", () => {
    expect(seatsLeft(20, 15)).toBe(0);
    expect(seatsLeft(10, 15)).toBe(5);
  });

  it("seatsLabelFor distinguishes full from counted", () => {
    expect(seatsLabelFor(15, 15)).toBe("full");
    expect(seatsLabelFor(10, 15)).toBe("5");
    expect(seatsLabelFor(null, 15)).toBeNull();
  });
});

describe("rsvpSchema", () => {
  const base = { full_name: "Ahmed Mohamed", phone: "01012345678" };

  it("accepts a valid submission", () => {
    const parsed = rsvpSchema.safeParse({ ...base, interests: ["photography", "hiking"] });
    expect(parsed.success).toBe(true);
  });

  it("requires at least one interest and at most five", () => {
    expect(rsvpSchema.safeParse({ ...base, interests: [] }).success).toBe(false);
    expect(
      rsvpSchema.safeParse({
        ...base,
        interests: ["art", "photography", "hiking", "chess", "music", "reading"],
      }).success,
    ).toBe(false);
  });

  it("rejects interests outside the catalogue", () => {
    expect(rsvpSchema.safeParse({ ...base, interests: ["teleportation"] }).success).toBe(false);
  });
});
