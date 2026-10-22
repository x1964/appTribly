import { Suspense } from "react";
import { MessageCircle } from "lucide-react";
import { requireViewer } from "@/features/auth/queries";
import { ConnectionGame } from "@/features/irl/components/connection-game";
import { IrlFlowShell } from "@/features/irl/components/flow-shell";
import { ConnectionGameLobby } from "@/features/connection-game/components/lobby";
import { getConnectionGameLobby } from "@/features/connection-game/queries";
import { SetupNotice } from "@/components/shared/setup-notice";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/feedback";
import { CONNECTION_GAME_PATH } from "@/lib/constants";
import { PRODUCT_ERRORS, productFeedbackFromSearchParams } from "@/lib/notices";
import type { RawSearchParams } from "@/features/discovery/filters";

type PageProps = {
  searchParams: Promise<RawSearchParams & { notice?: string; error?: string }>;
};

/**
 * The Connection Game lobby.
 *
 * Two ways to play live here side by side, because they are the same feature at
 * two distances: a real room for people who are not in the same place, and the
 * card for a table where everybody has put their phone down. The card is not a
 * fallback for a broken room; it is the original way to play.
 *
 * Online rooms need migration 0025. When it has not been applied, the function
 * read says `unsupported` and the page says so once, rather than drawing an
 * empty lobby that looks like nobody invited anybody.
 */
export default function IrlConnectionGamePage({ searchParams }: PageProps) {
  return (
    <Suspense fallback={<IrlGameFallback />}>
      <IrlGameScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function IrlGameScreen({ searchParams }: PageProps) {
  const params = await searchParams;
  const viewer = await requireViewer(CONNECTION_GAME_PATH);
  if (viewer.status === "setup-required") return <SetupNotice area="IRL" />;

  const lobby = await getConnectionGameLobby();
  const feedback = productFeedbackFromSearchParams(params);

  return (
    <IrlFlowShell
      backHref="/irl/meetups"
      backLabel="Back to IRL"
      title="Connection game"
      subtitle="A room for people who are apart, and a card for people at the same table. The questions are the same; the answers stay in the room."
    >
      {feedback ? (
        <Alert tone={feedback.tone} className="mb-5">
          {feedback.message}
        </Alert>
      ) : null}

      {lobby.unsupported ? (
        <Alert tone="warning" className="mb-5">
          {PRODUCT_ERRORS["game-unavailable"]?.message ??
            "Online game rooms are not available on this deployment yet. The in-the-room game below still works."}
        </Alert>
      ) : (
        <ConnectionGameLobby lobby={lobby} />
      )}

      <section className="mt-10" aria-labelledby="connection-game-table">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-brand-300">
            <MessageCircle aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0">
            <h2
              id="connection-game-table"
              className="text-lg font-semibold tracking-tight text-slate-900"
            >
              At the table, without phones
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">
              One phone holds the questions and reads them out. Nothing is typed, stored or sent;
              shuffle the deck and pass it around.
            </p>
          </div>
        </div>

        <div className="mt-4">
          <ConnectionGame />
        </div>
      </section>
    </IrlFlowShell>
  );
}

function IrlGameFallback() {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-16 sm:px-6">
      <Skeleton className="mx-auto h-10 w-56" />
      <Skeleton className="mx-auto mt-4 h-5 w-80" />
      <Skeleton className="mt-8 h-32 w-full rounded-3xl" />
      <Skeleton className="mt-4 h-32 w-full rounded-3xl" />
    </div>
  );
}
