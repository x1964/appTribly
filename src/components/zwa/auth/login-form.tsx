"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/zwa/toast";
import { ArrowLeft, Globe, LogIn } from "lucide-react";
import { authInputClass, FieldError } from "@/components/zwa/auth/auth-ui";
import {
  getSupabaseBrowserClient,
  isGoogleOAuthEnabled,
} from "@/lib/zwa/supabase/client";
import { cn, normalizePhone } from "@/lib/zwa/utils";

type LoginErrors = {
  contact?: string;
  password?: string;
};

export function LoginForm() {
  const router = useRouter();
  const [contact, setContact] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<LoginErrors>({});
  const [loading, setLoading] = useState(false);

  function validate(): LoginErrors {
    const nextErrors: LoginErrors = {};
    const trimmedContact = contact.trim();

    if (!trimmedContact) {
      nextErrors.contact = "اكتب الإيميل أو رقم الموبايل.";
    } else {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
      const isPhone = /^\+?[0-9][0-9\s()-]{7,}$/.test(trimmedContact);
      if (!isEmail && !isPhone) {
        nextErrors.contact = "الإيميل أو الرقم مش واضح.";
      }
    }

    if (password.length < 6) {
      nextErrors.password = "كلمة المرور لازم تكون 6 حروف على الأقل.";
    }

    return nextErrors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      toast.error("راجع البيانات", {
        description: "تأكد من الإيميل أو الرقم وكلمة المرور.",
      });
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const trimmedContact = contact.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);

    setLoading(true);

    if (supabase) {
      const { error } = await supabase.auth.signInWithPassword(
        isEmail
          ? { email: trimmedContact, password }
          : { phone: normalizePhone(trimmedContact), password },
      );

      if (error) {
        setLoading(false);
        toast.error("مش قادر أسجل دخولك", {
          description: error.message,
        });
        return;
      }
    }

    toast.success("تم تسجيل الدخول", {
      description: "جاري تحويلك إلى صفحة الاستكشاف...",
    });
    router.push("/zwa/discover");
  }

  async function handleGoogleLogin() {
    const supabase = getSupabaseBrowserClient();

    if (!supabase || !isGoogleOAuthEnabled()) {
      toast.info("الدخول بحساب جوجل", {
        description: "زرار جوجل هيظهر هنا لما نربط الحسابات.",
      });
      return;
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/zwa/discover`,
      },
    });

    if (error) {
      toast.error("مش قادر أفتح جوجل", {
        description: error.message,
      });
    }
  }

  return (
    <div>
      <div className="text-center">
        <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-forest text-neon ring-1 ring-neon/20">
          <LogIn className="size-5" />
        </div>
        <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-ink">
          أهلاً بعودتك
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-ink">
          سجّل دخولك وكمّل دوائرك من حيث وقفت.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        <div>
          <label
            htmlFor="login-contact"
            className="mb-2 block text-sm font-bold text-ink"
          >
            الإيميل أو رقم الموبايل
          </label>
          <input
            id="login-contact"
            name="contact"
            type="text"
            value={contact}
            onChange={(event) => {
              setContact(event.target.value);
              setErrors((current) => ({ ...current, contact: undefined }));
            }}
            placeholder="name@email.com أو +20 1xx xxx xxxx"
            autoComplete="username"
            dir="ltr"
            aria-invalid={Boolean(errors.contact)}
            aria-describedby={errors.contact ? "login-contact-error" : undefined}
            className={cn(authInputClass, "text-start")}
          />
          <FieldError id="login-contact-error" message={errors.contact} />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <label
              htmlFor="login-password"
              className="block text-sm font-bold text-ink"
            >
              كلمة المرور
            </label>
            <button
              type="button"
              onClick={() =>
                toast.info("إعادة تعيين كلمة المرور", {
                  description: "هنبعتلك رابط على الإيميل أو الواتساب.",
                })
              }
              className="text-xs font-bold text-neon transition-colors hover:text-neon/80"
            >
              نسيت كلمة المرور؟
            </button>
          </div>
          <input
            id="login-password"
            name="password"
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((current) => ({ ...current, password: undefined }));
            }}
            placeholder="••••••••"
            autoComplete="current-password"
            dir="ltr"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? "login-password-error" : undefined
            }
            className={cn(authInputClass, "text-start")}
          />
          <FieldError id="login-password-error" message={errors.password} />
        </div>

        <label className="flex cursor-pointer items-center gap-3 text-sm text-muted-ink">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
            className="size-4 rounded border-white/20 bg-white/5 accent-[#CCFF00]"
          />
          تذكرني على الجهاز ده
        </label>

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-neon text-base font-bold text-forest shadow-[0_0_36px_rgba(204,255,0,0.22)] transition hover:bg-neon/90 hover:shadow-[0_0_48px_rgba(204,255,0,0.32)] disabled:opacity-60"
        >
          {loading ? "جاري الدخول..." : "تسجيل الدخول"}
          <ArrowLeft className="size-4" />
        </button>

        <div className="flex items-center gap-4 py-1">
          <span className="h-px flex-1 bg-white/10" />
          <span className="text-xs text-muted-ink">أو</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-white/10 bg-white/[0.04] text-sm font-bold text-ink transition hover:border-white/20 hover:bg-white/[0.08]"
        >
          <Globe className="size-5" />
          المتابعة بحساب جوجل
        </button>
      </form>
    </div>
  );
}
