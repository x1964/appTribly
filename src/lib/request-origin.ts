import "server-only";

import { headers } from "next/headers";
import {
  configuredSiteOrigin,
  requestOriginFromHeaders,
} from "@/lib/request-origin-rules";

/**
 * Absolute origin of the current request.
 *
 * Used to build the redirect URLs Supabase puts in confirmation and password
 * recovery emails. A configured `SITE_URL` wins over every header: it is the
 * deployment saying where its auth callbacks live, and it cannot be forged by
 * the request that triggered the email. Without it, the forwarded host is the
 * fallback — still a bare origin, never the `Origin` header.
 */
export async function getRequestOrigin(): Promise<string> {
  const configured = configuredSiteOrigin(process.env.SITE_URL);
  if (configured) return configured;

  const headerList = await headers();
  return requestOriginFromHeaders({
    origin: headerList.get("origin"),
    forwardedHost: headerList.get("x-forwarded-host"),
    host: headerList.get("host"),
    forwardedProtocol: headerList.get("x-forwarded-proto"),
  });
}
