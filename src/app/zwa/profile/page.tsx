import type { Metadata } from "next";
import { AppShell } from "@/components/zwa/app/app-shell";
import { ProfileClient } from "@/components/zwa/app/profile-client";

export const metadata: Metadata = {
  title: "ملفي | 3zwa",
  description: "عرض ملفك ودوائرك في 3zwa.",
};

export default function ProfilePage() {
  return (
    <AppShell>
      <ProfileClient />
    </AppShell>
  );
}
