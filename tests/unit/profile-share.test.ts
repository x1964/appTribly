import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ShareProfileButton } from "@/features/profiles/components/share-profile-button";

function render({
  shareUrl = "https://tribly.vercel.app/kareem",
  qrSvg = "<svg></svg>",
  isSelf = false,
}: {
  shareUrl?: string;
  qrSvg?: string | null;
  isSelf?: boolean;
} = {}): string {
  return renderToStaticMarkup(
    createElement(ShareProfileButton, {
      username: "kareem",
      displayName: "Kareem Nasser",
      avatarUrl: null,
      shareUrl,
      qrSvg,
      isSelf,
    }),
  );
}

describe("profile share sheet", () => {
  it("shares the profile it was given, not the viewer's own address", () => {
    const markup = render({ shareUrl: "https://tribly.vercel.app/kareem" });

    expect(markup).toContain("https://tribly.vercel.app/kareem");
    expect(markup).toContain("@kareem");
    expect(markup).toContain("Kareem Nasser");
    expect(markup).not.toContain("/layla");
  });

  it("opens a dialog from the profile's own Share control", () => {
    const markup = render();

    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain("Share Kareem Nasser");
    expect(markup).toContain(">Share</button>");
  });

  it("keeps the editor link for the owner only", () => {
    expect(render({ isSelf: true })).toContain('href="/account/edit"');
    expect(render({ isSelf: false })).not.toContain('href="/account/edit"');
  });

  it("draws the QR only when the server could encode the address", () => {
    expect(render({ qrSvg: "<svg></svg>" })).toContain("Scan QR code to visit");
    expect(render({ qrSvg: null })).not.toContain("Scan QR code to visit");
  });

  it("leaves the native share action out until the browser is known", () => {
    // `navigator.share` cannot be read during render: the button appears when
    // the sheet opens, so server markup and the first client paint agree.
    expect(render()).not.toContain("Share via");
  });
});
