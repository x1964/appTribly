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
      title="Create your Tribly account"
      description="Tell us what you love, and we will suggest people and communities who love it too. You can decide later whether other members can find you."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand-800 underline">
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
