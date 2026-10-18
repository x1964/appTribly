import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { Alert } from "@/components/ui/alert";
import type { AuthNotice } from "@/features/auth/messages";

/**
 * Shared shell for the four authentication screens: one focused column, the
 * wordmark, and consistent spacing so the forms feel like the same product.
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
    <div className="w-full max-w-md">
      <div className="mb-6 flex justify-center">
        <Logo />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs sm:p-7">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
        <div className="mt-1 text-sm text-slate-600">{description}</div>

        {notice ? (
          <Alert tone={notice.tone} className="mt-4">
            {notice.message}
          </Alert>
        ) : null}

        <div className="mt-5">{children}</div>
      </div>

      {footer ? (
        <div className="mt-5 text-center text-sm text-slate-600">{footer}</div>
      ) : null}

      <p className="mt-6 text-center text-xs text-slate-500">
        <Link href="/" className="font-medium text-slate-600 underline">
          Back to the Tribly home page
        </Link>
      </p>
    </div>
  );
}
