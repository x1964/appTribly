import { describe, expect, it } from "vitest";
import { isSafeInternalPath, safeRedirectPath } from "@/lib/redirects";
import { loginPathFor } from "@/features/auth/access";

describe("isSafeInternalPath", () => {
  it("accepts same-origin absolute paths", () => {
    expect(isSafeInternalPath("/dashboard")).toBe(true);
    expect(isSafeInternalPath("/events/new")).toBe(true);
  });

  it("rejects protocol-relative and absolute URLs", () => {
    expect(isSafeInternalPath("//evil.example")).toBe(false);
    expect(isSafeInternalPath("/\\evil.example")).toBe(false);
    expect(isSafeInternalPath("https://evil.example")).toBe(false);
    expect(isSafeInternalPath("dashboard")).toBe(false);
  });

  it("rejects a backslash anywhere, because URL parsers turn it into a slash", () => {
    // `new URL("/\\\\evil.example", "https://tribly.app")` resolves to
    // `https://evil.example/`, so this must never be treated as a path.
    expect(isSafeInternalPath("/\\evil.example")).toBe(false);
    expect(isSafeInternalPath("/feed\\@evil.example")).toBe(false);
    expect(isSafeInternalPath("/a\\b")).toBe(false);
    expect(isSafeInternalPath("/%5Cevil.example")).toBe(true); // encoded backslash is a literal path segment
    expect(isSafeInternalPath("/feed\\tab")).toBe(false);
  });

  it("rejects control characters that a URL parser would strip", () => {
    expect(isSafeInternalPath("/\t/evil.example")).toBe(false);
    expect(isSafeInternalPath("/\n/evil.example")).toBe(false);
    expect(isSafeInternalPath("/\u0000evil.example")).toBe(false);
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

  it("falls back to discovery", () => {
    expect(safeRedirectPath("//evil.example")).toBe("/discover");
    expect(safeRedirectPath(undefined)).toBe("/discover");
  });

  it("uses a caller-supplied fallback and the first array value", () => {
    expect(safeRedirectPath(undefined, "/login")).toBe("/login");
    expect(safeRedirectPath(["/settings/profile", "/ignored"])).toBe("/settings/profile");
    expect(safeRedirectPath(["//evil.example", "/ok"])).toBe("/discover");
  });
});

describe("loginPathFor", () => {
  it("encodes an internal destination", () => {
    expect(loginPathFor("/leaf?c=abc")).toBe("/login?next=%2Fleaf%3Fc%3Dabc");
    expect(loginPathFor(null)).toBe("/login");
  });

  it("never builds a login link that points off-site", () => {
    expect(loginPathFor("/\\evil.example")).toBe("/login");
    expect(loginPathFor("//evil.example")).toBe("/login");
    expect(loginPathFor("https://evil.example")).toBe("/login");
    expect(loginPathFor("/\t/evil.example")).toBe("/login");
  });
});
