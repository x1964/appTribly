import { TriblyLoader } from "@/components/ui/tribly-loader";

/**
 * The first paint of the application, before any route shell exists.
 *
 * A ring and a sentence — no guessed layout. The destination's own
 * `<Suspense>` fallback takes over as soon as its shell is ready.
 */
export default function Loading() {
  return <TriblyLoader variant="page" label="Loading Tribly" />;
}
