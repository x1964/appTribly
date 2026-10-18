"use client";

import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/button";

/**
 * Error boundary for unexpected failures.
 *
 * Next.js 16 passes `error` and `retry`; `reset` is declared as a fallback so
 * the component keeps working on a runtime that only provides it. `error` is
 * `unknown` on purpose — anything thrown, not only `Error` instances.
 */
export default function GlobalError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error("[tribly] unhandled render error:", error);
  }, [error]);

  const recover = retry ?? reset;

  return (
    <main
      id="main"
      className="mx-auto flex min-h-full w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-20 text-center"
    >
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        Something went wrong
      </h1>
      <p className="text-slate-600">
        This page failed to render. Your data was not changed. Try again, and if it keeps happening
        the detail below is safe to share with the people who run Tribly.
      </p>
      <pre className="max-h-40 w-full overflow-auto rounded-lg bg-slate-900 p-3 text-left font-mono text-xs text-slate-100">
        {error instanceof Error ? error.message : String(error)}
      </pre>
      <div className="flex flex-wrap justify-center gap-3">
        {recover ? <Button onClick={() => recover()}>Try again</Button> : null}
        <ButtonLink href="/dashboard" variant="outline">
          Back to dashboard
        </ButtonLink>
      </div>
    </main>
  );
}
