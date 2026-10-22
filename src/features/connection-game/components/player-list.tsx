import Link from "next/link";
import { Clock, Crown, UserMinus, Users } from "lucide-react";
import { removeConnectionGamePlayerAction } from "@/features/connection-game/actions";
import {
  invitedPlayers,
  joinedPlayers,
  playerCountLabel,
  playerStatusLabel,
} from "@/features/connection-game/rules";
import type { ConnectionGamePlayer, ConnectionGameRoom } from "@/features/connection-game/types";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { profileHref } from "@/lib/username";

/**
 * The guest list.
 *
 * Joined players come first, with the host marked; pending invitations follow,
 * because "who is here" and "who has not answered yet" are different questions.
 * The list is read from `connection_game_state()`, so a refresh, a reconnect and
 * a second tab all draw the same people.
 *
 * A host may remove anybody except themselves. Removal is a state, not a
 * deletion: the person cannot rejoin this room, which the confirmation says
 * before the button is pressed. A player can always leave through the room
 * controls instead.
 */
export function ConnectionGamePlayers({
  room,
  code,
  viewerId,
}: {
  room: ConnectionGameRoom;
  code: string;
  viewerId: string;
}) {
  const joined = joinedPlayers(room.players);
  const invited = invitedPlayers(room.players);
  const canManage = room.viewer.isHost && (room.game.status === "waiting" || room.game.status === "playing");

  return (
    <section
      aria-labelledby="connection-game-players"
      className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
            <Users aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h2 id="connection-game-players" className="text-base font-semibold text-slate-900">
              In the room
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {playerCountLabel(room.joinedCount)} of {room.maxPlayers} places.
            </p>
          </div>
        </div>
      </div>

      <ul className="mt-4 flex flex-col gap-1">
        {joined.map((player) => (
          <PlayerRow
            key={player.userId}
            player={player}
            viewerId={viewerId}
            canManage={canManage}
            gameId={room.game.id}
            code={code}
          />
        ))}
      </ul>

      {invited.length > 0 ? (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <Clock aria-hidden="true" className="size-3.5" />
            Invited, not joined yet
          </h3>
          <ul className="mt-2 flex flex-col gap-1">
            {invited.map((player) => (
              <PlayerRow
                key={player.userId}
                player={player}
                viewerId={viewerId}
                canManage={canManage}
                gameId={room.game.id}
                code={code}
              />
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}

function PlayerRow({
  player,
  viewerId,
  canManage,
  gameId,
  code,
}: {
  player: ConnectionGamePlayer;
  viewerId: string;
  canManage: boolean;
  gameId: string;
  code: string;
}) {
  const isViewer = player.userId === viewerId;
  const isHost = player.role === "host";
  const displayName = isViewer ? `${player.displayName} (you)` : player.displayName;

  return (
    <li className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
      <Avatar name={player.displayName} src={player.avatarUrl} size="sm" />

      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          {player.username ? (
            <Link
              href={profileHref(player.username)}
              className="truncate text-sm font-medium text-slate-900 underline-offset-2 hover:underline"
              dir="auto"
            >
              {displayName}
            </Link>
          ) : (
            <span className="truncate text-sm font-medium text-slate-900" dir="auto">
              {displayName}
            </span>
          )}
          {isHost ? (
            <Crown aria-hidden="true" className="size-3.5 shrink-0 text-amber-500" />
          ) : null}
        </span>
        <span className="block truncate text-xs text-slate-500">
          {isHost ? "Host" : "Player"}
          {player.status === "invited" ? ` · ${playerStatusLabel(player.status).toLowerCase()}` : ""}
        </span>
      </span>

      {canManage && !isHost ? (
        <ConfirmDialog
          trigger="Remove"
          icon={<UserMinus aria-hidden="true" className="size-3.5" />}
          title={`Remove ${player.displayName}?`}
          description={
            player.status === "invited"
              ? "The invitation is withdrawn. They cannot accept the link or rejoin this room themselves; you can invite them again from the search if you change your mind."
              : "Their seat and their answers in this room are removed. If the game is running and fewer than two players remain, the room closes. They cannot rejoin from the link; you can invite them again from the search."
          }
          confirmLabel="Remove"
          pendingLabel="Removing…"
          action={removeConnectionGamePlayerAction}
          hiddenFields={{ gameId, code, memberId: player.userId }}
          triggerVariant="ghost"
          triggerSize="sm"
          triggerClassName="shrink-0 text-slate-500"
        />
      ) : player.status === "invited" ? (
        <Badge tone="outline" className="shrink-0">
          {isViewer ? "You" : "Invited"}
        </Badge>
      ) : null}
    </li>
  );
}
