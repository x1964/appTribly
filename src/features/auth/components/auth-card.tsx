import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import type { AuthNotice } from "@/features/auth/messages";

/**
 * The card every authentication screen shares.
 *
 * It is the only white surface on the page, so it reads as the thing to work
 * with rather than as one panel of several. The heading, the fields and the
 * cross-link all live in one column; the top hairline carries a thin line of
 * brand green, which is the only ornament on the card.
 *
 * `eyebrow` names the task ("Sign in", "Account recovery") before the heading
 * is read, and each page supplies it, so the same shell can serve four screens
 * without guessing.
 */
export function AuthCard({
  eyebrow = "Account access",
  title,
  description,
  notice,
  children,
  footer,
}: {
  eyebrow?: string;
  title: string;
  description: ReactNode;
  notice?: AuthNotice | null;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="w-full max-w-[27rem]">
      <div className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 bg-white p-6 shadow-[0_24px_60px_-30px_rgba(3,46,22,0.25),0_1px_2px_rgba(15,23,42,0.05)] sm:p-8">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-px bg-[linear-gradient(to_right,transparent,rgba(0,201,80,0.7),transparent)]"
        />

        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-500" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-brand-800">
            {eyebrow}
          </p>
        </div>

        <h1 className="mt-4 text-[2rem] font-semibold leading-[1.02] tracking-[-0.05em] text-slate-950 sm:text-[2.15rem]">
          {title}
        </h1>

        <div className="mt-3 max-w-[23rem] text-[14.5px] leading-6 text-slate-600">
          {description}
        </div>

        {notice ? (
          <Alert tone={notice.tone} className="mt-5">
            {notice.message}
          </Alert>
        ) : null}

        <div className="mt-6">{children}</div>
      </div>

      {footer ? (
        <div className="mt-6 text-center text-sm text-slate-500">{footer}</div>
      ) : null}
    </div>
  );
}
