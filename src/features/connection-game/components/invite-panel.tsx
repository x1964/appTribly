"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Search, UserPlus } from "lucide-react";
import {
  inviteConnectionGamePlayerAction,
  searchConnectionGameCandidatesAction,
} from "@/features/connection-game/actions";
import type { ConnectionGameCandidate } from "@/features/connection-game/types";
import { CONNECTION_GAME_SEARCH_MIN } from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { TriblySpinner } from "@/components/ui/tribly-loader";

/**
 * Host-only member search, drawn inside the waiting room.
 *
 * The search is a Server Action, not a browser query: `connection_game_invite_candidates()`
 * checks that the caller owns a waiting room before it returns a name, so this
 * component cannot be used as a member directory. Results are a debounced
 * reflection of the typed term; the invitation is the only thing that writes.
 *
 * A successful invitation is shown immediately (the row says "Invited"), then
 * `router.refresh()` replaces the page with the database's guest list. The
 * pending row is real either way: the function returned without an error.
 */
export function ConnectionGameInvitePanel({
  gameId,
  slots,
}: {
  gameId: string;
  /** Places left on the guest list (joined + pending invitations). */
  slots: number;
}) {
  const router = useRouter();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<ConnectionGameCandidate[]>([]);
  const [hasSearched, setHasSearched] = useState(false);
  const [invited, setInvited] = useState<string[]>([]);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);

  useEffect(() => {
    const term = query.trim();
    if (term.length < CONNECTION_GAME_SEARCH_MIN) return;

    let cancelled = false;
    const handle = window.setTimeout(() => {
      void (async () => {
        const result = await searchConnectionGameCandidatesAction({
          gameId,
          query: term,
        });
        if (cancelled) return;

        setHasSearched(true);
        if (result.status === "error") {
          setSearchError(result.message);
          setCandidates([]);
          return;
        }

        setSearchError(null);
        setCandidates(result.candidates);
      })();
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [gameId, query]);

  function changeQuery(value: string) {
    setQuery(value);
    setCandidates([]);
    setHasSearched(false);
    setSearchError(null);
    setInviteError(null);
  }

  async function invite(candidate: ConnectionGameCandidate) {
    setInvitingId(candidate.userId);
    setInviteError(null);

    const result = await inviteConnectionGamePlayerAction({
      gameId,
      memberId: candidate.userId,
    });

    setInvitingId(null);

    if (result.status === "error") {
      setInviteError(result.message);
      return;
    }

    setInvited((current) => [...current, candidate.userId]);
    setCandidates((current) => current.filter((row) => row.userId !== candidate.userId));
    router.refresh();
  }

  const term = query.trim();
  const shortTerm = term.length > 0 && term.length < CONNECTION_GAME_SEARCH_MIN;
  const searching = term.length >= CONNECTION_GAME_SEARCH_MIN && !hasSearched && !searchError;

  return (
    <section className="rounded-3xl bg-white p-5 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_18px_32px_-26px_rgba(15,23,42,0.4)] ring-1 ring-slate-900/5">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-brand-800">
          <UserPlus aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-900">Invite people you know</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Search by name or @username. They get the invitation in their Connection Game lobby
            and can accept or decline it.
          </p>
        </div>
      </div>

      {slots <= 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
          The guest list is full — eight people is the limit for one room.
        </p>
      ) : (
        <>
          <div className="relative mt-4">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
            />
            <label htmlFor={searchId} className="sr-only">
              Search members to invite
            </label>
            <input
              id={searchId}
              type="search"
              value={query}
              onChange={(event) => changeQuery(event.currentTarget.value)}
              placeholder="Search by name or @username"
              autoComplete="off"
              aria-busy={searching}
              className="min-h-11 w-full rounded-xl border border-slate-300 bg-white py-2 pe-9 ps-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
            />
            {searching ? (
              <TriblySpinner
                size="sm"
                className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-brand-700"
              />
            ) : null}
          </div>

          <p aria-live="polite" className="mt-2 min-h-4 text-xs text-slate-500">
            {shortTerm
              ? `Type at least ${CONNECTION_GAME_SEARCH_MIN} characters.`
              : term.length >= CONNECTION_GAME_SEARCH_MIN && !hasSearched && !searchError
                ? "Searching…"
                : hasSearched && candidates.length === 0 && invited.length > 0
                  ? "Invitation sent. Search for somebody else, or share the room link."
                  : hasSearched && candidates.length === 0 && !searchError
                    ? "No members match that name. Check the spelling, or share the room link instead."
                    : `Up to ${slots} more ${slots === 1 ? "person" : "people"} can be invited.`}
          </p>

          {searchError ? (
            <Alert tone="error" className="mt-2">
              {searchError}
            </Alert>
          ) : null}

          {inviteError ? (
            <Alert tone="error" className="mt-2">
              {inviteError}
            </Alert>
          ) : null}

          {candidates.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-1">
              {candidates.map((candidate) => {
                const sent = invited.includes(candidate.userId);
                const busy = invitingId === candidate.userId;

                return (
                  <li
                    key={candidate.userId}
                    className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50"
                  >
                    <Avatar name={candidate.displayName} src={candidate.avatarUrl} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-slate-900">
                        {candidate.displayName}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        @{candidate.username}
                      </span>
                    </span>

                    {sent ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-brand-800">
                        <Check aria-hidden="true" className="size-3.5" />
                        Invited
                      </span>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busy || invitingId !== null}
                        aria-busy={busy}
                        onClick={() => void invite(candidate)}
                        aria-label={`Invite ${candidate.displayName}`}
                      >
                        {busy ? (
                          <TriblySpinner size="xs" />
                        ) : (
                          <UserPlus aria-hidden="true" className="size-3.5" />
                        )}
                        {busy ? "Inviting…" : "Invite"}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : null}
        </>
      )}
    </section>
  );
}
