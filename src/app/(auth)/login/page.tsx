import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/features/auth/components/auth-card";
import { AuthFormFallback } from "@/features/auth/components/auth-form-fallback";
import { LoginForm } from "@/features/auth/components/login-form";
import { noticeFromSearchParams } from "@/features/auth/messages";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { isSafeInternalPath } from "@/lib/redirects";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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
      title="Welcome back"
      description={
        nextPath
          ? "Sign in to continue to the page you were trying to open."
          : "Sign in to reach your tribes and coworking sessions."
      }
      notice={
        notice ?? (isSupabaseConfigured() ? null : noticeFromSearchParams({ notice: "not-configured" }))
      }
      footer={
        <>
          New to Tribly?{" "}
          <Link href="/sign-up" className="font-medium text-brand-800 underline">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm nextPath={nextPath} />
    </AuthCard>
  );
}
