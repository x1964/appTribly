import { LogOut, X } from "lucide-react";
import {
  cancelConnectionGameAction,
  leaveConnectionGameAction,
} from "@/features/connection-game/actions";
import type { ConnectionGameRoom } from "@/features/connection-game/types";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/**
 * Leave and close, the two ways out of a room.
 *
 * They are different promises, so they have different buttons and different
 * confirmations. Leaving does not punish anybody: the host's seat transfers to
 * the earliest joined player, and an empty waiting room is deleted. Closing ends
 * the room for everybody and keeps it visible so each client can read the same
 * terminal state. The database performs both; this component only asks first.
 */
export function ConnectionGameRoomControls({
  room,
  code,
}: {
  room: ConnectionGameRoom;
  code: string;
}) {
  const playing = room.game.status === "playing";
  const host = room.viewer.isHost;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <ConfirmDialog
        trigger="Leave room"
        icon={<LogOut aria-hidden="true" className="size-4" />}
        title={host ? "Leave this room as host?" : "Leave this room?"}
        description={
          host
            ? `The earliest joined player becomes the host${
                room.joinedCount <= 1
                  ? ", but you are the only one here, so the room is deleted"
                  : playing && room.joinedCount <= 2
                    ? ", and the room closes because only one player would remain"
                    : ""
              }. Your answers in this room are removed.`
            : playing
              ? "Your seat and your answers in this room are removed. If fewer than two players remain, the room closes."
              : "Your seat is removed. You can join another room from the lobby."
        }
        confirmLabel="Leave room"
        pendingLabel="Leaving…"
        action={leaveConnectionGameAction}
        hiddenFields={{ gameId: room.game.id, code }}
        triggerVariant="outline"
      />

      {host ? (
        <ConfirmDialog
          trigger="Close room"
          icon={<X aria-hidden="true" className="size-4" />}
          title="Close this room for everyone?"
          description="The game stops and nobody can join it. It stays visible as cancelled so every player sees the same ending; from there you can open it again with the same guest list."
          confirmLabel="Close room"
          pendingLabel="Closing…"
          action={cancelConnectionGameAction}
          hiddenFields={{ gameId: room.game.id, code }}
          triggerVariant="danger"
          variant="danger"
        />
      ) : null}
    </div>
  );
}
