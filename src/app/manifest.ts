import type { MetadataRoute } from "next";
import { APP_NAME } from "@/lib/constants";

/**
 * The installed-app manifest.
 *
 * Installing Tribly is the browser's job; this file is what makes it possible
 * and what the installed window looks like once it exists. Three decisions are
 * worth recording:
 *
 *  - **`start_url` is `/`.** A member who opens the installed icon is sent to
 *    their feed by `src/proxy.ts`, and a visitor without a session gets the
 *    public landing page. Pointing the manifest at `/feed` would send a
 *    signed-out phone through the login redirect before it could read anything.
 *  - **`theme_color` is the chrome green**, the same `--color-chrome` the top
 *    navbar uses, so the Android status bar continues the bar instead of
 *    framing it in white.
 *  - **`background_color` is the brand ink, not the page grey.** It is the
 *    window's paint before the first frame — and in a standalone launch that is
 *    exactly where the splash screen sits — so a dark green behind the mark
 *    reads as the app opening rather than as a white flash. The launch screen in
 *    `app/loading.tsx` is white, so the two are deliberately different surfaces:
 *    one is the window, the other is the content.
 *  - **The maskable icon is full-bleed.** Android crops launcher icons to its
 *    own shape; `maskable-512.png` carries the brand ink to the edge and keeps
 *    the mark inside the 80% safe zone, while `icon-*.png` is the plain mark
 *    for platforms that draw the icon as delivered.
 *
 * Shortcuts are real routes the product already owns — Home, Messages, Events
 * and IRL — and each one is reachable by a signed-in member. An installed app
 * that offers a shortcut to a page that does not exist would be a broken
 * promise, which is why the list is short.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description: "The social network for people who want to connect with others in real life.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#003B24",
    theme_color: "#00c950",
    lang: "en",
    dir: "ltr",
    categories: ["social", "lifestyle", "productivity"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      {
        name: "Home feed",
        short_name: "Home",
        description: "Read what your people are sharing",
        url: "/feed",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Messages",
        short_name: "Messages",
        description: "Open your conversations",
        url: "/messages",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "Events",
        short_name: "Events",
        description: "See what is coming up",
        url: "/events",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
      {
        name: "IRL",
        short_name: "IRL",
        description: "Find people near you",
        url: "/irl",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
      },
    ],
  };
}
