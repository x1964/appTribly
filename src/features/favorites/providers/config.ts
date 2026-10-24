import "server-only";

import { FAVORITE_PROVIDERS, type FavoriteKind } from "@/lib/constants";
import { favoriteProviderForKind } from "@/features/favorites/rules";
import type { FavoriteSearchAvailability } from "@/features/favorites/types";

/**
 * Which catalogue a shelf can search, and whether this deployment can.
 *
 * The browser is told only the provider's name and the variable that is
 * missing. It is never told a key, and it never calls a provider itself. A
 * provider that needs a key and does not have one is reported as *not
 * configured* rather than searched and failed, which is the difference between
 * an honest empty state and a fake one.
 */
export function favoriteSearchAvailability(kind: FavoriteKind): FavoriteSearchAvailability {
  const provider = favoriteProviderForKind(kind);
  // Every kind in this build has a catalogue. The fallback keeps the type total
  // if a future kind is added without one.
  const entry =
    FAVORITE_PROVIDERS.find((candidate) => candidate.value === provider) ?? FAVORITE_PROVIDERS[0];

  const configured = entry.keyRequired ? Boolean(readSecret(entry.env)) : true;

  return { configured, provider: entry.value, variable: entry.env };
}

/** A server-side secret, read by name. Never called from client code. */
export function readSecret(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}
