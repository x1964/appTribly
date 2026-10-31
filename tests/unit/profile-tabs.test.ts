import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  ProfilePanel,
  ProfileTabsProvider,
} from "@/features/profiles/components/profile-panel";
import type { ProfileCardTab } from "@/features/profiles/components/profile-card";

const TABS: ProfileCardTab[] = [
  { id: "posts", label: "Posts", href: "/member" },
  { id: "about", label: "About", href: "/member?tab=about" },
  { id: "communities", label: "Communities", href: "/member?tab=communities" },
];

function render(initialTab: string): string {
  return renderToStaticMarkup(
    createElement(
      ProfileTabsProvider,
      { initialTab },
      createElement(ProfilePanel, {
        tabs: TABS,
        panels: {
          posts: "posts-content",
          about: "about-content",
          communities: "communities-content",
        },
      }),
    ),
  );
}

/**
 * The profile's sections are mounted together so choosing one never waits for a
 * request. These assertions are the two halves of that promise: every section is
 * in the markup, and only the one named by the URL is visible.
 */
describe("profile sections", () => {
  it("mounts every section so switching needs no request", () => {
    const markup = render("posts");

    expect(markup).toContain("posts-content");
    expect(markup).toContain("about-content");
    expect(markup).toContain("communities-content");
  });

  it("shows the section named by the URL and hides the rest", () => {
    const markup = render("about");

    expect(markup).toContain("about-content");
    // Two panels carry the hidden class; the selected one does not.
    expect(markup.split("min-h-24 hidden")).toHaveLength(3);
  });

  it("announces the selected control as the active tab", () => {
    const markup = render("about");
    const selectedAt = markup.indexOf('aria-selected="true"');
    expect(selectedAt).toBeGreaterThan(-1);

    // The tag the attribute belongs to is the About control, and the other two
    // controls are marked unselected.
    const tagStart = markup.lastIndexOf("<a ", selectedAt);
    const tag = markup.slice(tagStart, markup.indexOf(">", selectedAt));
    expect(tag).toContain('href="/member?tab=about"');
    expect(markup.split('aria-selected="false"')).toHaveLength(3);
  });
});
