import { LoadingToast } from "@/components/ui/loading-toast";

/**
 * Loading UI across the product is announced through one shared toast.
 *
 * The components below keep the historical prop shape so existing call sites
 * continue to compile, but every visual prop is intentionally ignored.
 */

export type TriblyLoaderSize = "xs" | "sm" | "md" | "lg" | "xl";
export type TriblyLoaderVariant = "inline" | "section" | "page";

type TriblySpinnerProps = {
  size?: TriblyLoaderSize;
  className?: string;
};

type TriblyLoaderProps = {
  variant?: TriblyLoaderVariant;
  size?: TriblyLoaderSize;
  label?: string;
  className?: string;
};

/** Preserves existing call sites while showing the shared loading toast. */
export function TriblySpinner({ size, className }: TriblySpinnerProps) {
  void size;
  void className;

  return <LoadingToast />;
}

/** Retains the route fallback API while delegating all UI to the toast. */
export function TriblyLoader({ variant, size, label, className }: TriblyLoaderProps) {
  void variant;
  void size;
  void label;
  void className;

  return <LoadingToast />;
}
