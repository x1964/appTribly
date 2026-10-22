import Link from "next/link";
import { ArrowRight, Lock, Mail, Users, X } from "lucide-react";
import {
  joinConnectionGameAction,
  respondConnectionGameInvitationAction,
} from "@/features/connection-game/actions";
import {
  formatGameCode,
  gameStatusLabel,
  playerCountLabel,
} from "@/features/connection-game/rules";
import type { ConnectionGameRoom } from "@/features/connection-game/types";
import { matchNamedError } from "@/lib/errors";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { profileHref } from "@/lib/username";

/**
 * What somebody who is not in the room may see.
 *
 * The function returns a preview for an invited member, a removed member, a
 * declined invitation and a stranger with the link: the host's public name, the
 * status, the round count and how many people have joined. No player list, no
 * prompt, no answer — those belong to the room.
 *
 * The card then offers the one action that is still possible: accept or decline
 * an invitation, join a waiting room, or leave. A started, finished or cancelled
 * room offers no join, because the database would refuse it.
 */
export function ConnectionGameRoomPreview({
  room,
  code,
}: {
  room: ConnectionGameRoom;
  code: string;
}) {
  const status = room.viewer.status;
  const waiting = room.game.status === "waiting";
  const full = room.joinedCount >= room.maxPlayers;
  const removed = status === "removed";
  const invited = status === "invited";
  const canJoin = waiting && !full && !removed && !invited;

  const title = removed
    ? "This link no longer works for you"
    : invited
      ? "You're invited to a Connection Game"
      : waiting
        ? "A Connection Game room is open"
        : room.game.status === "finished"
          ? "This game has finished"
          : room.game.status === "cancelled"
            ? "This room was cancelled"
            : "This game has already started";

  return (
    <div className="flex flex-col gap-4">
      <section className="overflow-hidden rounded-3xl bg-slate-900 text-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)]">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-300">
              Room {formatGameCode(room.game.code)}
            </p>
            <Badge tone={waiting ? "warning" : "outline"} className="border-white/20 bg-white/10 text-white">
              {gameStatusLabel(room.game.status)}
            </Badge>
          </div>

          <h2 className="mt-3 text-2xl font-semibold leading-tight tracking-tight">{title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {removed
              ? "The host removed you from this room. Ask them for a new room if you would still like to play."
              : invited
                ? "The host saved you a place. Accept and the room will show you the deck when the game starts."
                : waiting
                  ? full
                    ? "The room has reached its eight-player limit. Ask the host to open another room."
                    : "The host is waiting for players. Joining puts you on the guest list; the game does not start until the host says so."
                  : "You can see that the room exists, but its questions and answers belong to the players who joined before it started."}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-white/10 pt-4 text-sm text-slate-300">
            <span className="flex items-center gap-2">
              <Avatar name={room.host.displayName} src={room.host.avatarUrl} size="sm" />
              Hosted by{" "}
              {room.host.username ? (
                <Link
                  href={profileHref(room.host.username)}
                  className="font-medium text-white underline-offset-2 hover:underline"
                  dir="auto"
                >
                  {room.host.displayName}
                </Link>
              ) : (
                <span className="font-medium text-white">{room.host.displayName}</span>
              )}
            </span>
            <span className="flex items-center gap-1.5">
              <Users aria-hidden="true" className="size-4" />
              {playerCountLabel(room.joinedCount)}
            </span>
            <span className="flex items-center gap-1.5">
              <Lock aria-hidden="true" className="size-4" />
              {room.game.roundCount} rounds
            </span>
          </div>
        </div>
      </section>

      {removed ? (
        <Alert tone="error">
          {matchNamedError("GAME_MEMBER_REMOVED") ??
            "The host removed you from this game, so the link no longer works for you."}
        </Alert>
      ) : null}

      {invited ? (
        <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
          <div className="flex items-start gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
              <Mail aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <h3 className="text-base font-semibold text-slate-900">
                {waiting ? "Accept the invitation?" : "The invitation can no longer be accepted"}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {waiting
                  ? "Accepting adds you to the room. Declining removes the invitation; you can still join from a fresh link while the room waits."
                  : "The game started before you accepted, so the host would need to invite you to another room. You can still dismiss this invitation."}
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {waiting ? (
              <form action={respondConnectionGameInvitationAction}>
                <input type="hidden" name="gameId" value={room.game.id} />
                <input type="hidden" name="code" value={code} />
                <input type="hidden" name="answer" value="accept" />
                <SubmitButton pendingLabel="Accepting…">
                  Accept invitation
                  <ArrowRight aria-hidden="true" className="size-4" />
                </SubmitButton>
              </form>
            ) : null}

            <form action={respondConnectionGameInvitationAction}>
              <input type="hidden" name="gameId" value={room.game.id} />
              <input type="hidden" name="code" value={code} />
              <input type="hidden" name="answer" value="decline" />
              <SubmitButton variant="outline" pendingLabel="Declining…">
                <X aria-hidden="true" className="size-4" />
                Decline
              </SubmitButton>
            </form>
          </div>
        </section>
      ) : null}

      {canJoin ? (
        <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
          {status === "declined" ? (
            <p className="mb-3 text-sm text-slate-600">
              You declined this invitation earlier. The room still has a place if you changed your
              mind.
            </p>
          ) : null}
          <form action={joinConnectionGameAction} className="flex flex-wrap items-center gap-3">
            <input type="hidden" name="code" value={code} />
            <SubmitButton pendingLabel="Joining…">
              Join this room
              <ArrowRight aria-hidden="true" className="size-4" />
            </SubmitButton>
            <p className="text-xs text-slate-500">You join as a player. The host starts the game.</p>
          </form>
        </section>
      ) : null}

      <p className="text-center text-sm">
        <ButtonLink href="/irl/connection-game" variant="ghost">
          Back to the Connection Game lobby
        </ButtonLink>
      </p>
    </div>
  );
}
