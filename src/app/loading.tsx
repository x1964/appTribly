import { TriblyLoader } from "@/components/ui/tribly-loader";

/**
 * The first paint of the application, before any route shell exists.
 *
 * The shared loading toast appears while the route is streaming and dismisses
 * automatically when the fallback unmounts.
 */
export default function Loading() {
  return <TriblyLoader variant="page" label="Loading" />;
}
