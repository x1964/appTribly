import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft, Sparkles } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { Alert } from "@/components/ui/alert";
import type { AuthNotice } from "@/features/auth/messages";

/**
 * Shared shell for the four authentication screens.
 *
 * The heading is not inside the form sheet: it sits on the page, in the same
 * type voice as the landing page, and the sheet below is only the mechanism
 * (Google, the separator, the fields). That separation is what stops the screen
 * reading as a generic boxed login card: the reassurance is the page, the work
 * is the sheet.
 *
 * The wordmark is `lg:hidden` because the brand panel beside the card already
 * carries it on a wide screen; below `lg` the panel is gone, so this becomes the
 * only place the visitor sees what they are signing in to — and it links home.
 */
export function AuthCard({
  title,
  description,
  notice,
  children,
  footer,
}: {
  title: string;
  description: ReactNode;
  notice?: AuthNotice | null;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="w-full min-w-0 max-w-[27rem]">
      <div className="mb-7 flex flex-col items-center gap-4 sm:mb-9 lg:hidden">
        <Logo size="md" />
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
          Interest-first social discovery
        </span>
      </div>

      <div className="relative">
        <h1 className="text-[1.85rem] font-semibold leading-[1.05] tracking-[-0.045em] text-slate-950 sm:text-[2.1rem]">
          {title}
        </h1>

        <div className="mt-3 max-w-[24rem] text-[15px] leading-6 text-slate-600">{description}</div>
      </div>

      {notice ? (
        <Alert tone={notice.tone} className="mt-5">
          {notice.message}
        </Alert>
      ) : null}

      <div className="mt-6 rounded-[1.75rem] border border-white/70 bg-white p-5 shadow-[0_1px_1px_rgba(3,46,22,0.04),0_24px_50px_-28px_rgba(3,46,22,0.38)] ring-1 ring-slate-900/[0.04] sm:mt-7 sm:p-7">
        {children}
      </div>

      {footer ? (
        <div className="mt-6 text-center text-sm text-slate-600">
          <span className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 rounded-full border border-slate-200 bg-white/70 px-4 py-2 backdrop-blur-sm">
            <Sparkles aria-hidden="true" className="size-3.5 text-brand-700" />
            {footer}
          </span>
        </div>
      ) : null}

      <div className="mt-7 flex justify-center">
        <Link
          href="/"
          className="group inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-slate-500 underline-offset-4 transition-colors hover:text-slate-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
        >
          <ArrowLeft
            aria-hidden="true"
            className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5"
          />
          Back to the Tribly home page
        </Link>
      </div>
    </div>
  );
}
