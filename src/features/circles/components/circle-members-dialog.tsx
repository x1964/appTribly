"use client";

import { useId, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { UserMinus } from "lucide-react";
import { removeCircleMemberAction } from "@/features/circles/actions";
import { circleMemberSummary } from "@/features/circles/rules";
import type { CircleMember } from "@/features/circles/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DialogCloseButton } from "@/components/ui/dialog";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";
import { profileHref } from "@/lib/username";

/**
 * The circle's roster, opened from the member row in the header.
 *
 * Every member can see who is in the circle — that is the shared-space rule this
 * migration introduced. Only the owner is offered "Remove", and the database
 * re-checks that too (`remove_circle_member`); removing somebody never changes a
 * friendship.
 */
export function CircleMembersDialog({
  circleId,
  memberCount,
  members,
  isOwner,
}: {
  circleId: string;
  /** The number the view reported, which is what the header row also says. */
  memberCount: number;
  members: CircleMember[];
  isOwner: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <>
      <button
        type="button"
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
        className="group flex items-center gap-2 rounded-full py-1 pe-2 text-start transition-colors hover:bg-slate-100"
      >
        <span className="flex [&>*+*]:-ms-2" aria-hidden="true">
          {members.slice(0, 5).map((member) => (
            <Avatar
              key={member.memberId}
              name={member.displayName}
              src={member.avatarUrl}
              size="sm"
              className="size-7 text-[10px] ring-2 ring-white"
            />
          ))}
        </span>
        <span className="text-xs text-slate-500">{circleMemberSummary(memberCount)}</span>
        <span className="text-xs font-semibold text-brand-700 group-hover:underline">View</span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={`${DIALOG_PANEL} w-[min(30rem,calc(100vw-2rem))]`}
      >
        <div className="flex flex-col gap-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                People in this circle
              </h2>
              <p id={descriptionId} className="text-sm text-slate-600">
                {circleMemberSummary(memberCount)}. Everyone here can read and write in the chat
                and add pictures to the album.
              </p>
            </div>
            <DialogCloseButton
              onClick={() => dialogRef.current?.close()}
              label="Close the member list"
            />
          </div>

          <ul className="flex max-h-[60dvh] flex-col gap-1 overflow-y-auto overscroll-contain">
            {members.map((member) => (
              <li
                key={member.memberId}
                className="flex flex-wrap items-center gap-2 rounded-lg px-2 py-2 hover:bg-slate-50"
              >
                <Avatar name={member.displayName} src={member.avatarUrl} size="sm" />
                <span className="min-w-0 flex-1">
                  {member.username ? (
                    <Link
                      href={profileHref(member.username)}
                      className="block truncate text-sm font-medium text-slate-900 hover:text-brand-800"
                    >
                      {member.displayName}
                    </Link>
                  ) : (
                    <span className="block truncate text-sm font-medium text-slate-900">
                      {member.displayName}
                    </span>
                  )}
                  <span className="block truncate text-xs text-slate-500">
                    @{member.username}
                  </span>
                </span>
                {member.isOwner ? <Badge tone="outline">Owner</Badge> : null}
                {isOwner && !member.isOwner ? (
                  <RemoveMemberControl circleId={circleId} member={member} />
                ) : null}
              </li>
            ))}
          </ul>

          {isOwner ? (
            <p className="text-xs leading-relaxed text-slate-500">
              Removing somebody takes them out of the circle and its chat. It does not remove your
              connection. They can join again with a fresh invite link.
            </p>
          ) : null}
        </div>
      </dialog>
    </>
  );
}

function RemoveMemberControl({
  circleId,
  member,
}: {
  circleId: string;
  member: CircleMember;
}) {
  const router = useRouter();
  const [state, setState] = useState<ActionState>(IDLE_ACTION_STATE);
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState(false);

  function handleRemove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const data = new FormData(event.currentTarget);

    startTransition(async () => {
      const result = await removeCircleMemberAction(IDLE_ACTION_STATE, data);
      setState(result);

      if (result.status === "success") {
        setConfirming(false);
        router.refresh();
      }
    });
  }

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setConfirming(true)}
        aria-label={`Remove ${member.displayName} from the circle`}
      >
        <UserMinus aria-hidden="true" className="size-4" />
        Remove
      </Button>
    );
  }

  return (
    <form onSubmit={handleRemove} className="flex flex-col items-end gap-1">
      <input type="hidden" name="circleId" value={circleId} />
      <input type="hidden" name="memberId" value={member.memberId} />
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => setConfirming(false)}
        >
          Cancel
        </Button>
        <Button type="submit" variant="danger" size="sm" disabled={pending}>
          {pending ? <TriblySpinner size="sm" /> : null}
          {pending ? "Removing…" : "Remove"}
        </Button>
      </div>
      {state.status === "error" && state.message ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
