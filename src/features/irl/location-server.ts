import "server-only";

import { cookies } from "next/headers";
import { IRL_CITY_COOKIE } from "@/features/irl/location";

/**
 * The city the member chose last time, if any.
 *
 * Kept in its own `server-only` module because reading cookies is a request-time
 * operation: `features/irl/location.ts` stays a pure module that the browser,
 * the Server Actions and the unit tests can all import.
 */
export async function readRememberedIrlCity(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(IRL_CITY_COOKIE)?.value ?? null;
}
