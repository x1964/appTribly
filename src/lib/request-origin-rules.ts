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
