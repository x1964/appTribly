import Link from "next/link";
import { Check, Crown, MailPlus, ShieldCheck, UserMinus, X } from "lucide-react";
import {
  approveTribeMembershipAction,
  rejectTribeMembershipAction,
  removeTribeMemberAction,
  setTribeMemberRoleAction,
  transferTribeOwnershipAction,
  withdrawTribeInvitationAction,
} from "@/features/tribes/actions";
import {
  assignableRoles,
  canAssignAdmin,
  canManageRoles,
  canModerate,
  canRemoveMember,
} from "@/features/tribes/rules";
import type { TribeMemberLists } from "@/features/tribes/queries";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import { membershipRoleLabel } from "@/lib/labels";
import { profileLocation } from "@/lib/location";
import { profileHref } from "@/lib/username";

/**
 * Member list with the moderation controls the viewer is allowed to use.
 *
 * Every control posts to a Server Action that calls a SECURITY DEFINER function,
 * which re-checks the actor's role — the buttons here are a convenience, not the
 * permission check.
 */
export function TribeMembersPanel({
  tribeId,
  members,
  viewerRole,
  viewerId,
}: {
  tribeId: string;
  members: TribeMemberLists;
  viewerRole: string | null;
  viewerId: string;
}) {
  const showModeration = canModerate(viewerRole);

  return (
    <div className="flex flex-col gap-6">
      {showModeration && members.pending.length > 0 ? (
        <Card className="border-amber-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck aria-hidden="true" className="size-4 text-amber-600" />
              Join requests ({members.pending.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {members.pending.map((member) => (
              <div
                key={member.userId}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3"
              >
                <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    <Link href={profileHref(member.username)} className="hover:text-brand-800">
                      {member.displayName}
                    </Link>
                  </p>
                  <p className="text-xs text-slate-500">
                    requested <LocalDateTime value={member.joinedAt} mode="date" />
                  </p>
                </div>

                <form action={approveTribeMembershipAction}>
                  <input type="hidden" name="tribeId" value={tribeId} />
                  <input type="hidden" name="userId" value={member.userId} />
                  <SubmitButton size="sm" pendingLabel="Approving…">
                    <Check aria-hidden="true" className="size-4" />
                    Approve
                  </SubmitButton>
                </form>

                <form action={rejectTribeMembershipAction}>
                  <input type="hidden" name="tribeId" value={tribeId} />
                  <input type="hidden" name="userId" value={member.userId} />
                  <SubmitButton variant="outline" size="sm" pendingLabel="Declining…">
                    <X aria-hidden="true" className="size-4" />
                    Decline
                  </SubmitButton>
                </form>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {showModeration && members.invited.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MailPlus aria-hidden="true" className="size-4 text-brand-700" />
              Invitations waiting ({members.invited.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-slate-600">
              These members have an invitation they have not answered yet. They can already see this
              tribe, and nothing else, until they accept.
            </p>
            {members.invited.map((member) => (
              <div
                key={member.userId}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3"
              >
                <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-slate-900">
                    <Link href={profileHref(member.username)} className="hover:text-brand-800">
                      {member.displayName}
                    </Link>
                  </p>
                  <p className="text-xs text-slate-500">
                    Invited <LocalDateTime value={member.joinedAt} mode="relative" />
                  </p>
                </div>

                <form action={withdrawTribeInvitationAction}>
                  <input type="hidden" name="tribeId" value={tribeId} />
                  <input type="hidden" name="userId" value={member.userId} />
                  <SubmitButton variant="outline" size="sm" pendingLabel="Withdrawing…">
                    <X aria-hidden="true" className="size-4" />
                    Withdraw
                  </SubmitButton>
                </form>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Members ({members.active.length})</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {members.active.length === 0 ? (
            <p className="text-sm text-slate-500">No active members yet.</p>
          ) : null}

          {members.active.map((member) => {
            const place = profileLocation(member.country, member.city);
            return (
              <div
                key={member.userId}
                className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 p-3"
              >
                <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />

                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                    <Link href={profileHref(member.username)} className="hover:text-brand-800">
                      {member.displayName}
                    </Link>
                    <Badge tone={member.role === "owner" ? "brand" : "neutral"}>
                      {member.role === "owner" ? (
                        <Crown aria-hidden="true" className="size-3" />
                      ) : null}
                      {membershipRoleLabel(member.role)}
                    </Badge>
                    {member.userId === viewerId ? (
                      <span className="text-xs text-slate-400">you</span>
                    ) : null}
                  </p>
                  {place ? <p className="text-xs text-slate-500">{place}</p> : null}
                </div>

                {canManageRoles(viewerRole) &&
                member.role !== "owner" &&
                (viewerRole === "owner" || member.role !== "admin") ? (
                  <form action={setTribeMemberRoleAction} className="flex items-center gap-2">
                    <input type="hidden" name="tribeId" value={tribeId} />
                    <input type="hidden" name="userId" value={member.userId} />
                    <label htmlFor={`role-${member.userId}`} className="sr-only">
                      Role for {member.displayName}
                    </label>
                    <select
                      id={`role-${member.userId}`}
                      name="role"
                      defaultValue={member.role}
                      className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm text-slate-800"
                    >
                      {assignableRoles(viewerRole).map((role) => (
                        <option key={role} value={role}>
                          {role === "admin"
                            ? "Admin"
                            : role === "moderator"
                              ? "Moderator"
                              : "Member"}
                        </option>
                      ))}
                    </select>
                    <SubmitButton variant="outline" size="sm" pendingLabel="Saving…">
                      Set role
                    </SubmitButton>
                  </form>
                ) : null}

                {canRemoveMember(viewerRole, member.role) && member.userId !== viewerId ? (
                  <ConfirmDialog
                    trigger="Remove"
                    icon={<UserMinus aria-hidden="true" className="size-4" />}
                    title={`Remove ${member.displayName}?`}
                    description="They lose access to the tribe immediately. Their profile and other tribes are not affected."
                    confirmLabel="Remove member"
                    pendingLabel="Removing…"
                    action={removeTribeMemberAction}
                    hiddenFields={{ tribeId, userId: member.userId }}
                  />
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canAssignAdmin(viewerRole) ? (
        <Card>
          <CardHeader>
            <CardTitle>Ownership</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-slate-600">
              Handing the tribe over makes you a moderator and the new owner takes full control.
              This cannot be undone by you.
            </p>
            <div className="flex flex-wrap gap-2">
              {members.active
                .filter((member) => member.userId !== viewerId)
                .map((member) => (
                  <ConfirmDialog
                    key={member.userId}
                    // A display name is up to 60 characters and the button does
                    // not wrap, so the label truncates inside the row instead of
                    // pushing the button past the edge of a phone screen.
                    trigger={<span className="truncate">Make {member.displayName} owner</span>}
                    triggerClassName="max-w-full"
                    icon={<Crown aria-hidden="true" className="size-4" />}
                    title={`Transfer ownership to ${member.displayName}?`}
                    description="You will become a moderator of this tribe. Only they will be able to transfer it back."
                    confirmLabel="Transfer ownership"
                    pendingLabel="Transferring…"
                    action={transferTribeOwnershipAction}
                    hiddenFields={{ tribeId, userId: member.userId }}
                  />
                ))}
              {members.active.length <= 1 ? (
                <p className="text-sm text-slate-500">
                  You need at least one other active member before you can transfer ownership.
                </p>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
