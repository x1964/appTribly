import Link from "next/link";
import { Crown, Hash, Play, Sparkles } from "lucide-react";
import { startConnectionGameAction } from "@/features/connection-game/actions";
import { ConnectionGameInvitePanel } from "@/features/connection-game/components/invite-panel";
import { ConnectionGamePlayers } from "@/features/connection-game/components/player-list";
import { ConnectionGameRoomControls } from "@/features/connection-game/components/room-controls";
import { ShareRoom } from "@/features/connection-game/components/share-room";
import { GameActionButton } from "@/features/connection-game/components/game-action-button";
import {
  canInvite,
  canStartRoom,
  formatGameCode,
  playerCountLabel,
  waitingSentence,
} from "@/features/connection-game/rules";
import type { ConnectionGameRoom } from "@/features/connection-game/types";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { profileHref } from "@/lib/username";

/**
 * The waiting room.
 *
 * It answers four questions in the order they are asked: which room is this,
 * who is here, how do I bring somebody, and can we start. Everything drawn is
 * the database's answer; the Start button is disabled from `canStartRoom()`,
 * which repeats the room's own `canStart` against the live count, so a player
 * who left in the last second cannot produce a doomed request.
 *
 * Sharing is not host-only — any member in the room can hand the link on — but
 * invitations by name are, because that is the function's rule.
 */
export function ConnectionGameWaitingRoom({
  room,
  code,
  viewerId,
  shareUrl,
  qrSvg,
}: {
  room: ConnectionGameRoom;
  code: string;
  viewerId: string;
  shareUrl: string;
  qrSvg: string | null;
}) {
  const startable = canStartRoom(room);
  const slots = Math.max(room.maxPlayers - room.players.length, 0);

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Hash aria-hidden="true" className="size-3.5" />
              Room code
            </p>
            <p
              className="mt-1 font-mono text-2xl font-semibold tracking-[0.14em] text-slate-900"
              dir="ltr"
            >
              {formatGameCode(room.game.code)}
            </p>
          </div>
          <Badge tone="warning">{room.game.roundCount} rounds</Badge>
        </div>

        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
          <Avatar name={room.host.displayName} src={room.host.avatarUrl} size="md" />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Crown aria-hidden="true" className="size-3.5 text-amber-500" />
              Host
            </p>
            {room.host.username ? (
              <Link
                href={profileHref(room.host.username)}
                className="font-medium text-slate-900 underline-offset-2 hover:underline"
                dir="auto"
              >
                {room.host.displayName}
              </Link>
            ) : (
              <p className="font-medium text-slate-900" dir="auto">
                {room.host.displayName}
              </p>
            )}
          </div>
          <span className="ms-auto text-sm text-slate-500">
            {playerCountLabel(room.joinedCount)}
          </span>
        </div>

        <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm leading-relaxed text-brand-900">
          {waitingSentence(room.joinedCount)}
        </p>
      </section>

      <ConnectionGamePlayers room={room} code={code} viewerId={viewerId} />

      <ShareRoom url={shareUrl} qrSvg={qrSvg} />

      {room.viewer.isHost && canInvite(room) ? (
        <ConnectionGameInvitePanel gameId={room.game.id} slots={slots} />
      ) : null}

      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-900">
            <Sparkles aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              {room.viewer.isHost ? "Ready when the room is" : "Waiting for the host"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {room.viewer.isHost
                ? "The deck opens on round one for everybody at once. Nobody sees another person's answer until you reveal the round."
                : "The host starts the game. The room updates itself; you can leave this page open."}
            </p>
          </div>
        </div>

        {room.viewer.isHost ? (
          <div className="mt-4 flex flex-col gap-2">
            <GameActionButton
              action={startConnectionGameAction}
              gameId={room.game.id}
              code={code}
              label="Start the game"
              pendingLabel="Dealing the deck…"
              icon={<Play aria-hidden="true" className="size-4" />}
              disabled={!startable}
              showSuccess
              formClassName="flex flex-col gap-2"
            />
            {!startable ? (
              <Alert tone="info">
                A game needs the host and at least one other joined player. Share the link, or invite
                somebody by name.
              </Alert>
            ) : (
              <p className="text-xs text-slate-500">
                Starting now deals {room.game.roundCount} questions. Pending invitations stay
                pending; somebody who has not joined cannot join after the start.
              </p>
            )}
          </div>
        ) : null}

        <div className="mt-5 border-t border-slate-100 pt-4">
          <ConnectionGameRoomControls room={room} code={code} />
        </div>
      </section>
    </div>
  );
}
