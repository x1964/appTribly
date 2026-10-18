import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { experienceLabel, roleLabel } from "@/lib/labels";
import type { SessionParticipant } from "@/types/domain";

/**
 * Who is coming to a session.
 *
 * The query behind this list is RLS-scoped: only the host and the members who
 * joined can read the participant rows, so the page renders this panel for
 * exactly the people allowed to see it.
 */
export function SessionParticipantsPanel({
  participants,
  viewerId,
}: {
  participants: SessionParticipant[];
  viewerId: string | null;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Who is coming ({participants.length})
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {participants.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nobody has joined yet. Seats open up as soon as the first member takes one.
          </p>
        ) : null}

        {participants.map((participant) => (
          <div
            key={participant.userId}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3"
          >
            <Avatar name={participant.displayName} src={participant.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                <Link href={`/members/${participant.username}`} className="hover:text-brand-800">
                  {participant.displayName}
                </Link>
                {participant.userId === viewerId ? (
                  <Badge tone="brand">You</Badge>
                ) : null}
              </p>
              <p className="text-xs text-slate-500">
                {roleLabel(participant.primaryRole)} · {experienceLabel(participant.experienceLevel)}
              </p>
            </div>
            <p className="text-xs text-slate-500">
              Joined <LocalDateTime value={participant.joinedAt} mode="relative" />
            </p>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
