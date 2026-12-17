"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/zwa/toast";
import { ArrowLeft, Check, ChevronDown, Globe, Sparkles } from "lucide-react";
import { authInputClass, FieldError } from "@/components/zwa/auth/auth-ui";
import {
  getSupabaseBrowserClient,
  isGoogleOAuthEnabled,
} from "@/lib/zwa/supabase/client";
import { cn, normalizePhone } from "@/lib/zwa/utils";

const cities = ["القاهرة", "الإسكندرية", "الرياض", "دبي"];
const interests = ["قهوة", "بادل", "بيزنس", "جيمنج", "سفر"];

type RegisterErrors = {
  name?: string;
  contact?: string;
  city?: string;
  interests?: string;
  password?: string;
  confirmPassword?: string;
};

export function RegisterForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [city, setCity] = useState("");
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [loading, setLoading] = useState(false);

  function toggleInterest(interest: string) {
    setSelectedInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : [...current, interest],
    );
    setErrors((current) => ({ ...current, interests: undefined }));
  }

  function validate(): RegisterErrors {
    const nextErrors: RegisterErrors = {};
    const trimmedName = name.trim();
    const trimmedContact = contact.trim();

    if (trimmedName.length < 3) {
      nextErrors.name = "اكتب اسمك بالكامل.";
    }

    if (!trimmedContact) {
      nextErrors.contact = "اكتب الإيميل أو رقم الموبايل.";
    } else {
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
      const isPhone = /^\+?[0-9][0-9\s()-]{7,}$/.test(trimmedContact);
      if (!isEmail && !isPhone) {
        nextErrors.contact = "الإيميل أو الرقم مش واضح.";
      }
    }

    if (!city) {
      nextErrors.city = "اختار مدينتك.";
    }

    if (selectedInterests.length === 0) {
      nextErrors.interests = "اختار اهتمام واحد على الأقل.";
    }

    if (password.length < 8) {
      nextErrors.password = "كلمة المرور لازم تكون 8 حروف على الأقل.";
    }

    if (confirmPassword !== password) {
      nextErrors.confirmPassword = "كلمتا المرور مش متطابقتين.";
    }

    return nextErrors;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      toast.error("راجع البيانات", {
        description: "كمّل الحقول الناقصة وجرب تاني.",
      });
      return;
    }

    const supabase = getSupabaseBrowserClient();
    const trimmedContact = contact.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
    const metadata = {
      full_name: name.trim(),
      city,
      interests: selectedInterests,
      contact: isEmail ? trimmedContact : normalizePhone(trimmedContact),
    };

    setLoading(true);

    if (supabase) {
      const { error } = await supabase.auth.signUp(
        isEmail
          ? {
              email: trimmedContact,
              password,
              options: { data: metadata },
            }
          : {
              phone: normalizePhone(trimmedContact),
              password,
              options: { data: metadata, channel: "sms" },
            },
      );

      if (error) {
        setLoading(false);
        toast.error("مش قادر أنشئ الحساب", {
          description: error.message,
        });
        return;
      }
    }

    toast.success("تم إنشاء حسابك", {
      description: "جاري تجهيز دوائرك واقتراحاتك...",
    });
    router.push("/zwa/discover");
  }

  async function handleGoogleSignup() {
    const supabase = getSupabaseBrowserClient();

    if (!supabase || !isGoogleOAuthEnabled()) {
      toast.info("المتابعة بحساب جوجل", {
        description: "زرار جوجل هيظهر هنا لما نربط الحسابات.",
      });
      return;
    }

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/zwa/discover`,
        queryParams: {
          access_type: "offline",
          prompt: "consent",
        },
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
          <Sparkles className="size-5" />
        </div>
        <h1 className="mt-5 font-display text-3xl font-bold tracking-tight text-ink">
          اعمل حسابك
        </h1>
        <p className="mt-2 text-sm leading-6 text-muted-ink">
          دقيقتين وتكون داخل أول شلة مناسبة ليك.
        </p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-8 space-y-5">
        <div>
          <label
            htmlFor="register-name"
            className="mb-2 block text-sm font-bold text-ink"
          >
            الاسم بالكامل
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((current) => ({ ...current, name: undefined }));
            }}
            placeholder="اسمك زي ما هيظهر للناس"
            autoComplete="name"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "register-name-error" : undefined}
            className={authInputClass}
          />
          <FieldError id="register-name-error" message={errors.name} />
        </div>

        <div>
          <label
            htmlFor="register-contact"
            className="mb-2 block text-sm font-bold text-ink"
          >
            الإيميل أو رقم الموبايل
          </label>
          <input
            id="register-contact"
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
            aria-describedby={
              errors.contact ? "register-contact-error" : undefined
            }
            className={cn(authInputClass, "text-start")}
          />
          <FieldError id="register-contact-error" message={errors.contact} />
        </div>

        <div>
          <label
            htmlFor="register-city"
            className="mb-2 block text-sm font-bold text-ink"
          >
            المدينة
          </label>
          <div className="relative">
            <select
              id="register-city"
              name="city"
              value={city}
              onChange={(event) => {
                setCity(event.target.value);
                setErrors((current) => ({ ...current, city: undefined }));
              }}
              aria-invalid={Boolean(errors.city)}
              aria-describedby={errors.city ? "register-city-error" : undefined}
              className={cn(authInputClass, "appearance-none pe-10")}
            >
              <option value="" disabled>
                اختار مدينتك
              </option>
              {cities.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-ink" />
          </div>
          <FieldError id="register-city-error" message={errors.city} />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="text-sm font-bold text-ink">الاهتمامات</p>
            <span className="text-xs font-bold text-muted-ink">
              {selectedInterests.length} مختارة
            </span>
          </div>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="اختار اهتماماتك"
            aria-describedby={
              errors.interests ? "register-interests-error" : undefined
            }
          >
            {interests.map((interest) => {
              const selected = selectedInterests.includes(interest);
              return (
                <button
                  key={interest}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleInterest(interest)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-bold transition-all",
                    selected
                      ? "border-neon bg-neon text-forest shadow-[0_0_24px_rgba(204,255,0,0.18)]"
                      : "border-white/10 bg-white/[0.04] text-muted-ink hover:border-neon/30 hover:text-ink",
                  )}
                >
                  {selected ? <Check className="size-4" /> : null}
                  {interest}
                </button>
              );
            })}
          </div>
          <FieldError id="register-interests-error" message={errors.interests} />
        </div>

        <div>
          <label
            htmlFor="register-password"
            className="mb-2 block text-sm font-bold text-ink"
          >
            كلمة المرور
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((current) => ({ ...current, password: undefined }));
            }}
            placeholder="8 حروف على الأقل"
            autoComplete="new-password"
            dir="ltr"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? "register-password-error" : undefined
            }
            className={cn(authInputClass, "text-start")}
          />
          <FieldError id="register-password-error" message={errors.password} />
        </div>

        <div>
          <label
            htmlFor="register-confirm-password"
            className="mb-2 block text-sm font-bold text-ink"
          >
            تأكيد كلمة المرور
          </label>
          <input
            id="register-confirm-password"
            name="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={(event) => {
              setConfirmPassword(event.target.value);
              setErrors((current) => ({
                ...current,
                confirmPassword: undefined,
              }));
            }}
            placeholder="أعد كتابة كلمة المرور"
            autoComplete="new-password"
            dir="ltr"
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword
                ? "register-confirm-password-error"
                : undefined
            }
            className={cn(authInputClass, "text-start")}
          />
          <FieldError
            id="register-confirm-password-error"
            message={errors.confirmPassword}
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-neon text-base font-bold text-forest shadow-[0_0_36px_rgba(204,255,0,0.22)] transition hover:bg-neon/90 hover:shadow-[0_0_48px_rgba(204,255,0,0.32)] disabled:opacity-60"
        >
          {loading ? "جاري إنشاء الحساب..." : "إنشاء الحساب"}
          <ArrowLeft className="size-4" />
        </button>

        <div className="flex items-center gap-4 py-1">
          <span className="h-px flex-1 bg-white/10" />
          <span className="text-xs text-muted-ink">أو</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignup}
          className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-white/10 bg-white/[0.04] text-sm font-bold text-ink transition hover:border-white/20 hover:bg-white/[0.08]"
        >
          <Globe className="size-5" />
          المتابعة بحساب جوجل
        </button>
      </form>
    </div>
  );
}
