const LOCAL_ORIGIN = "http://localhost:3000";

function originForHost(host: string | null, protocol: string | null): string | null {
  if (!host) return null;
  const scheme = protocol === "https" ? "https" : "http";

  try {
    const url = new URL(`${scheme}://${host}`);
    // A host header must contain only an origin. Userinfo would make the
    // rendered authority look legitimate while pointing the URL elsewhere.
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * The origin a deployment declares for itself, when `SITE_URL` is configured.
 *
 * Host and forwarded-host headers are chosen by the client, so a deployment
 * that can name its own canonical origin should: the auth callback URLs built
 * from this value end up in confirmation and password-recovery emails, and a
 * forged host must never be able to move them. Only a bare http(s) origin is
 * accepted — a path, query, credentials or a non-web scheme means the value is
 * not an origin and is ignored.
 */
export function configuredSiteOrigin(value: string | null | undefined): string | null {
  if (!value) return null;

  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Selects a callback origin without trusting an attacker-supplied Origin header.
 *
 * The callback URL always comes from the deployment host. `origin` is retained
 * in the input so callers and tests document that it has no authority.
 */
export function requestOriginFromHeaders(input: {
  origin: string | null;
  forwardedHost: string | null;
  host: string | null;
  forwardedProtocol: string | null;
}): string {
  const trusted = originForHost(input.forwardedHost ?? input.host, input.forwardedProtocol);
  if (!trusted) return LOCAL_ORIGIN;

  void input.origin;
  return trusted;
}
