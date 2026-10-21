import { TriblyLoader } from "@/components/ui/tribly-loader";

/**
 * Fallback for the auth group while its form streams in.
 *
 * The focused auth layout already centres this section, so the loader stays a
 * section state rather than covering the whole viewport. It resolves into the
 * form's own skeleton, which preserves the card's height.
 */
export default function AuthLoading() {
  return <TriblyLoader variant="section" label="Loading" className="max-w-md" />;
}
