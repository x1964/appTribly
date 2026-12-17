import type { Metadata } from "next";
import { AppShell } from "@/components/zwa/app/app-shell";
import { HangoutsClient } from "@/components/zwa/app/hangouts-client";

export const metadata: Metadata = {
  title: "الخروجات | 3zwa",
  description: "خطط خروجاتك مع الشلل في 3zwa.",
};

export default function HangoutsPage() {
  return (
    <AppShell>
      <HangoutsClient />
    </AppShell>
  );
}
