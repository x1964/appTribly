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
  playerCountLabel,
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
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";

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
    <div className="flex flex-col gap-6">
      {lobby.failed ? (
        <Alert tone="error">
          We could not load your rooms just now. Refresh the page to try again; starting a new room
          also works while the lobby is unavailable.
        </Alert>
      ) : null}

      <section
        aria-labelledby="connection-game-start"
        className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-900">
            <Sparkles aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2 id="connection-game-start" className="text-base font-semibold text-slate-900">
              Start a room
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              Everybody answers the same question privately, then the host reveals the room&apos;s
              answers together. Two to eight people; no scores.
            </p>
          </div>
        </div>

        <form action={createConnectionGameAction} className="mt-4 flex flex-col gap-4">
          <fieldset>
            <legend className="text-sm font-medium text-slate-800">How many rounds?</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {CONNECTION_GAME_ROUND_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer flex-col gap-0.5 rounded-2xl border border-slate-200 p-3 transition-colors hover:border-slate-300 hover:bg-slate-50 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50"
                >
                  <input
                    type="radio"
                    name="rounds"
                    value={option.value}
                    defaultChecked={option.value === CONNECTION_GAME_DEFAULT_ROUNDS}
                    className="sr-only"
                  />
                  <span className="text-sm font-semibold text-slate-900">{option.label}</span>
                  <span className="text-xs text-slate-500">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton pendingLabel="Opening the room…">
              <Plus aria-hidden="true" className="size-4" />
              Open a room
            </SubmitButton>
            <p className="text-xs text-slate-500">
              You can host one live room at a time. Opening again returns to it.
            </p>
          </div>
        </form>
      </section>

      {lobby.invitations.length > 0 ? (
        <section aria-labelledby="connection-game-invitations">
          <h2
            id="connection-game-invitations"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Invitations
          </h2>
          <div className="mt-2 flex flex-col gap-2">
            {lobby.invitations.map((game) => (
              <InvitationCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      ) : null}

      {lobby.active.length > 0 ? (
        <section aria-labelledby="connection-game-active">
          <h2
            id="connection-game-active"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            Your rooms
          </h2>
          <div className="mt-2 flex flex-col gap-2">
            {lobby.active.map((game) => (
              <RoomCard key={game.id} game={game} />
            ))}
          </div>
        </section>
      ) : null}

      {lobby.recent.length > 0 ? (
        <details className="group rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-800 marker:hidden">
            <Clock aria-hidden="true" className="size-4 text-slate-500" />
            Recent rooms
            <Badge tone="neutral" className="ms-1">
              {lobby.recent.length}
            </Badge>
            <span className="ms-auto text-xs font-normal text-slate-500 group-open:hidden">
              Show
            </span>
          </summary>
          <div className="mt-3 flex flex-col gap-2">
            {lobby.recent.map((game) => (
              <RoomCard key={game.id} game={game} />
            ))}
          </div>
        </details>
      ) : null}

      {!hasAnything && !lobby.failed ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white/60 px-6 py-10 text-center">
          <p className="text-base font-semibold text-slate-900">No rooms yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
            Open a room above and share its link, or use the card below when everybody is already at
            the same table.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function InvitationCard({ game }: { game: ConnectionGameSummary }) {
  return (
    <article className="rounded-3xl bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
      <div className="flex items-start gap-3">
        <Avatar name={game.host.displayName} src={game.host.avatarUrl} size="md" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {game.host.displayName} invited you
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {game.roundCount} rounds · {playerCountLabel(game.joinedCount)} · room{" "}
            <span className="font-mono">{formatGameCode(game.code)}</span>
          </p>
        </div>
        <Badge tone="warning">Invitation</Badge>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <form action={respondConnectionGameInvitationAction}>
          <input type="hidden" name="gameId" value={game.id} />
          <input type="hidden" name="code" value={game.code} />
          <input type="hidden" name="answer" value="accept" />
          <SubmitButton size="sm" pendingLabel="Accepting…">
            <Check aria-hidden="true" className="size-4" />
            Accept
          </SubmitButton>
        </form>

        <form action={respondConnectionGameInvitationAction}>
          <input type="hidden" name="gameId" value={game.id} />
          <input type="hidden" name="code" value={game.code} />
          <input type="hidden" name="answer" value="decline" />
          <SubmitButton size="sm" variant="outline" pendingLabel="Declining…">
            <X aria-hidden="true" className="size-4" />
            Decline
          </SubmitButton>
        </form>

        <ButtonLink
          href={`${CONNECTION_GAME_PATH}/${game.code}`}
          size="sm"
          variant="ghost"
          className="ms-auto"
        >
          Look first
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </ButtonLink>
      </div>
    </article>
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
      ? `Round ${Math.max(game.currentRound, 1)} of ${game.roundCount} · ${playerCountLabel(
          game.joinedCount,
        )}`
      : game.status === "waiting"
        ? `${playerCountLabel(game.joinedCount)} · ${game.roundCount} rounds`
        : `${game.roundCount} rounds · ${playerCountLabel(game.joinedCount)}`;

  return (
    <Link
      href={`${CONNECTION_GAME_PATH}/${game.code}`}
      className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_24px_-22px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 transition hover:bg-slate-50"
    >
      <Avatar name={game.host.displayName} src={game.host.avatarUrl} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-slate-900">
          {game.host.displayName}&apos;s room
        </span>
        <span className="block truncate text-xs text-slate-500">
          <span className="font-mono">{formatGameCode(game.code)}</span> · {detail}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <Badge tone={STATUS_TONES[game.status]}>{gameStatusLabel(game.status)}</Badge>
        <Badge tone="outline" className={cn(game.role === "host" && "border-brand-200 text-brand-800")}>
          {game.role === "host" ? "You host" : "You play"}
        </Badge>
      </span>
      <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-slate-300" />
    </Link>
  );
}
