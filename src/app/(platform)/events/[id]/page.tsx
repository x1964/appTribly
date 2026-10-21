import { Suspense } from "react";
import { redirect } from "next/navigation";

type PageProps = { params: Promise<{ id: string }> };

/**
 * `/events/:id` forwards to the one event detail page. The detail page already
 * owns the join/leave controls, the participant list, reporting and the host's
 * inline edit panel, all authorized on the server.
 */
export default function EventAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <EventAlias {...props} />
    </Suspense>
  );
}

async function EventAlias({ params }: PageProps): Promise<never> {
  const { id } = await params;
  return redirect(`/sessions/${encodeURIComponent(id)}`);
}
