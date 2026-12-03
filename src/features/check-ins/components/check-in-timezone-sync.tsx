"use client";

import { useEffect } from "react";
import { syncCheckInTimezoneAction } from "@/features/check-ins/actions";

/**
 * Reports the browser's IANA timezone once per visit so the Check-in
 * functions can treat "today" as the member's own calendar day. Renders
 * nothing — it is a side effect, not UI.
 */
export function CheckInTimezoneSync() {
  useEffect(() => {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (timezone) void syncCheckInTimezoneAction(timezone);
  }, []);
  return null;
}
