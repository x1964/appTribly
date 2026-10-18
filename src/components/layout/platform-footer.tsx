import Link from "next/link";

/**
 * Product footer. Static: it makes no session lookup, so it never delays the
 * shell. It keeps saying what the MVP really is rather than implying more.
 */
export function PlatformFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 sm:px-6">
        <p>
          Tribly MVP. Reports are reviewed manually by the operator — see{" "}
          <Link href="/settings/safety" className="font-medium text-slate-600 underline">
            trust &amp; safety
          </Link>
          .
        </p>
        <p>Access control is enforced in the database, not only in the interface.</p>
      </div>
    </footer>
  );
}
