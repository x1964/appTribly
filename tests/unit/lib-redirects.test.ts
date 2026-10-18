import { describe, expect, it } from "vitest";
import { isSafeInternalPath, safeRedirectPath } from "@/lib/redirects";

describe("isSafeInternalPath", () => {
  it("accepts same-origin absolute paths", () => {
    expect(isSafeInternalPath("/dashboard")).toBe(true);
    expect(isSafeInternalPath("/sessions/new")).toBe(true);
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(isSafeInternalPath("//evil.example")).toBe(false);
    expect(isSafeInternalPath("/\\evil.example")).toBe(false);
    expect(isSafeInternalPath("https://evil.example")).toBe(false);
    expect(isSafeInternalPath("dashboard")).toBe(false);
  });

  it("rejects empty values", () => {
    expect(isSafeInternalPath("")).toBe(false);
    expect(isSafeInternalPath(null)).toBe(false);
    expect(isSafeInternalPath(undefined)).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("returns the requested path when it is safe", () => {
    expect(safeRedirectPath("/tribes/rust")).toBe("/tribes/rust");
  });

  it("falls back to the default destination", () => {
    expect(safeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(safeRedirectPath(undefined)).toBe("/dashboard");
  });

  it("uses a caller-supplied fallback and the first array value", () => {
    expect(safeRedirectPath(undefined, "/login")).toBe("/login");
    expect(safeRedirectPath(["/settings/profile", "/ignored"])).toBe("/settings/profile");
    expect(safeRedirectPath(["//evil.example", "/ok"])).toBe("/dashboard");
  });
});
