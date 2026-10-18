import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type AlertTone = "info" | "success" | "warning" | "error";

const TONES: Record<AlertTone, { wrapper: string; icon: ReactNode }> = {
  info: {
    wrapper: "border-sky-200 bg-sky-50 text-sky-900",
    icon: <Info aria-hidden="true" className="size-4 shrink-0" />,
  },
  success: {
    wrapper: "border-brand-200 bg-brand-50 text-brand-900",
    icon: <CheckCircle2 aria-hidden="true" className="size-4 shrink-0" />,
  },
  warning: {
    wrapper: "border-amber-200 bg-amber-50 text-amber-900",
    icon: <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />,
  },
  error: {
    wrapper: "border-red-200 bg-red-50 text-red-800",
    icon: <AlertCircle aria-hidden="true" className="size-4 shrink-0" />,
  },
};

/**
 * Inline status message. Rendered with `role="status"` for success/info and
 * `role="alert"` for errors so assistive tech announces the change.
 */
export function Alert({
  tone = "info",
  title,
  children,
  className,
  live,
}: {
  tone?: AlertTone;
  title?: string;
  children?: ReactNode;
  className?: string;
  live?: boolean;
}) {
  const { wrapper, icon } = TONES[tone];
  const isUrgent = tone === "error" || tone === "warning";
  const shouldAnnounce = live ?? true;

  return (
    <div
      role={isUrgent ? "alert" : "status"}
      aria-live={shouldAnnounce ? (isUrgent ? "assertive" : "polite") : "off"}
      className={cn("flex items-start gap-2.5 rounded-lg border p-3 text-sm", wrapper, className)}
    >
      {icon}
      <div className="flex flex-col gap-1">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className="leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}
