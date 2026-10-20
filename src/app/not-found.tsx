import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/layout/logo";

export default function NotFound() {
  return (
    <main
      id="main"
      className="mx-auto flex min-h-full w-full max-w-xl flex-1 flex-col items-center justify-center gap-5 px-4 py-20 text-center"
    >
      <Logo />
      <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">404</p>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
        We could not find that page
      </h1>
      <p className="text-slate-600">
        The link may be out of date, or the member, community or session it pointed to has been removed
        or is private.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink href="/discover">Go to discovery</ButtonLink>
        <ButtonLink href="/" variant="outline">
          Back to home
        </ButtonLink>
      </div>
      <p className="text-sm text-slate-500">
        If you followed a link from another member,{" "}
        <Link href="/tribes" className="font-medium text-brand-800 underline">
          browse the communities
        </Link>{" "}
        instead.
      </p>
    </main>
  );
}
