import "server-only";

import { headers } from "next/headers";

/**
 * Absolute origin of the current request.
 *
 * Used to build the redirect URLs Supabase puts in confirmation and password
 * recovery emails. In serverless deployments the `origin` header is present on
 * mutations; the forwarded host is the fallback.
 */
export async function getRequestOrigin(): Promise<string> {
  const headerList = await headers();
  const origin = headerList.get("origin");
  if (origin) return origin.replace(/\/$/, "");

  const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
  const protocol = headerList.get("x-forwarded-proto") ?? "http";
  if (host) return `${protocol}://${host}`;

  return "http://localhost:3000";
}
