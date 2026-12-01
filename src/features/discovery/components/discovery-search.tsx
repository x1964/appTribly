import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Discovery's single control: a free-text member search.
 *
 * The page deliberately offers no filter panel. Searching by name, username,
 * bio or city is the one thing a member needs here; the ranking behind the
 * results still uses shared interests and explains them on each card, so the
 * page stays personalised without asking the reader to configure it first.
 *
 * It is a plain `GET` form, so a search is shareable, bookmarkable, works
 * without JavaScript and survives a refresh.
 */
export function DiscoverySearch({ q }: { q: string | null }) {
  return (
    <form
      method="get"
      action="/discover"
      role="search"
      aria-label="Search members"
      className="w-full"
    >
      <div
        className={cn(
          "flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs transition",
          "focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/25",
        )}
      >
        <Search
          aria-hidden="true"
          className="ms-2.5 size-5 shrink-0 text-slate-400"
        />
        <input
          id="discover-q"
          name="q"
          type="search"
          defaultValue={q ?? ""}
          autoComplete="off"
          spellCheck={false}
          aria-label="Search members by name, username, bio or city"
          placeholder="Search by name, username, bio or city…"
          className="h-10 min-w-0 flex-1 bg-transparent text-base text-slate-900 outline-none placeholder:text-slate-400"
        />
        <Button type="submit" size="md" className="shrink-0 rounded-xl">
          Search
        </Button>
      </div>
    </form>
  );
}
