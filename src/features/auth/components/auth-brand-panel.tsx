import { Sparkles } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { InterestWave } from "@/features/auth/components/interest-wave";
import { APP_TAGLINE } from "@/lib/constants";

/**
 * The wide-screen half of the sign-in shell.
 *
 * It exists for one reason: a member who has just been asked for a password
 * deserves to know what they are signing in to. The heading and the paragraph
 * are facts about how the product behaves, not testimonials, member counts or a
 * badge nobody verified.
 *
 * The background is drawn rather than photographed: three blurred ribbons of the
 * brand green drift on different durations, with two crisp currents on top, so
 * the panel moves like water without any text sitting behind the copy. The one
 * line of the real interest catalogue at the bottom is the product's own
 * vocabulary moving through the composition, not decoration with invented words.
 */
function Aurora() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 animate-glow bg-[radial-gradient(40rem_24rem_at_18%_-4rem,rgba(0,201,80,0.30),transparent)]" />

      <svg
        viewBox="0 0 800 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="auth-aurora-a" x1="0" y1="0" x2="1" y2="0.2">
            <stop offset="0%" stopColor="#00c950" stopOpacity="0" />
            <stop offset="38%" stopColor="#4ed693" stopOpacity="0.55" />
            <stop offset="70%" stopColor="#00a542" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#00c950" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="auth-aurora-b" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#8ce6b8" stopOpacity="0" />
            <stop offset="45%" stopColor="#8ce6b8" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#8ce6b8" stopOpacity="0" />
          </linearGradient>
          <filter id="auth-aurora-blur" x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="38" />
          </filter>
        </defs>

        <g
          filter="url(#auth-aurora-blur)"
          className="animate-wave-drift origin-center"
          style={{ animationDuration: "26s" }}
        >
          <path
            d="M-120 620 C 120 470, 320 780, 540 610 S 820 470, 940 620"
            fill="none"
            stroke="url(#auth-aurora-a)"
            strokeWidth="170"
            strokeLinecap="round"
          />
          <path
            d="M-120 820 C 140 700, 340 920, 560 800 S 840 690, 940 820"
            fill="none"
            stroke="url(#auth-aurora-b)"
            strokeWidth="120"
            strokeLinecap="round"
          />
        </g>

        <g
          filter="url(#auth-aurora-blur)"
          className="animate-wave-drift origin-center"
          style={{ animationDuration: "20s", animationDelay: "-7s" }}
        >
          <path
            d="M-120 420 C 160 330, 360 530, 580 430 S 850 340, 940 420"
            fill="none"
            stroke="url(#auth-aurora-a)"
            strokeWidth="120"
            strokeLinecap="round"
            opacity="0.5"
          />
        </g>

        <g
          className="animate-wave-drift origin-center"
          style={{ animationDuration: "17s", animationDelay: "-4s" }}
        >
          <path
            d="M-120 700 C 150 590, 350 820, 570 705 S 840 600, 940 700"
            fill="none"
            stroke="url(#auth-aurora-b)"
            strokeWidth="1.1"
          />
        </g>

        <g
          className="animate-wave-drift origin-center"
          style={{ animationDuration: "23s", animationDelay: "-11s" }}
        >
          <path
            d="M-120 790 C 160 690, 360 900, 580 795 S 850 690, 940 790"
            fill="none"
            stroke="url(#auth-aurora-b)"
            strokeWidth="0.9"
            opacity="0.7"
          />
        </g>
      </svg>

      <div className="absolute -bottom-40 -right-32 size-[30rem] rounded-full border border-white/10" />
      <div className="absolute -bottom-28 -right-24 size-[22rem] rounded-full border border-white/10" />
    </div>
  );
}

export function AuthBrandPanel() {
  return (
    <aside className="relative isolate hidden overflow-hidden rounded-[2rem] bg-brand-950 text-white lg:sticky lg:top-4 lg:order-first lg:flex lg:h-[calc(100dvh-2rem)] lg:self-start lg:flex-col lg:p-8 xl:p-10">
      <Aurora />

      <div className="absolute inset-x-0 bottom-0 -z-10 h-[60%] min-h-[22rem] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_16%,black_88%,transparent)]">
        <InterestWave className="h-full" />
      </div>

      <div className="flex items-center justify-between gap-4">
        <Logo className="text-white" accentClassName="text-brand-300" size="md" />
        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-100/80">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-400" />
          Early access
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-start pt-16">
        <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-100">
          <Sparkles aria-hidden="true" className="size-3.5 text-brand-300" />
          Interest-first, not follower-first
        </p>

        <h2 className="mt-5 max-w-[24rem] text-balance text-[2rem] font-semibold leading-[1.05] tracking-[-0.045em] text-white xl:text-[2.35rem]">
          {APP_TAGLINE}
        </h2>

        <p className="mt-4 max-w-[23rem] text-[13px] leading-6 text-brand-100/70">
          Tribly connects people through the interests they actually share — and shows you which
          ones, so a suggestion is something you can check rather than trust.
        </p>
      </div>
    </aside>
  );
}
