import "server-only";

import { headers } from "next/headers";
import { requestOriginFromHeaders } from "@/lib/request-origin-rules";

/**
 * Absolute origin of the current request.
 *
 * Used to build the redirect URLs Supabase puts in confirmation and password
 * recovery emails. In serverless deployments the `origin` header is present on
 * mutations; the forwarded host is the fallback.
 */
export async function getRequestOrigin(): Promise<string> {
  const headerList = await headers();
  return requestOriginFromHeaders({
    origin: headerList.get("origin"),
    forwardedHost: headerList.get("x-forwarded-host"),
    host: headerList.get("host"),
    forwardedProtocol: headerList.get("x-forwarded-proto"),
  });
}
