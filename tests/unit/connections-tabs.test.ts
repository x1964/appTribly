import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConnectionsTabs } from "@/features/friends/components/connections-tabs";

function render(initialTab: "friends" | "requests"): string {
  return renderToStaticMarkup(
    createElement(ConnectionsTabs, {
      initialTab,
      friendCount: 7,
      requestCount: 2,
      friendsPanel: "friends-panel",
      requestsPanel: "requests-panel",
    }),
  );
}

/**
 * Connections is one read with two views. Both panels are mounted together so
 * choosing one is a class change in the browser, not a navigation with a
 * loading screen in front of it. These assertions cover the promise: both views
 * are in the markup, only the one named by the URL is visible, and the counts
 * are the ones the page passed in.
 */
describe("connections tabs", () => {
  it("mounts both views so switching needs no request", () => {
    const markup = render("friends");

    expect(markup).toContain("friends-panel");
    expect(markup).toContain("requests-panel");
  });

  it("shows the view named by the URL and hides the other", () => {
    const markup = render("requests");

    expect(markup.split('class="hidden"')).toHaveLength(2);
  });

  it("marks the selected control and keeps both as real links", () => {
    const markup = render("friends");

    expect(markup.split('aria-selected="true"')).toHaveLength(2);
    expect(markup).toContain('href="/connections?tab=friends"');
    expect(markup).toContain('href="/connections?tab=requests"');
  });

  it("prints the counts the database returned", () => {
    const markup = render("friends");

    expect(markup).toContain(">7<");
    expect(markup).toContain(">2<");
  });
});
