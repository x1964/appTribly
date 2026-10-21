import { Suspense } from "react";
import { CircleAlert } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ConnectionGameResults } from "@/features/connection-game/components/results";
import { ConnectionGameRoomPreview } from "@/features/connection-game/components/room-preview";
import { ConnectionGameRoundBoard } from "@/features/connection-game/components/round-board";
import { GameLive } from "@/features/connection-game/components/game-live";
import { ConnectionGameWaitingRoom } from "@/features/connection-game/components/waiting-room";
import { getConnectionGameRoom } from "@/features/connection-game/queries";
import { connectionGameQrSvg } from "@/features/connection-game/qr";
import { connectionGameCodeSchema } from "@/features/connection-game/schemas";
import { formatGameCode, gameStatusLabel } from "@/features/connection-game/rules";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { getRequestOrigin } from "@/lib/request-origin";
import {
  CONNECTION_GAME_PATH,
  type ConnectionGameStatus,
} from "@/lib/constants";
import {
  PRODUCT_ERRORS,
  productFeedbackFromSearchParams,
  type Notice,
} from "@/lib/notices";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/feedback";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  params: Promise<{ code: string }>;
  searchParams: Promise<RawSearchParams & { notice?: string; error?: string }>;
};

/**
 * One Connection Game room.
 *
 * The page reads once (`connection_game_state()`) and then draws exactly the
 * state the database returned: waiting, playing, results or a preview for
 * somebody who is not in it. Realtime only schedules another read, so a refresh,
 * a reconnect and a second tab all converge on the same room.
 *
 * The URL is the invitation. A code that does not parse and a code that does not
 * exist are answered on this page rather than by the global 404, because the
 * useful next step is different: check the link, or go back to the lobby.
 */
export default function IrlConnectionGameRoomPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlRoomFallback />}>
      <IrlRoomScreen params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlRoomScreen({ params, searchParams }: PageProps) {
  const [{ code: rawCode }, query] = await Promise.all([params, searchParams]);
  const viewer = await requireViewer(`${CONNECTION_GAME_PATH}/${rawCode}`);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const feedback = productFeedbackFromSearchParams(query);

  if (!viewer.userId) {
    return (
      <RoomProblem
        feedback={feedback}
        title="Sign in to open this room"
        description="Your session has ended. Sign in again from the lobby and the link will keep working."
      />
    );
  }

  const parsed = connectionGameCodeSchema.safeParse(rawCode);

  if (!parsed.success) {
    return (
      <RoomProblem
        feedback={feedback}
        title="That room link is not complete"
        description="The code in this link is not one Tribly can read. Ask the person who sent it for the link again, or start a new room."
      />
    );
  }

  const code = parsed.data;
  const read = await getConnectionGameRoom(code);

  if (read.status === "unsupported") {
    return (
      <RoomProblem
        feedback={feedback}
        code={code}
        title="Online rooms are not available yet"
        description={
          PRODUCT_ERRORS["game-unavailable"]?.message ??
          "Online game rooms are not available on this deployment yet. The in-the-room game on the lobby page still works."
        }
      />
    );
  }

  if (read.status === "not-found") {
    return (
      <RoomProblem
        feedback={feedback}
        code={code}
        title="This room is no longer available"
        description="It may have been closed and emptied, or the code may belong to a room that never existed. Ask for a fresh link, or open a new room."
      />
    );
  }

  if (read.status === "unauthenticated") {
    return (
      <RoomProblem
        feedback={feedback}
        code={code}
        title="Sign in to open this room"
        description="Your session has ended. Sign in again from the lobby and the link will keep working."
      />
    );
  }

  if (read.status === "failed") {
    return (
      <RoomProblem
        feedback={feedback}
        code={code}
        title="We could not read this room"
        description="The room exists as far as the link says, but the read failed. Refresh the page to try again."
      />
    );
  }

  const room = read.room;
  const status = room.game.status;
  const joined = room.viewer.isJoined;
  const playing = status === "playing";

  let shareUrl = "";
  let qrSvg: string | null = null;
  if (joined && status === "waiting") {
    const origin = await getRequestOrigin();
    shareUrl = `${origin}${CONNECTION_GAME_PATH}/${room.game.code}`;
    qrSvg = await connectionGameQrSvg(shareUrl);
  }

  return (
    <IrlFlowShell
      backHref={CONNECTION_GAME_PATH}
      backLabel="Back to the Connection Game lobby"
      title="Connection game"
      subtitle={`Room ${formatGameCode(room.game.code)} · ${roomSubtitle(status, room.game.currentRound, room.game.roundCount, joined)}`}
    >
      {feedback ? (
        <Alert tone={feedback.tone} className="mb-4">
          {feedback.message}
        </Alert>
      ) : null}

      {joined ? (
        <div className="mb-4">
          <GameLive gameId={room.game.id} />
        </div>
      ) : null}

      {joined ? (
        status === "waiting" ? (
          <ConnectionGameWaitingRoom
            room={room}
            code={code}
            viewerId={viewer.userId}
            shareUrl={shareUrl}
            qrSvg={qrSvg}
          />
        ) : playing ? (
          <ConnectionGameRoundBoard
            room={room}
            code={code}
            viewerId={viewer.userId}
          />
        ) : (
          <ConnectionGameResults
            room={room}
            code={code}
            viewerId={viewer.userId}
          />
        )
      ) : (
        <ConnectionGameRoomPreview room={room} code={code} />
      )}
    </IrlFlowShell>
  );
}

function roomSubtitle(
  status: ConnectionGameStatus,
  currentRound: number,
  roundCount: number,
  joined: boolean,
): string {
  if (joined && status === "playing") {
    return `Round ${Math.min(Math.max(currentRound, 1), roundCount)} of ${roundCount}`;
  }
  return gameStatusLabel(status);
}

function RoomProblem({
  title,
  description,
  code,
  feedback,
}: {
  title: string;
  description: string;
  code?: string;
  feedback: Notice | null;
}) {
  return (
    <IrlFlowShell
      backHref={CONNECTION_GAME_PATH}
      backLabel="Back to the Connection Game lobby"
      title="Connection game"
      subtitle={code ? `Room ${formatGameCode(code)}` : undefined}
    >
      {feedback ? (
        <Alert tone={feedback.tone} className="mb-4">
          {feedback.message}
        </Alert>
      ) : null}

      <section className="rounded-3xl bg-white p-6 text-center shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
        <span className="mx-auto inline-flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <CircleAlert aria-hidden="true" className="size-6" />
        </span>
        <h2 className="mt-4 text-xl font-semibold tracking-tight text-slate-900">{title}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-slate-600">{description}</p>
        <div className="mt-5 flex justify-center">
          <ButtonLink href={CONNECTION_GAME_PATH}>Back to the lobby</ButtonLink>
        </div>
      </section>
    </IrlFlowShell>
  );
}

function IrlRoomFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-56" />
      <Skeleton className="mx-auto mt-4 h-5 w-72" />
      <Skeleton className="mt-8 h-44 w-full rounded-3xl" />
      <Skeleton className="mt-4 h-32 w-full rounded-3xl" />
    </div>
  );
}
