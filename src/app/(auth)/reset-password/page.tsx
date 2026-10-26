import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthFormFallback } from "@/features/auth/components/auth-form-fallback";
import { ResetPasswordForm } from "@/features/auth/components/reset-password-form";
import { getViewerUserId } from "@/features/auth/queries";

export const metadata: Metadata = {
  title: "Choose a new password",
  description: "Set a new password for your Tribly account.",
};

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<AuthFormFallback />}>
      <ResetPasswordScreen />
    </Suspense>
  );
}

/**
 * Reached only through the recovery link in an email, which the callback route
 * exchanges for a short-lived session. Without that session the form cannot
 * succeed, so we say so instead of letting the member type a password twice.
 */
async function ResetPasswordScreen() {
  const userId = await getViewerUserId();

  if (!userId) {
    return (
      <AuthCard
        title="Reset link needed"
        description="Open the password reset link from your email to choose a new password."
        notice={{
          tone: "warning",
          message:
            "We could not find a valid reset session in this browser. Reset links expire quickly and can only be used once.",
        }}
        footer={
          <>
            Need a new link?{" "}
            <Link href="/forgot-password" className="font-medium text-brand-800 underline">
              Request another reset email
            </Link>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          Nothing was changed. Your current password still works.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Choose a new password"
      description="Pick something you have not used for Tribly before."
    >
      <ResetPasswordForm />
    </AuthCard>
  );
}
