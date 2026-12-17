import type { Metadata } from "next";
import { AppShell } from "@/components/zwa/app/app-shell";
import { DiscoverClient } from "@/components/zwa/app/discover-client";

export const metadata: Metadata = {
  title: "اكتشف الشلل | 3zwa",
  description: "اكتشف الشلل والدوائر المناسبة ليك في 3zwa.",
};

export default function DiscoverPage() {
  return (
    <AppShell>
      <DiscoverClient />
    </AppShell>
  );
}
