import { Lock } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { APP_TAGLINE } from "@/lib/constants";

/**
 * The wide-screen half of the sign-in shell.
 *
 * It answers one question before the visitor types a password: what am I
 * signing in to? The answer is the product's own behaviour, listed as three
 * statements that can be checked in the app — no testimonials, no member
 * counts, no badge nobody verified.
 *
 * The surface is drawn rather than photographed: a setting of fine grid lines
 * under a soft green light, with two quiet rings in the lower corner. It is
 * deliberately still. Motion belongs to the product, not to the door.
 */
const PRINCIPLES = [
  {
    number: "01",
    title: "Interests before followers",
    body: "Discovery is ordered by what you have in common, never by popularity.",
  },
  {
    number: "02",
    title: "The overlap is named",
    body: "Every suggestion shows which interests you share, so it can be checked.",
  },
  {
    number: "03",
    title: "You decide who sees you",
    body: "Visibility is a choice, and blocking works in both directions.",
  },
];

function PanelBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_-10%,rgba(0,201,80,0.17),transparent_62%)]" />
      <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] [background-size:3.5rem_3.5rem] [mask-image:linear-gradient(to_bottom,black,transparent_88%)]" />
      <div className="absolute -bottom-52 -start-40 size-[34rem] rounded-full border border-white/[0.07]" />
      <div className="absolute -bottom-44 -start-32 size-[26rem] rounded-full border border-white/[0.05]" />
      <div className="absolute -end-24 top-1/3 size-40 rounded-full bg-brand-500/10 blur-3xl" />
    </div>
  );
}

export function AuthBrandPanel() {
  return (
    <aside className="relative isolate hidden overflow-hidden border-e border-white/10 bg-[#04120b] text-white lg:sticky lg:top-0 lg:order-first lg:flex lg:min-h-dvh lg:self-start lg:flex-col lg:justify-between lg:px-12 lg:py-10 xl:px-16 xl:py-12">
      <PanelBackdrop />

      <div>
        <Logo className="text-white" accentClassName="text-brand-300" size="md" />

        <p className="mt-10 inline-flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-brand-200/80">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-brand-400" />
          Interest-first social discovery
        </p>

        <h2 className="mt-4 max-w-[21rem] text-balance text-[2.1rem] font-semibold leading-[1.02] tracking-[-0.045em] text-white xl:text-[2.5rem]">
          {APP_TAGLINE}
        </h2>

        <p className="mt-3 max-w-[21rem] text-[13px] leading-6 text-white/55">
          Tribly connects people through the interests they actually share — and shows you which
          ones, so a suggestion can be checked rather than trusted.
        </p>
      </div>

      <ul className="my-6 divide-y divide-white/10 border-y border-white/10 [@media(max-height:44rem)]:hidden">
        {PRINCIPLES.map((principle) => (
          <li
            key={principle.number}
            className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-4 py-3.5"
          >
            <span className="pt-0.5 font-mono text-[11px] tracking-[0.08em] text-brand-300/80">
              {principle.number}
            </span>
            <div>
              <p className="text-sm font-medium text-white">{principle.title}</p>
              <p className="mt-1 text-[12.5px] leading-6 text-white/50">{principle.body}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="border-t border-white/10 pt-5">
        <div className="flex items-center justify-between gap-4">
          <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-white/35">
            Account security
          </p>
          <Lock aria-hidden="true" className="size-3.5 text-brand-300/70" />
        </div>
        <p className="mt-3 max-w-[19rem] text-[11px] leading-5 text-white/40">
          Passwords are sent over an encrypted connection and checked on the server. Tribly never
          stores them in its own database.
        </p>
      </div>
    </aside>
  );
}
