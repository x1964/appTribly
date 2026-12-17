import type { Metadata, Viewport } from "next";
import { Rubik, Space_Grotesk } from "next/font/google";
import { ZwaProviders } from "@/components/zwa/providers";
import "./zwa.css";

const rubik = Rubik({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-rubik",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-space-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  title: "3zwa | عزوة",
  description: "3zwa — دوائرك وشللك وخروجاتك.",
};

export const viewport: Viewport = {
  themeColor: "#050807",
  colorScheme: "dark",
};

export default function ZwaLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      dir="rtl"
      lang="ar"
      className={`zwa-root min-h-screen font-sans antialiased ${rubik.variable} ${spaceGrotesk.variable}`}
    >
      <ZwaProviders>{children}</ZwaProviders>
    </div>
  );
}
