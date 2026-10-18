/**
 * Environment configuration boundary.
 *
 * Tribly reads exactly two environment variables, both public by design:
 *
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 *
 * There is deliberately no service-role/secret key: every privileged operation
 * goes through Supabase Auth + Row Level Security or through `security definer`
 * database functions that re-check `auth.uid()`.
 *
 * The values are read lazily (never at module scope) so that `next build` does
 * not fail on machines where the developer has not created `.env.local` yet.
 * Pages that need Supabase render a setup notice through
 * `isSupabaseConfigured()` instead of crashing.
 */

export type SupabaseEnv = {
  url: string;
  publishableKey: string;
};

function read(name: string): string | undefined {
  const value = process.env[name];
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** True when both required variables are present and non-empty. */
export function isSupabaseConfigured(): boolean {
  return Boolean(
    read("NEXT_PUBLIC_SUPABASE_URL") &&
      read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
  );
}

/**
 * Returns the Supabase environment, throwing a developer-facing error when the
 * project has not been configured yet. Callers that run on a request path must
 * guard with {@link isSupabaseConfigured} first.
 */
export function getSupabaseEnv(): SupabaseEnv {
  const url = read("NEXT_PUBLIC_SUPABASE_URL");
  const publishableKey = read("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!publishableKey) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");

  if (missing.length > 0) {
    throw new Error(
      `Supabase is not configured yet. Missing environment variable${
        missing.length > 1 ? "s" : ""
      }: ${missing.join(", ")}. Copy .env.example to .env.local and fill in the ` +
        "values from your Supabase project (Project Settings -> API). See docs/SETUP.md.",
    );
  }

  return { url: url as string, publishableKey: publishableKey as string };
}

/**
 * A link to a page in the Supabase dashboard for *this* project, or null when the
 * project URL is missing or unreadable.
 *
 * It exists so a failure that only the project owner can fix can name where to fix
 * it, instead of pointing at a document. Nothing is disclosed by the link: the
 * project ref is already public in the API host and in the publishable key that
 * ships to the browser.
 */
export function supabaseDashboardUrl(path: string): string | null {
  const url = read("NEXT_PUBLIC_SUPABASE_URL");
  if (!url) return null;

  try {
    const ref = new URL(url).hostname.split(".")[0];
    return ref ? `https://supabase.com/dashboard/project/${ref}/${path}` : null;
  } catch {
    return null;
  }
}
