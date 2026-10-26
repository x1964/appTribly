import { Check, Lock, ShieldCheck, Sparkles, UserRound, Users } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { APP_TAGLINE } from "@/lib/constants";
import { interestEmoji, interestLabel } from "@/lib/labels";

/**
 * The left half of the sign-in shell.
 *
 * It exists for one reason: a member who has just been asked for a password
 * deserves to know what they are signing in to. Every sentence here is a fact
 * about how the product behaves (the matching is explainable, the profile is
 * private until listed, the password is checked on the server), not a
 * testimonial, a member count or a badge nobody verified.
 *
 * The illustration is the product's own idea drawn at small scale: two people,
 * a dashed line, and the interests that put them on the same screen. It is
 * decorative, so it is `aria-hidden` and its animation is switched off by the
 * reduced-motion block in `globals.css`.
 */
const SHARED = ["photography", "hiking"] as const;

const ASSURANCES = [
  {
    icon: ShieldCheck,
    title: "Checked on the server",
    body: "Your password is verified by Supabase Auth, never in the browser.",
  },
  {
    icon: Sparkles,
    title: "Every match explained",
    body: "A suggestion names the interests it was built from.",
  },
  {
    icon: Lock,
    title: "Private until you choose",
    body: "Nobody finds your profile until you appear in discovery.",
  },
];

export function AuthBrandPanel() {
  return (
    <aside className="relative isolate hidden overflow-hidden bg-brand-950 text-white lg:order-first lg:flex lg:flex-col lg:justify-between lg:gap-10 lg:p-10 xl:p-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 animate-glow bg-[radial-gradient(38rem_22rem_at_20%_-2rem,rgba(0,201,80,0.28),transparent)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-20 [mask-image:radial-gradient(40rem_30rem_at_30%_10%,black,transparent)] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:48px_48px]"
      />

      <Logo className="text-white" accentClassName="text-brand-300" size="md" />

      <div className="max-w-md">
        <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-brand-100">
          <Sparkles aria-hidden="true" className="size-3.5" />
          Interest-first, not follower-first
        </p>

        <h2 className="mt-5 text-3xl font-semibold leading-tight tracking-tight text-white xl:text-4xl">
          {APP_TAGLINE}
        </h2>

        <p className="mt-3 leading-relaxed text-brand-100/80">
          Tribly connects people through the interests they actually share — and shows you which
          ones, so a suggestion is something you can check rather than trust.
        </p>

        <div
          aria-hidden="true"
          className="mt-8 rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm"
        >
          <div className="flex items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-500 text-brand-950">
              <UserRound className="size-5" />
            </span>
            <div className="dash-line flex-1" />
            <span className="relative grid place-items-center">
              <span className="absolute grid size-8 place-items-center rounded-full border border-white/20 bg-brand-950">
                <Users className="size-3.5 text-brand-200" />
              </span>
            </span>
            <div className="dash-line flex-1" />
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15 text-white ring-2 ring-white/10">
              <UserRound className="size-5" />
            </span>
          </div>

          <p className="mt-4 text-sm font-medium text-white">
            You both enjoy {interestLabel(SHARED[0])} and {interestLabel(SHARED[1])}.
          </p>

          <ul className="mt-3 flex flex-wrap gap-2">
            {SHARED.map((value) => (
              <li
                key={value}
                className="inline-flex items-center gap-1.5 rounded-full border border-brand-400/40 bg-brand-500/15 px-2.5 py-1 text-xs font-medium text-brand-100"
              >
                <Check className="size-3 text-brand-300" />
                {interestLabel(value)}
              </li>
            ))}
            <li className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs text-brand-100/80">
              <span>{interestEmoji("reading")}</span>
              {interestLabel("reading")}
            </li>
          </ul>
        </div>
      </div>

      <ul className="flex flex-col gap-4">
        {ASSURANCES.map((item) => (
          <li key={item.title} className="flex items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-brand-200">
              <item.icon aria-hidden="true" className="size-4" />
            </span>
            <div>
              <p className="text-sm font-semibold text-white">{item.title}</p>
              <p className="text-xs leading-relaxed text-brand-100/70">{item.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}
