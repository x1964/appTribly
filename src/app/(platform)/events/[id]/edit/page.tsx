import { Suspense } from "react";
import { redirect } from "next/navigation";

type PageProps = { params: Promise<{ id: string }> };

/**
 * Editing is an inline, host-only panel on the detail page (the same Server
 * Action and validation as creation). This alias lands on that page and marks
 * the edit section, rather than creating a second edit form.
 */
export default function EditEventAliasPage(props: PageProps) {
  return (
    <Suspense fallback={null}>
      <EditEventAlias {...props} />
    </Suspense>
  );
}

async function EditEventAlias({ params }: PageProps): Promise<never> {
  const { id } = await params;
  return redirect(`/sessions/${encodeURIComponent(id)}?edit=1#edit`);
}
