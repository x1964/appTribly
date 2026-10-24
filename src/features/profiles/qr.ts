import "server-only";

import QRCode from "qrcode";

/**
 * A profile's share address as a QR code, rendered on the server.
 *
 * The code is generated from the same absolute URL the sheet copies, so a phone
 * that scans it opens exactly the profile whose share button was pressed. It is
 * drawn locally with the `qrcode` package — the same one the connection game
 * uses — so the address never leaves the application and no third-party QR
 * service sees who is sharing whom.
 *
 * The options mirror the reference share sheet: 180px, error correction M, a
 * white field and near-black modules. SVG rather than PNG because the sheet
 * draws it at one fixed size and the vector stays sharp on any display.
 *
 * A failure to encode (an impossibly long address, a missing native module) is
 * not an error page: the sheet hides the QR card and keeps the copy button and
 * the visible link.
 */
export async function profileShareQrSvg(url: string): Promise<string | null> {
  try {
    return await QRCode.toString(url, {
      type: "svg",
      errorCorrectionLevel: "M",
      margin: 0,
      width: 180,
      color: {
        dark: "#111827",
        light: "#ffffff",
      },
    });
  } catch (error) {
    console.error("[profiles] share QR generation failed:", error);
    return null;
  }
}
