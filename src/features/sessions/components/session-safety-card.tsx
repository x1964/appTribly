import type { ReactNode } from "react";
import { MapPin, ShieldCheck, UserX, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * The in-person safety card.
 *
 * One wording, two pages: a scheduled meetup's detail page and an IRL activity's
 * detail page. The card states what the product actually guarantees — a public
 * venue is required and a home address is rejected by the database — and what it
 * does not: Tribly does not vet hosts or venues. It never implies verification.
 *
 * `reportAction` is the sentence that tells the reader how to report. The meetup
 * page has a report dialog on it; the IRL activity page points at the feedback
 * form instead, so the card stays true on both.
 */
export function SessionSafetyCard({ reportAction }: { reportAction?: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck aria-hidden="true" className="size-4 text-brand-700" />
          Before you go
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2 text-sm leading-relaxed text-slate-700">
          <SafetyPoint icon={MapPin}>
            The host names a public place. Tribly does not vet hosts or venues, so check the place
            before you travel and tell someone where you are going.
          </SafetyPoint>
          <SafetyPoint icon={ShieldCheck}>
            Meet in the public area, not a private address. The host cannot publish one, and a venue
            written as a home is rejected.
          </SafetyPoint>
          <SafetyPoint icon={UserX}>
            If something feels wrong, leave.{" "}
            {reportAction ?? (
              <>
                Use Report on this page for anything that breaks the community rules; in an
                emergency, contact local services first.
              </>
            )}
          </SafetyPoint>
        </ul>
      </CardContent>
    </Card>
  );
}

/** One line of the card, with the glyph for its point. */
function SafetyPoint({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand-700" />
      <span>{children}</span>
    </li>
  );
}
