import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Hourglass,
  Lock,
  Trophy,
} from "lucide-react";
import {
  advanceConnectionGameAction,
  revealConnectionGameRoundAction,
} from "@/features/connection-game/actions";
import { AnswerForm } from "@/features/connection-game/components/answer-form";
import { ConnectionGameAnswerCard } from "@/features/connection-game/components/answer-card";
import { GameActionButton } from "@/features/connection-game/components/game-action-button";
import { ConnectionGameRoomControls } from "@/features/connection-game/components/room-controls";
import {
  allPlayersAnswered,
  answerForUser,
  canAdvanceRound,
  canRevealRound,
  formatGameCode,
  isLastRound,
  joinedPlayers,
  playerCountLabel,
  roundProgress,
  waitingOnPlayers,
} from "@/features/connection-game/rules";
import type {
  ConnectionGameRoom,
  ConnectionGameRoundSummary,
} from "@/features/connection-game/types";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";

/**
 * The round in progress.
 *
 * Until the host reveals, the room knows *that* somebody answered (the count and
 * the names in `answeredUserIds`) but the words returned by the function are
 * only the viewer's own. After the reveal, every answer is drawn at once. There
 * is no local copy of either: both states come from the same server render, and
 * Realtime only triggers another one.
 *
 * The answer composer is keyed by round, so moving to the next prompt starts
 * with an empty field rather than carrying the previous answer into a question
 * it does not belong to.
 */
