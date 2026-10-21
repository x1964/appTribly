import "server-only";

import QRCode from "qrcode";

/**
 * The invitation as a QR code, rendered on the server.
 *
 * The image is generated from the same absolute URL the Copy button copies, so
 * a phone that scans it opens exactly the room the host is looking at. Nothing
 * is fetched from a third-party QR service: the code never leaves the app.
 *
 * The SVG is returned as markup because a data URL would add a second request
 * for something that is already vector. `ShareRoom` injects it inside a
 * container that is styled by the parent; the string is generated from a URL we
 * built, never from user input, so there is no HTML injection path.
 *
 * A failure to encode (an impossibly long URL, a missing native module) is not
 * an error page: the share card simply hides the QR and keeps the copyable link.
 */
export async function connectionGameQrSvg(url: string): Promise<string | null> {
  try {
    const svg = await QRCode.toString(url, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 1,
      width: 240,
      color: {
        dark: "#064e3b",
        light: "#ffffff",
      },
    });
    return svg;
  } catch (error) {
    console.error("[connection-game] QR generation failed:", error);
    return null;
  }
}
