import { TriblyLoader } from "@/components/ui/tribly-loader";

/**
 * The first paint of the application, before any route shell exists.
 *
 * This is the one genuinely blocking load, so it gets the full-viewport
 * treatment: the three-leaf signature, the wordmark, and a single honest label.
 * The mark is inline SVG and the panel is sized in `dvh`, so nothing reflows
 * when the page underneath arrives.
 */
export default function Loading() {
  return <TriblyLoader variant="page" label="Loading" />;
}
