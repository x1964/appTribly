import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthSeparator } from "@/features/auth/components/auth-separator";
import { GoogleAuthButton } from "@/features/auth/components/google-auth-button";
import { SignUpForm } from "@/features/auth/components/sign-up-form";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Join Tribly, choose what you love, and meet people and communities who love it too.",
};

export default function SignUpPage() {
  return (
    <AuthCard
      eyebrow="New member"
      title="Create your Tribly account"
      description="Tell us what you love, and we will suggest people and communities who love it too. You can decide later whether other members can find you."
      footer={
        <>
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-brand-300 underline decoration-brand-300/40 underline-offset-4 transition-colors hover:text-brand-200"
          >
            Sign in
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <GoogleAuthButton intent="sign-up" />
        <AuthSeparator />
        <SignUpForm />
      </div>
    </AuthCard>
  );
}
