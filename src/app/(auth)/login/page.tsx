import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthFormFallback } from "@/features/auth/components/auth-form-fallback";
import { AuthSeparator } from "@/features/auth/components/auth-separator";
import { GoogleAuthButton } from "@/features/auth/components/google-auth-button";
import { LoginForm } from "@/features/auth/components/login-form";
import { noticeFromSearchParams } from "@/features/auth/messages";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isSafeInternalPath } from "@/lib/redirects";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to Tribly to reach people and communities who share your interests.",
};

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense fallback={<AuthFormFallback />}>
      <LoginScreen searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginScreen({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const notice = noticeFromSearchParams(params);
  const requested = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = isSafeInternalPath(requested) ? requested : null;

  return (
    <AuthCard
      eyebrow="Sign in"
      title="Welcome back"
      description={
        nextPath
          ? "Sign in to continue to the page you were trying to open."
          : "Sign in to reach people who share your interests, and the communities built around them."
      }
      notice={
        notice ?? (isSupabaseConfigured() ? null : noticeFromSearchParams({ notice: "not-configured" }))
      }
      footer={
        <>
          New to Tribly?{" "}
          <Link
            href="/sign-up"
            className="font-semibold text-brand-300 underline decoration-brand-300/40 underline-offset-4 transition-colors hover:text-brand-200"
          >
            Create an account
          </Link>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <GoogleAuthButton intent="sign-in" nextPath={nextPath} />
        <AuthSeparator />
        <LoginForm nextPath={nextPath} />
      </div>
    </AuthCard>
  );
}
