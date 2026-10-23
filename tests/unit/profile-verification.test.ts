import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ProfileCard } from "@/features/profiles/components/profile-card";
import type { ProfileDetail } from "@/types/domain";

function renderProfile(isVerified: boolean): string {
  const profile: ProfileDetail = {
    id: "profile-id",
    username: "member",
    displayName: "Tribly Member",
    avatarUrl: null,
    bio: null,
    city: null,
    interests: [],
    collaborationGoals: [],
    visibility: "public",
    createdAt: "2025-01-01T00:00:00.000Z",
    isSelf: false,
    isVerified,
    occupation: null,
    country: null,
    birthDate: null,
  };

  return renderToStaticMarkup(
    createElement(ProfileCard, {
      profile,
    }),
  );
}

describe("profile verification badge", () => {
  it("shows the accessible badge beside a verified profile name", () => {
    const markup = renderProfile(true);

    expect(markup).toContain('aria-label="Verified account"');
    expect(markup).toContain("Tribly Member</span>");
    expect(markup).toContain("inline-flex max-w-full flex-wrap items-baseline");
    expect(markup).toContain("size-4 shrink-0 sm:size-[18px]");
  });

  it("does not show a badge for an unverified profile", () => {
    expect(renderProfile(false)).not.toContain("Verified account");
  });
});
