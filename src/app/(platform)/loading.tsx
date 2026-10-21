import { TriblyLoader } from "@/components/ui/tribly-loader";

/**
 * Route-level fallback for every product screen.
 *
 * The page's own `<Suspense>` boundary draws the matching skeleton as soon as
 * its payload arrives; this fills the shell while that payload is still in
 * flight. It is deliberately a calm section state rather than a guessed card
 * grid, so a slow departure does not flash a layout the destination never had.
 */
export default function PlatformLoading() {
  return (
    <div className="flex min-h-[60vh] w-full items-center justify-center px-4 py-16">
      <TriblyLoader variant="section" label="Loading" />
    </div>
  );
}
