import Link from "next/link";
import { ArrowRight, PartyPopper, RotateCcw, Trophy, X } from "lucide-react";
import { restartConnectionGameAction } from "@/features/connection-game/actions";
import { ConnectionGameAnswerCard } from "@/features/connection-game/components/answer-card";
import { GameActionButton } from "@/features/connection-game/components/game-action-button";
import {
  formatGameCode,
  gameStatusLabel,
  playerCountLabel,
} from "@/features/connection-game/rules";
import type {
  ConnectionGameRoom,
  ConnectionGameRoundSummary,
} from "@/features/connection-game/types";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { profileHref } from "@/lib/username";

/**
 * The end of a game.
 *
 * Both outcomes are shown from the same read: a finished room has every round
 * revealed, a cancelled one keeps whatever the room had already seen. Nothing
 * is scored and no winner is invented — the page lists what people wrote.
 *
 * Replaying is host-only and happens in the same room: the guest list survives,
 * the deck and answers do not. That is why a member who stays on this page sees
 * the room turn back into a waiting room instead of being sent to a new code.
 */
export function ConnectionGameResults({
  room,
  code,
  viewerId,
}: {
  room: ConnectionGameRoom;
  code: string;
  viewerId: string;
}) {
  const cancelled = room.game.status === "cancelled";
  const finished = room.game.status === "finished";
  const totalAnswers = room.rounds.reduce((sum, round) => sum + round.answers.length, 0);
  const playedRounds = room.rounds.filter((round) => round.status === "revealed").length;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              Room {formatGameCode(room.game.code)}
            </p>
            <h2 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight text-slate-900">
              {cancelled ? (
                <X aria-hidden="true" className="size-6 text-red-500" />
              ) : (
                <PartyPopper aria-hidden="true" className="size-6 text-brand-700" />
              )}
              {cancelled ? "The room was cancelled" : "That's a wrap"}
            </h2>
          </div>
          <Badge tone={cancelled ? "danger" : "brand"}>{gameStatusLabel(room.game.status)}</Badge>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          {cancelled
            ? "The host closed this room before the deck finished. The answers that were already revealed are still here; anything that had not been revealed stays private."
            : `Every question has been answered. ${totalAnswers} ${
                totalAnswers === 1 ? "answer" : "answers"
              } across ${playedRounds} ${playedRounds === 1 ? "round" : "rounds"}. No scores, no winner — the point was the conversation.`}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-sm text-slate-600">
          <span className="flex items-center gap-2">
            <Avatar name={room.host.displayName} src={room.host.avatarUrl} size="sm" />
            Hosted by{" "}
            {room.host.username ? (
              <Link
                href={profileHref(room.host.username)}
                className="font-medium text-brand-800 underline-offset-2 hover:underline"
                dir="auto"
              >
                {room.host.displayName}
              </Link>
            ) : (
              <span className="font-medium text-slate-900">{room.host.displayName}</span>
            )}
          </span>
          <span>{playerCountLabel(room.joinedCount)}</span>
          <span>
            {room.game.roundCount} {room.game.roundCount === 1 ? "round" : "rounds"} planned
          </span>
        </div>
      </section>

      {cancelled ? (
        <Alert tone="info">
          A cancelled room is kept visible so everybody sees the same ending. The host can open it
          again below; the guest list is kept.
        </Alert>
      ) : null}

      {room.rounds.length > 0 ? (
        <section className="flex flex-col gap-3" aria-labelledby="connection-game-results-rounds">
          <h2
            id="connection-game-results-rounds"
            className="text-lg font-semibold tracking-tight text-slate-900"
          >
            {cancelled ? "What the room had answered" : "The rounds"}
          </h2>

          {room.rounds.map((round) => (
            <RoundResult key={round.number} round={round} viewerId={viewerId} />
          ))}
        </section>
      ) : (
        <Alert tone="info">No rounds were played in this room.</Alert>
      )}

      <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
            {finished ? (
              <RotateCcw aria-hidden="true" className="size-5" />
            ) : (
              <ArrowRight aria-hidden="true" className="size-5" />
            )}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">
              {room.viewer.isHost ? "Play again in this room" : "Waiting for the host"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              {room.viewer.isHost
                ? "The guest list stays. The deck and every answer are cleared, and the room returns to its waiting state so you can invite the same people again."
                : "The host can open this room again with the same people. Stay here and it will become a waiting room."}
            </p>
          </div>
        </div>

        {room.viewer.isHost ? (
          <div className="mt-4">
            <GameActionButton
              action={restartConnectionGameAction}
              gameId={room.game.id}
              code={code}
              label="Play again"
              pendingLabel="Clearing the deck…"
              icon={<Trophy aria-hidden="true" className="size-4" />}
              showSuccess
            />
          </div>
        ) : null}
      </section>
    </div>
  );
}

function RoundResult({
  round,
  viewerId,
}: {
  round: ConnectionGameRoundSummary;
  viewerId: string;
}) {
  return (
    <article className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
      <p className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        Round {round.number}
        {round.theme ? <Badge tone="neutral">{round.theme}</Badge> : null}
        {round.status === "collecting" ? <Badge tone="warning">Not revealed</Badge> : null}
      </p>
      <h3 className="mt-2 text-base font-semibold leading-snug text-slate-900" dir="auto">
        {round.promptText}
      </h3>

      {round.status === "collecting" ? (
        <p className="mt-3 text-sm text-slate-600">
          The room closed before this round was revealed, so its answers stay private.
        </p>
      ) : round.answers.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-2">
          {round.answers.map((answer) => (
            <ConnectionGameAnswerCard
              key={answer.userId}
              answer={answer}
              isViewer={answer.userId === viewerId}
            />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-slate-600">Nobody answered this round.</p>
      )}
    </article>
  );
}
