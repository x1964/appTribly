import { describe, expect, it } from "vitest";
import { parseSessionFilters, sessionQueryString } from "@/features/sessions/filters";

describe("session view and month parsing", () => {
  it("defaults to cards and no explicit month", () => {
    const filters = parseSessionFilters({});
    expect(filters.view).toBe("cards");
    expect(filters.month).toBeNull();
  });

  it("reads a calendar view and a valid month", () => {
    const filters = parseSessionFilters({ view: "calendar", month: "2026-10" });
    expect(filters.view).toBe("calendar");
    expect(filters.month).toBe("2026-10");
  });

  it("rejects an unknown view and a malformed month", () => {
    const filters = parseSessionFilters({ view: "grid", month: "2026-13" });
    expect(filters.view).toBe("cards");
    expect(filters.month).toBeNull();
  });

  it("keeps the view and month on an in-person filtered list", () => {
    const filters = parseSessionFilters({
      format: "in_person",
      view: "schedule",
      month: "2027-01",
    });
    expect(filters.view).toBe("schedule");
    expect(filters.month).toBe("2027-01");
    expect(filters.format).toBe("in_person");
  });
});

describe("sessionQueryString", () => {
  it("omits the defaults so an ordinary link stays short", () => {
    const query = sessionQueryString(parseSessionFilters({}));
    expect(query).toBe("");
  });

  it("writes the view and month when they differ from the defaults", () => {
    const filters = parseSessionFilters({
      view: "calendar",
      month: "2026-10",
      category: "coffee",
    });
    const query = sessionQueryString(filters);

    expect(query).toContain("view=calendar");
    expect(query).toContain("month=2026-10");
    expect(query).toContain("category=coffee");
  });

  it("keeps the view and month when only the page changes", () => {
    const filters = parseSessionFilters({ view: "schedule", month: "2026-10" });
    const query = sessionQueryString(filters, { page: 2 });

    expect(query).toContain("view=schedule");
    expect(query).toContain("month=2026-10");
    expect(query).toContain("page=2");
  });

  it("can clear the month for a Cards link", () => {
    const filters = parseSessionFilters({ view: "calendar", month: "2026-10" });
    const query = sessionQueryString(filters, { view: "cards", month: null });

    expect(query).not.toContain("view=");
    expect(query).not.toContain("month=");
  });

  it("can clear the search term without dropping the rest of the view", () => {
    const filters = parseSessionFilters({
      q: "rust",
      view: "calendar",
      month: "2026-10",
      category: "coffee",
    });
    const query = sessionQueryString(filters, { q: null, page: 1 });

    expect(query).not.toContain("q=");
    expect(query).toContain("view=calendar");
    expect(query).toContain("month=2026-10");
    expect(query).toContain("category=coffee");
  });

  it("carries the in-person format", () => {
    const filters = parseSessionFilters({
      format: "in_person",
      view: "calendar",
      month: "2026-10",
    });
    const query = sessionQueryString(filters);

    expect(query).toContain("format=in_person");
    expect(query).toContain("view=calendar");
    expect(query).toContain("month=2026-10");
  });
});
