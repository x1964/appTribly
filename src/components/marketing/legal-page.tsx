import type { ReactNode } from "react";

/**
 * The shared shell for the public legal and contact pages.
 *
 * They are deliberately short. Each one states only what the product actually
 * does today, and each one says outright that Tribly is in early access, so a
 * reader is never handed a full corporate notice that the product cannot yet
 * honour. The prose class keeps the paragraphs readable without a typography
 * plugin, and the page lives under `(marketing)` so it shares the real header
 * and footer.
 */
export function LegalPage({
  title,
  lead,
  sections,
  children,
}: {
  title: string;
  lead: string;
  sections: { heading: string; body: string }[];
  children?: ReactNode;
}) {
  return (
    <div className="bg-white">
      <article className="mx-auto w-full max-w-[75rem] px-5 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-800">
            Early access
          </p>
          <h1 className="mt-3 text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.035em] text-slate-950 sm:text-5xl">
            {title}
          </h1>
          <p className="mt-5 text-base leading-7 text-slate-600">{lead}</p>

          <div className="mt-10 flex flex-col gap-8 border-t border-slate-200 pt-10">
            {sections.map((section) => (
              <section key={section.heading}>
                <h2 className="text-lg font-semibold tracking-[-0.01em] text-slate-950">
                  {section.heading}
                </h2>
                <p className="mt-2 text-base leading-7 text-slate-600">{section.body}</p>
              </section>
            ))}
          </div>

          {children ? <div className="mt-10">{children}</div> : null}
        </div>
      </article>
    </div>
  );
}
