import { Database, Wrench } from "lucide-react";
import { Alert } from "@/components/ui/alert";

const REQUIRED_VARIABLES = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
];

/**
 * Shown instead of product data when the project has no Supabase credentials.
 *
 * This is deliberately visible rather than silently mocked: Tribly never fakes
 * authentication or data, so an unconfigured deployment has to say exactly what
 * is missing. See docs/SETUP.md.
 */
export function SetupNotice({ area }: { area?: string }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <Alert tone="warning" title="Tribly is not connected to Supabase yet">
        <p>
          {area ? `${area} needs ` : "This page needs "}
          the Supabase project credentials before it can load real data. Nothing
          is mocked or faked in this build.
        </p>
      </Alert>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
          <Wrench aria-hidden="true" className="size-4 text-brand-700" />
          Finish setup in three steps
        </h2>

        <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm text-slate-700">
          <li>
            Create a Supabase project, then copy{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
              .env.example
            </code>{" "}
            to{" "}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-xs">
              .env.local
            </code>{" "}
            and fill in:
            <ul className="mt-1 list-disc space-y-0.5 pl-5 font-mono text-xs text-slate-600">
              {REQUIRED_VARIABLES.map((variable) => (
                <li key={variable}>{variable}</li>
              ))}
            </ul>
          </li>
          <li>
            Apply the database schema:
            <pre className="mt-1 overflow-x-auto rounded-lg bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100">
              supabase link --project-ref &lt;your-ref&gt;{"\n"}supabase db push
            </pre>
          </li>
          <li>Restart the dev server so the new environment variables are picked up.</li>
        </ol>

        <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
          <Database aria-hidden="true" className="size-3.5" />
          Full instructions, including local development with the Supabase CLI, are in docs/SETUP.md.
        </p>
      </section>
    </div>
  );
}
