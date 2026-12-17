import type { Metadata } from "next";
import { AppShell } from "@/components/zwa/app/app-shell";
import { SquadDetailClient } from "@/components/zwa/app/squad-detail-client";

export const metadata: Metadata = {
  title: "الشلة | 3zwa",
  description: "تفاصيل الشلة وخروجاتها في 3zwa.",
};

export default async function SquadPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <AppShell>
      <SquadDetailClient squadId={id} />
    </AppShell>
  );
}
