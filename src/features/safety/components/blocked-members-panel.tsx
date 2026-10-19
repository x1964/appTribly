import Link from "next/link";
import { ShieldOff } from "lucide-react";
import { unblockMemberAction } from "@/features/safety/actions";
import { Avatar } from "@/components/ui/avatar";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import type { BlockedMember } from "@/types/domain";

/**
 * The viewer's own block list.
 *
 * Unblocking deletes the row the viewer owns (`user_blocks_delete_self`), so the
 * button is a convenience: the database refuses to remove anybody else's block.
 */
export function BlockedMembersPanel({ members }: { members: BlockedMember[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Blocked members ({members.length})</CardTitle>
        <CardDescription>
          Neither of you can open the other&apos;s profile, appear in each other&apos;s discovery
          results, or join the same session.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {members.length === 0 ? (
          <p className="text-sm text-slate-500">You have not blocked anyone.</p>
        ) : null}

        {members.map((member) => (
          <div
            key={member.userId}
            className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3"
          >
            <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{member.displayName}</p>
              <p className="truncate text-xs text-slate-500">
                @{member.username} · blocked <LocalDateTime value={member.blockedAt} mode="relative" />
              </p>
            </div>
            <ConfirmDialog
              trigger="Unblock"
              icon={<ShieldOff aria-hidden="true" className="size-4" />}
              title={`Unblock ${member.displayName}?`}
              description="You will be able to see each other again, and their existing content reappears. They are not told about the change."
              confirmLabel="Unblock member"
              pendingLabel="Unblocking…"
              variant="outline"
              action={unblockMemberAction}
              hiddenFields={{ userId: member.userId }}
            />
          </div>
        ))}

        <p className="text-xs text-slate-500">
          Tip: if you simply do not want to be found, set your profile to{" "}
          <Link href="/settings/profile" className="font-medium underline">
            unlisted or private
          </Link>{" "}
          instead of blocking people one by one.
        </p>
      </CardContent>
    </Card>
  );
}