export function ConnectionGameRoundBoard({
  room,
  code,
  viewerId,
}: {
  room: ConnectionGameRoom;
  code: string;
  viewerId: string;
}) {
  const round = room.round;
  const progress = roundProgress(room.game.currentRound, room.game.roundCount);
  const ownAnswer = answerForUser(round, viewerId);
  const everyoneAnswered = allPlayersAnswered(round, room.joinedCount);
  const waiting = waitingOnPlayers(room.players, round);
  const earlier = room.rounds.filter(
    (summary) => round !== null && summary.number < round.number,
  );

  if (!round) {
    return (
      <Alert tone="warning">
        This round could not be read. Refresh the room; if it stays empty, the host can close the
        room and start again.
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="overflow-hidden rounded-3xl bg-slate-900 text-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)]">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-brand-300">
              Round {round.number} of {room.game.roundCount}
            </p>
            <div className="flex items-center gap-2">
              <Badge tone="outline" className="border-white/20 bg-white/10 text-white">
                {round.theme || "Question"}
              </Badge>
              <Badge
                tone={round.status === "revealed" ? "brand" : "warning"}
                className="border-white/10"
              >
                {round.status === "revealed" ? "Revealed" : "Collecting"}
              </Badge>
            </div>
          </div>

          <p
            aria-live="polite"
            className="mt-5 min-h-24 text-xl font-semibold leading-snug tracking-tight sm:text-2xl"
            dir="auto"
          >
            {round.promptText}
          </p>

          <div className="mt-6">
            <div className="flex items-center justify-between gap-3 text-xs text-slate-300">
              <span>
                {round.answerCount} of {room.joinedCount} answered
              </span>
              <span className="tabular-nums">
                {progress.current} / {progress.total}
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Round progress"
              aria-valuemin={1}
              aria-valuemax={progress.total}
              aria-valuenow={progress.current}
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/15"
            >
              <div
                className="h-full rounded-full bg-brand-400 transition-[width]"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-white/5 px-5 py-3 text-xs text-slate-300">
          <span className="flex items-center gap-1.5">
            <Lock aria-hidden="true" className="size-3.5" />
            Room {formatGameCode(room.game.code)}
          </span>
          <span>{playerCountLabel(room.joinedCount)} in the room</span>
        </div>
      </section>

      {round.status === "collecting" ? (
        <>
          <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
                <Lock aria-hidden="true" className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">
                  {ownAnswer ? "Your answer" : "Write your answer"}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {ownAnswer
                    ? "You can change this until the host reveals the round."
                    : "Only you can read this until the host reveals the round. Then everybody sees it together."}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <AnswerForm
                key={`${room.game.id}:${round.number}`}
                gameId={room.game.id}
                code={code}
                round={round.number}
                existingAnswer={ownAnswer?.answer}
              />
            </div>
          </section>

          <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <Hourglass aria-hidden="true" className="size-4 text-slate-500" />
              Who has answered
            </h2>

            <ul className="mt-3 flex flex-col gap-1">
              {joinedPlayers(room.players).map((player) => {
                const answered = round.answeredUserIds.includes(player.userId);
                return (
                  <li
                    key={player.userId}
                    className="flex items-center gap-3 rounded-xl px-1 py-1.5"
                  >
                    <Avatar name={player.displayName} src={player.avatarUrl} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm text-slate-800" dir="auto">
                      {player.displayName}
                      {player.userId === viewerId ? " (you)" : ""}
                    </span>
                    {answered ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-800">
                        <Check aria-hidden="true" className="size-3.5" />
                        Answered
                      </span>
                    ) : (
                      <span className="text-xs text-slate-500">Thinking…</span>
                    )}
                  </li>
                );
              })}
            </ul>

            {everyoneAnswered ? (
              <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-brand-50 p-3 text-sm font-medium text-brand-900">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Everyone has answered.
              </p>
            ) : waiting.length > 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Waiting on {waiting.length === 1 ? waiting[0]?.displayName : `${waiting.length} players`}.
                The host can reveal without them if the conversation is ready.
              </p>
            ) : null}
          </section>

          {room.viewer.isHost ? (
            <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-900">
                  <Eye aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">Reveal the answers</h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {everyoneAnswered
                      ? "Everybody has written something. Revealing shows every answer to the room."
                      : "You can wait for the others, or reveal now and let the missing answers stay unwritten."}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <GameActionButton
                  action={revealConnectionGameRoundAction}
                  gameId={room.game.id}
                  code={code}
                  label={everyoneAnswered ? "Reveal answers" : "Reveal anyway"}
                  pendingLabel="Revealing…"
                  icon={<Eye aria-hidden="true" className="size-4" />}
                  disabled={!canRevealRound(room)}
                  showSuccess
                />
              </div>
            </section>
          ) : (
            <p className="text-center text-xs text-slate-500">
              The host reveals the answers when the room is ready. This page updates itself.
            </p>
          )}
        </>
      ) : (
        <>
          <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
            <div className="flex items-start gap-3">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-900">
                <Trophy aria-hidden="true" className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">The room&apos;s answers</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                  {round.answerCount === 1
                    ? "One answer for this question."
                    : `${round.answerCount} answers for this question.`}{" "}
                  No scores — just what people said.
                </p>
              </div>
            </div>

            <ul className="mt-4 flex flex-col gap-2">
              {round.answers.map((answer) => (
                <ConnectionGameAnswerCard
                  key={answer.userId}
                  answer={answer}
                  isViewer={answer.userId === viewerId}
                />
              ))}
            </ul>

            {joinedPlayers(room.players).some(
              (player) => !round.answers.some((answer) => answer.userId === player.userId),
            ) ? (
              <p className="mt-3 text-xs text-slate-500">
                Somebody did not answer this round. Their answer stays absent rather than being
                invented.
              </p>
            ) : null}
          </section>

          {room.viewer.isHost ? (
            <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
              <div className="flex items-start gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
                  <ArrowRight aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900">
                    {isLastRound(room) ? "Finish the game" : "Open the next round"}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {isLastRound(room)
                      ? "This closes the game and keeps every answer on the results page."
                      : "The next question opens for everybody at once. This one stays on the results page."}
                  </p>
                </div>
              </div>

              <div className="mt-4">
                <GameActionButton
                  action={advanceConnectionGameAction}
                  gameId={room.game.id}
                  code={code}
                  label={isLastRound(room) ? "Finish and see results" : "Next round"}
                  pendingLabel={isLastRound(room) ? "Finishing…" : "Opening…"}
                  icon={<ArrowRight aria-hidden="true" className="size-4" />}
                  disabled={!canAdvanceRound(room)}
                  showSuccess
                />
              </div>
            </section>
          ) : (
            <p className="text-center text-xs text-slate-500">
              Waiting for the host to move the game on. This page updates itself.
            </p>
          )}
        </>
      )}

      {earlier.length > 0 ? <EarlierRounds rounds={earlier} viewerId={viewerId} /> : null}

      <div className="flex justify-center pt-1">
        <ConnectionGameRoomControls room={room} code={code} />
      </div>
    </div>
  );
}

function EarlierRounds({
  rounds,
  viewerId,
}: {
  rounds: ConnectionGameRoundSummary[];
  viewerId: string;
}) {
  return (
    <details className="group rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-800 marker:hidden">
        Earlier rounds
        <Badge tone="neutral" className="ms-1">
          {rounds.length}
        </Badge>
        <span className="ms-auto text-xs font-normal text-slate-500 group-open:hidden">
          Show the answers
        </span>
      </summary>

      <div className="mt-4 flex flex-col gap-5">
        {rounds.map((summary) => (
          <section key={summary.number}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Round {summary.number} · {summary.theme}
            </p>
            <p className="mt-1 text-sm font-medium text-slate-900" dir="auto">
              {summary.promptText}
            </p>
            {summary.answers.length > 0 ? (
              <ul className="mt-2 flex flex-col gap-1.5">
                {summary.answers.map((answer) => (
                  <li key={answer.userId} className="text-sm leading-relaxed text-slate-700">
                    <span className="font-semibold text-slate-900">
                      {answer.displayName}
                      {answer.userId === viewerId ? " (you)" : ""}:
                    </span>{" "}
                    <span className="whitespace-pre-line" dir="auto">
                      {answer.answer}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-slate-500">Nobody answered this round.</p>
            )}
          </section>
        ))}
      </div>
    </details>
  );
}
