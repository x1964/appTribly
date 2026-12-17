import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/zwa/auth/auth-ui";
import { RegisterForm } from "@/components/zwa/auth/register-form";

export const metadata: Metadata = {
  title: "إنشاء حساب | 3zwa",
  description: "اعمل حسابك في 3zwa وابدأ اكتشاف الشلل المناسبة ليك.",
};

export default function RegisterPage() {
  return (
    <AuthShell
      footer={
        <>
          عندك حساب؟{" "}
          <Link href="/zwa/login" className="font-bold text-neon hover:underline">
            تسجيل الدخول
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthShell>
  );
}
