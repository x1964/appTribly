import { AuthFormFallback } from "@/features/auth/components/auth-form-fallback";

/**
 * Fallback for the auth group while a screen streams in.
 *
 * It is the same white card the form will occupy, so the dark page around it
 * does not shift when the real form arrives.
 */
export default function AuthLoading() {
  return <AuthFormFallback />;
}
