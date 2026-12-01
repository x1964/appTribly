import { describe, expect, it } from "vitest";
import {
  configuredSiteOrigin,
  requestOriginFromHeaders,
} from "@/lib/request-origin-rules";

describe("requestOriginFromHeaders", () => {
  const host = {
    forwardedHost: "app.tribly.example",
    host: null,
    forwardedProtocol: "https",
  };

  it("accepts the deployment origin", () => {
    expect(requestOriginFromHeaders({ ...host, origin: "https://app.tribly.example" })).toBe(
      "https://app.tribly.example",
    );
  });

  it("refuses an injected origin and keeps callbacks on this deployment", () => {
    expect(requestOriginFromHeaders({ ...host, origin: "https://attacker.example" })).toBe(
      "https://app.tribly.example",
    );
  });

  it("uses the trusted host when a browser did not send Origin", () => {
    expect(requestOriginFromHeaders({ ...host, origin: null })).toBe("https://app.tribly.example");
  });

  it("falls back safely when the host is malformed", () => {
    expect(
      requestOriginFromHeaders({
        origin: "https://attacker.example",
        forwardedHost: "app.tribly.example/path",
        host: null,
        forwardedProtocol: "https",
      }),
    ).toBe("http://localhost:3000");
  });
});

describe("configuredSiteOrigin", () => {
  it("accepts a bare https origin", () => {
    expect(configuredSiteOrigin("https://app.tribly.example")).toBe(
      "https://app.tribly.example",
    );
  });

  it("trims surrounding whitespace", () => {
    expect(configuredSiteOrigin("  https://app.tribly.example  ")).toBe(
      "https://app.tribly.example",
    );
  });

  it("rejects values that are not a bare origin", () => {
    expect(configuredSiteOrigin("https://app.tribly.example/path")).toBeNull();
    expect(configuredSiteOrigin("https://app.tribly.example?x=1")).toBeNull();
    expect(configuredSiteOrigin("https://user@app.tribly.example")).toBeNull();
    expect(configuredSiteOrigin("javascript:alert(1)")).toBeNull();
    expect(configuredSiteOrigin("not a url")).toBeNull();
    expect(configuredSiteOrigin("")).toBeNull();
    expect(configuredSiteOrigin(null)).toBeNull();
    expect(configuredSiteOrigin(undefined)).toBeNull();
  });
});
