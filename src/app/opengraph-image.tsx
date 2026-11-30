import { ImageResponse } from "next/og";

/**
 * The default Open Graph / Twitter card image for the whole site (1200×630).
 *
 * File-convention image: Next serves it at `/opengraph-image` and every page
 * that does not declare its own `openGraph.images` shares it — including the
 * public meetup pages, whose generateMetadata inherits it.
 */
export const alt = "Tribly — real-life meetups around shared interests in Alexandria";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #032e16 0%, #09542a 55%, #008436 100%)",
          padding: "72px 80px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              background: "#00c950",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#032e16",
              fontSize: 30,
              fontWeight: 800,
            }}
          >
            T
          </div>
          <div style={{ color: "#e6faf0", fontSize: 34, fontWeight: 700, letterSpacing: -0.5 }}>
            Tribly
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              color: "#ffffff",
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: -2,
              maxWidth: 900,
            }}
          >
            Find your people through what you love.
          </div>
          <div style={{ color: "#8ce6b8", fontSize: 30, lineHeight: 1.35, maxWidth: 820 }}>
            Real-life meetups around shared interests — starting in Alexandria, Egypt.
          </div>
        </div>

        <div style={{ display: "flex", gap: 14 }}>
          {["🎨", "📸", "⚽", "☕", "🎮", "🏕️"].map((emoji) => (
            <div
              key={emoji}
              style={{
                width: 64,
                height: 64,
                borderRadius: 18,
                background: "rgba(255,255,255,0.10)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 30,
              }}
            >
              {emoji}
            </div>
          ))}
        </div>
      </div>
    ),
    { ...size },
  );
}
