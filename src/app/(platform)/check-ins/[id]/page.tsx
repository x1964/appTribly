import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getCheckIn } from "@/features/check-ins/queries";
import { CheckInCard } from "@/features/check-ins/components/check-in-card";

export default async function CheckInDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const checkIn = await getCheckIn(id);
  if (!checkIn) notFound();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8">
      <Link href="/check-ins" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"><ArrowLeft className="size-4" /> Back to Check-ins</Link>
      <CheckInCard checkIn={checkIn} />
    </div>
  );
}
