import { Suspense } from "react";
import { redirect } from "next/navigation";

type PageProps = { params: Promise<{ id: string }> };

/**
 * `/irl/meetups/<id>` forwards to the real meetup page.
 *
 * The detail screen, its organizer controls, the join/leave RPC and the report
 * dialog all live on `/sessions/[id]`. This alias keeps IRL-shaped links working
 * without a second detail page; an unknown id lands on that page's not-found
 * state.
 */
export default function IrlMeetupPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <IrlMeetupAlias {...props} />
    </Suspense>
  );
}

async function IrlMeetupAlias({ params }: PageProps): Promise<never> {
  const { id } = await params;
  return redirect(`/sessions/${encodeURIComponent(id)}`);
}
