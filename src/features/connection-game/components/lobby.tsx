import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import {
  createConnectionGameAction,
  respondConnectionGameInvitationAction,
} from "@/features/connection-game/actions";
import {
  formatGameCode,
  gameStatusLabel,
} from "@/features/connection-game/rules";
import type {
  ConnectionGameLobby as ConnectionGameLobbyData,
  ConnectionGameSummary,
} from "@/features/connection-game/types";
import {
  CONNECTION_GAME_DEFAULT_ROUNDS,
  CONNECTION_GAME_PATH,
  CONNECTION_GAME_ROUND_OPTIONS,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";

/**
 * The lobby: start a room, answer an invitation, return to one.
 *
 * Every card is a row the database returned for this member, and every count is
 * the function's count. When the read fails the screen says so instead of
 * drawing an empty lobby: "no games" and "we could not ask" are different
 * answers, and only one of them means nobody invited you.
 *
 * The create form is a plain form with a Server Action. Pressing it twice is
 * safe because `create_connection_game()` returns the host's existing waiting
 * room instead of opening a second one.
 */
export function ConnectionGameLobby({ lobby }: { lobby: ConnectionGameLobbyData }) {
  const hasAnything =
    lobby.invitations.length > 0 || lobby.active.length > 0 || lobby.recent.length > 0;

  return (
    <div className="flex flex-col gap-4">
      {lobby.failed ? (
        <Alert tone="error">
          We could not load your rooms just now. Refresh the page to try again; starting a new room
          also works while the lobby is unavailable.
        </Alert>
      ) : null}

      {/* All rooms in one card */}
      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
        <div className="flex items-center gap-3">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-900">
            <Sparkles aria-hidden="true" className="size-4" />
          </span>
          <h2 className="text-base font-semibold text-slate-900">Your game rooms</h2>
        </div>

        {/* Start a room form */}
        <form action={createConnectionGameAction} className="mt-4 flex flex-col gap-3">
          <fieldset>
            <legend className="text-xs font-medium text-slate-600">Rounds</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {CONNECTION_GAME_ROUND_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer flex-col gap-0.5 rounded-xl border border-slate-200 p-2 transition-colors hover:border-slate-300 hover:bg-slate-50 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50"
                >
                  <input
                    type="radio"
                    name="rounds"
                    value={option.value}
                    defaultChecked={option.value === CONNECTION_GAME_DEFAULT_ROUNDS}
                    className="sr-only"
                  />
                  <span className="text-xs font-semibold text-slate-900">{option.label}</span>
                  <span className="text-[11px] text-slate-500">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex items-center gap-3">
            <SubmitButton size="sm" pendingLabel="Opening…">
              <Plus aria-hidden="true" className="size-3.5" />
              New room
            </SubmitButton>
            <p className="text-[11px] text-slate-400">
              One live room at a time
            </p>
          </div>
        </form>

        {/* Invitations */}
        {lobby.invitations.length > 0 ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Invitations ({lobby.invitations.length})
            </h3>
            <div className="mt-2 flex flex-col gap-2">
              {lobby.invitations.map((game) => (
                <InvitationCard key={game.id} game={game} />
              ))}
            </div>
          </div>
        ) : null}

        {/* Active rooms */}
        {lobby.active.length > 0 ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Active ({lobby.active.length})
            </h3>
            <div className="mt-2 flex flex-col gap-2">
              {lobby.active.map((game) => (
                <RoomCard key={game.id} game={game} />
              ))}
            </div>
          </div>
        ) : null}

        {/* Recent rooms */}
        {lobby.recent.length > 0 ? (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <details className="group">
              <summary className="flex cursor-pointer list-none items-center gap-2 text-xs font-semibold text-slate-600 marker:hidden">
                <Clock aria-hidden="true" className="size-3.5" />
                Recent ({lobby.recent.length})
                <span className="ms-auto text-[11px] font-normal text-slate-400 group-open:hidden">
                  Show
                </span>
              </summary>
              <div className="mt-2 flex flex-col gap-2">
                {lobby.recent.map((game) => (
                  <RoomCard key={game.id} game={game} />
                ))}
              </div>
            </details>
          </div>
        ) : null}

        {/* Empty state */}
        {!hasAnything && !lobby.failed ? (
          <p className="mt-4 text-center text-xs text-slate-500">
            No rooms yet. Create one above or play at the table below.
          </p>
        ) : null}
      </section>
    </div>
  );
}

function InvitationCard({ game }: { game: ConnectionGameSummary }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2">
      <Avatar name={game.host.displayName} src={game.host.avatarUrl} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-slate-900">
          {game.host.displayName}
        </p>
        <p className="truncate text-[11px] text-slate-500">
          {game.roundCount} rounds · {formatGameCode(game.code)}
        </p>
      </div>
      <div className="flex items-center gap-1">
        <form action={respondConnectionGameInvitationAction}>
          <input type="hidden" name="gameId" value={game.id} />
          <input type="hidden" name="code" value={game.code} />
          <input type="hidden" name="answer" value="accept" />
          <SubmitButton size="sm" pendingLabel="…" className="h-7 px-2 text-[11px]">
            <Check aria-hidden="true" className="size-3" />
          </SubmitButton>
        </form>
        <form action={respondConnectionGameInvitationAction}>
          <input type="hidden" name="gameId" value={game.id} />
          <input type="hidden" name="code" value={game.code} />
          <input type="hidden" name="answer" value="decline" />
          <SubmitButton size="sm" variant="outline" pendingLabel="…" className="h-7 px-2 text-[11px]">
            <X aria-hidden="true" className="size-3" />
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}

const STATUS_TONES = {
  waiting: "warning",
  playing: "brand",
  finished: "neutral",
  cancelled: "danger",
} as const;

function RoomCard({ game }: { game: ConnectionGameSummary }) {
  const detail =
    game.status === "playing"
      ? `R${game.currentRound}/${game.roundCount}`
      : game.status === "waiting"
        ? `${game.roundCount} rounds`
        : `${game.roundCount} rounds`;

  return (
    <Link
      href={`${CONNECTION_GAME_PATH}/${game.code}`}
      className="flex items-center gap-2 rounded-xl bg-slate-50 p-2 transition hover:bg-slate-100"
    >
      <Avatar name={game.host.displayName} src={game.host.avatarUrl} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-slate-900">
          {game.host.displayName}
        </span>
        <span className="block truncate text-[11px] text-slate-500">
          {formatGameCode(game.code)} · {detail}
        </span>
      </span>
      <Badge tone={STATUS_TONES[game.status]} className="text-[10px]">
        {gameStatusLabel(game.status)}
      </Badge>
      <ArrowRight aria-hidden="true" className="size-3 shrink-0 text-slate-400" />
    </Link>
  );
}
