import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/zwa/auth/auth-ui";
import { LoginForm } from "@/components/zwa/auth/login-form";

export const metadata: Metadata = {
  title: "تسجيل الدخول | 3zwa",
  description: "سجّل دخولك إلى 3zwa وكمّل دوائرك وخروجاتك.",
};

export default function LoginPage() {
  return (
    <AuthShell
      footer={
        <>
          محتاج حساب؟{" "}
          <Link href="/zwa/register" className="font-bold text-neon hover:underline">
            إنشاء حساب
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthShell>
  );
}
