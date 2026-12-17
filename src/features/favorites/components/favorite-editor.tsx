"use client";

import {
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type RefObject,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  ShieldQuestion,
  Trash2,
} from "lucide-react";
import { saveFavoritesAction } from "@/features/favorites/actions";
import {
  draftMatchesSearch,
  emptyFavoriteDraft,
  FAVORITE_RULES,
  FAVORITE_SEARCH_COPY,
  favoriteDraft,
  favoriteDraftFromSearch,
  favoriteItemsFromDrafts,
  MAX_FAVORITE_ROWS,
  type FavoriteDraft,
} from "@/features/favorites/rules";
import { FavoriteArtwork } from "@/features/favorites/components/favorite-artwork";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { controlClass } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { favoriteKindLabel } from "@/lib/labels";
import {
  FAVORITE_CREDIT_LENGTH,
  FAVORITE_SEARCH,
  FAVORITE_TITLE_LENGTH,
  FAVORITE_YEAR_RANGE,
  type FavoriteKind,
} from "@/lib/constants";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";
import { cn } from "@/lib/utils";
import type {
  FavoriteItem,
  FavoriteSearchAvailability,
  FavoriteSearchResponse,
  FavoriteSearchResult,
} from "@/features/favorites/types";

/**
 * The dialog that edits one favourite list.
 *
 * A native `<dialog>`, like every other modal in the product, so focus trapping,
 * Escape and the backdrop are the platform's rather than ours.
 *
 * Two ways in, one list out:
 *
 *   * **Search** asks `/api/favorites/search`, which is the only part of the
 *     product that talks to Google Books, YouTube or TMDB. The provider's
 *     stable id, artwork and public page travel with the entry, so a reload
 *     draws the same cover without searching again.
 *   * **By hand** keeps the 0013 behaviour working, including on a deployment
 *     with no catalogue credential. A hand-written entry has no artwork, and the
 *     dialog says so rather than inventing one.
 *
 * The rows are one piece of client state submitted as a single hidden JSON
 * document. That is deliberate: an entry is a group of values, so `title[]` /
 * `year[]` arrays would lose which value belonged to which entry the moment a
 * row was removed — and removing a row is a click, not an edge case. Reordering
 * is the same list in a different order; positions are re-derived on save.
 *
 * Opening always rebuilds the rows from what the server last said, so an
 * abandoned edit is discarded and the dialog never reopens on a stale draft.
 */

type SearchView = {
  status:
    | "idle"
    | "searching"
    | "results"
    | "empty"
    | "error"
    | "unconfigured"
    | "rate-limited";
  results: FavoriteSearchResult[];
  message?: string;
};

export function FavoriteEditor({
  kind,
  items,
  availability,
  label = "Edit",
  variant = "text",
}: {
  kind: FavoriteKind;
  items: FavoriteItem[];
  availability: FavoriteSearchAvailability;
  /** "Edit" beside a heading, or the label of a kind inside a combined shelf. */
  label?: string;
  /** "text" is the heading control; "empty" is the dashed invitation. */
  variant?: "text" | "empty";
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const baseId = useId();
  const titleId = `${baseId}-title`;
  const descriptionId = `${baseId}-description`;
  const searchId = `${baseId}-search`;
  const statusId = `${baseId}-search-status`;
  const heading = favoriteKindLabel(kind);

  const [rows, setRows] = useState<FavoriteDraft[]>(() => openedRows(items));
  const [confirmation, setConfirmation] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<SearchView>({ status: "idle", results: [] });

  // The dialog closes only after the write really landed, so a refused entry
  // stays on screen with its message instead of disappearing with the dialog.
  const [state, formAction] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      const result = await saveFavoritesAction(previous, formData);

      if (result.status === "success") {
        dialogRef.current?.close();
        setConfirmation(result.message ?? null);
      }

      return result;
    },
    IDLE_ACTION_STATE,
  );

  const term = query.trim();

  // Debounced search. Aborting the previous request is what keeps a fast typist
  // from drawing results for "cl" after results for "clean". A query shorter
  // than the minimum is cleared by the change handler rather than here: an
  // effect that sets state on every keystroke would render twice per character.
  useEffect(() => {
    if (!availability.configured) return;

    if (term.length < FAVORITE_SEARCH.queryMin) return;

    const controller = new AbortController();
    let active = true;

    const timer = setTimeout(async () => {
      setSearch({ status: "searching", results: [] });

      try {
        const url = `/api/favorites/search?kind=${kind}&q=${encodeURIComponent(term)}`;
        const response = await fetch(url, { signal: controller.signal });
        const body = (await response.json()) as FavoriteSearchResponse;
        if (!active) return;

        if (body.status === "ok") {
          setSearch({
            status: body.results.length > 0 ? "results" : "empty",
            results: body.results,
          });
          return;
        }

        if (body.status === "unconfigured") {
          setSearch({
            status: "unconfigured",
            results: [],
            message: body.variable,
          });
          return;
        }

        if (body.status === "rate-limited") {
          setSearch({ status: "rate-limited", results: [], message: body.message });
          return;
        }

        if (body.status === "invalid") {
          setSearch({ status: "empty", results: [], message: body.message });
          return;
        }

        setSearch({ status: "error", results: [] });
      } catch {
        if (active) setSearch({ status: "error", results: [] });
      }
    }, FAVORITE_SEARCH.debounceMs);

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [term, kind, availability.configured]);

  function open() {
    setRows(openedRows(items));
    setQuery("");
    setSearch({ status: "idle", results: [] });
    setConfirmation(null);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => searchRef.current?.focus());
  }

  function close() {
    dialogRef.current?.close();
  }

  function changeQuery(value: string) {
    setQuery(value);
    // Below the minimum there is nothing to search, so drop the previous
    // results instead of leaving them on screen for a query nobody asked.
    if (value.trim().length < FAVORITE_SEARCH.queryMin) {
      setSearch({ status: "idle", results: [] });
    }
  }

  function update(index: number, patch: Partial<FavoriteDraft>) {
    setRows((current) =>
      current.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  function addBlank() {
    setRows((current) =>
      current.length >= MAX_FAVORITE_ROWS ? current : [...current, emptyFavoriteDraft()],
    );
  }

  function addResult(result: FavoriteSearchResult) {
    setRows((current) => {
      if (current.length >= MAX_FAVORITE_ROWS) return current;
      if (current.some((row) => draftMatchesSearch(row, result))) return current;
      return [...current, favoriteDraftFromSearch(result)];
    });
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, position) => position !== index));
  }

  function moveRow(index: number, delta: -1 | 1) {
    setRows((current) => {
      const target = index + delta;
      if (target < 0 || target >= current.length) return current;
      const next = [...current];
      const [row] = next.splice(index, 1);
      next.splice(target, 0, row);
      return next;
    });
  }

  const payload = JSON.stringify(favoriteItemsFromDrafts(kind, rows));
  const formError = state.fieldErrors?.items ?? state.fieldErrors?.kind;
  const everyRowNamed = rows.every((row) => row.title.trim().length > 0);
  const full = rows.length >= MAX_FAVORITE_ROWS;

  return (
    <>
      <span role="status" className="sr-only">
        {confirmation ?? ""}
      </span>

      {variant === "empty" ? (
        <Button
          variant="outline"
          onClick={open}
          aria-haspopup="dialog"
          className="min-h-14 w-full justify-center rounded-xl border-2 border-dashed border-slate-200 bg-white text-sm font-normal text-slate-500 hover:border-brand-300 hover:bg-brand-50/30 hover:text-brand-700"
        >
          <Plus aria-hidden="true" className="size-4" />
          Add {heading.toLowerCase()}
        </Button>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          onClick={open}
          aria-haspopup="dialog"
          aria-label={`Edit ${heading.toLowerCase()}`}
          className="h-8 gap-1.5 px-2 text-xs font-medium text-brand-700 hover:bg-brand-50 hover:text-brand-800"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
          {label}
        </Button>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(44rem,calc(100vw-2rem))] max-sm:max-h-[92dvh]",
        )}
      >
        <form action={formAction} className="flex max-h-[85dvh] flex-col max-sm:max-h-[92dvh]">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="items" value={payload} />

          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                {heading}
              </h2>
              <p id={descriptionId} className="text-sm leading-relaxed text-slate-600">
                {FAVORITE_SEARCH_COPY.dialogDescription}
              </p>
            </div>
            <DialogCloseButton onClick={close} label={`Close the ${heading} editor`} />
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="border-b border-slate-100 p-4 sm:p-5">
              <SearchPanel
                kind={kind}
                availability={availability}
                searchId={searchId}
                statusId={statusId}
                searchRef={searchRef}
                query={query}
                onQueryChange={changeQuery}
                search={search}
                rows={rows}
                onAdd={addResult}
              />
            </div>

            <div className="flex flex-col gap-3 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  Your list{" "}
                  <span className="font-normal text-slate-500 tabular-nums">
                    {rows.length}/{MAX_FAVORITE_ROWS}
                  </span>
                </h3>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={addBlank}
                  disabled={full}
                  className="h-8"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  Blank entry
                </Button>
              </div>

              {state.status === "error" && state.message ? (
                <Alert tone="error">{formError ?? state.message}</Alert>
              ) : null}

              {rows.length === 0 ? (
                <div className="flex flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 px-4 py-6 text-center">
                  <p className="text-sm font-medium text-slate-700">This list is empty.</p>
                  <p className="max-w-sm text-xs leading-relaxed text-slate-500">
                    Pick a result above, or add a blank entry and fill it in yourself. Saving with
                    nothing here clears the list.
                  </p>
                </div>
              ) : (
                <ul className="flex flex-col gap-2">
                  {rows.map((row, index) => (
                    <FavoriteRow
                      key={`${row.provider ?? "manual"}-${row.providerId ?? index}`}
                      kind={kind}
                      row={row}
                      index={index}
                      total={rows.length}
                      state={state}
                      onChange={update}
                      onRemove={removeRow}
                      onMove={moveRow}
                    />
                  ))}
                </ul>
              )}

              <p className="text-xs leading-relaxed text-slate-500">
                {FAVORITE_SEARCH_COPY.manualHint}
              </p>

              {full ? (
                <p className="text-xs text-slate-500">
                  A list holds up to {MAX_FAVORITE_ROWS} entries.
                </p>
              ) : null}
            </div>
          </div>

          <footer className="flex shrink-0 flex-col gap-2 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <p className="text-xs text-slate-500">
              {everyRowNamed
                ? "Your order is kept. Saving replaces this list."
                : "Every entry needs a title before it can be saved."}
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <SubmitButton pendingLabel="Saving…" disabled={!everyRowNamed}>
                Save
              </SubmitButton>
            </div>
          </footer>
        </form>
      </dialog>
    </>
  );
}

/* ---------------------------------------------------------------------------
 * Search
 * ------------------------------------------------------------------------ */

function SearchPanel({
  kind,
  availability,
  searchId,
  statusId,
  searchRef,
  query,
  onQueryChange,
  search,
  rows,
  onAdd,
}: {
  kind: FavoriteKind;
  availability: FavoriteSearchAvailability;
  searchId: string;
  statusId: string;
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (value: string) => void;
  search: SearchView;
  rows: FavoriteDraft[];
  onAdd: (result: FavoriteSearchResult) => void;
}) {
  const heading = favoriteKindLabel(kind);
  const full = rows.length >= MAX_FAVORITE_ROWS;
  const unconfigured = !availability.configured || search.status === "unconfigured";
  const variable = search.message ?? availability.variable;

  if (unconfigured) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="warning" title={FAVORITE_SEARCH_COPY.unconfiguredTitle}>
          <p>
            {FAVORITE_SEARCH_COPY.unconfiguredBody} Add{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-[11px]">{variable}</code> to the
            server environment to turn search on.
          </p>
        </Alert>
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <ShieldQuestion aria-hidden="true" className="size-3.5 shrink-0" />
          No catalogue request was made.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-slate-400"
        />
        <label htmlFor={searchId} className="sr-only">
          {FAVORITE_SEARCH_COPY.label} {heading}
        </label>
        <input
          ref={searchRef}
          id={searchId}
          type="search"
          value={query}
          onChange={(event: ChangeEvent<HTMLInputElement>) => onQueryChange(event.target.value)}
          placeholder={FAVORITE_RULES[kind].searchPrompt}
          aria-describedby={statusId}
          maxLength={FAVORITE_SEARCH.queryMax}
          autoComplete="off"
          className={cn(controlClass, "ps-9")}
        />
      </div>

      <p id={statusId} aria-live="polite" className="min-h-4 text-xs text-slate-500">
        {search.status === "searching"
          ? FAVORITE_SEARCH_COPY.searching
          : search.status === "empty"
            ? (search.message ?? FAVORITE_SEARCH_COPY.noResults)
            : search.status === "error"
              ? FAVORITE_SEARCH_COPY.error
              : search.status === "rate-limited"
                ? (search.message ?? FAVORITE_SEARCH_COPY.rateLimited)
                : search.status === "results"
                  ? `${search.results.length} ${search.results.length === 1 ? "match" : "matches"}`
                  : ""}
      </p>

      {search.status === "results" ? (
        <ul className="flex flex-col divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200">
          {search.results.map((result) => {
            const added = rows.some((row) => draftMatchesSearch(row, result));
            const body = (
              <>
                <FavoriteArtwork
                  kind={result.kind}
                  title={result.title}
                  imageUrl={result.imageUrl}
                  className={kind === "channel" ? "size-11" : "h-14 w-[2.625rem]"}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">
                    {result.title}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {[result.credit, result.year === null ? null : String(result.year)]
                      .filter(Boolean)
                      .join(" · ") || "Catalogue entry"}
                  </span>
                </span>
                {result.externalUrl ? (
                  <ExternalLink aria-hidden="true" className="size-3.5 shrink-0 text-slate-400" />
                ) : null}
              </>
            );
            const bodyClass = "flex min-w-0 flex-1 items-center gap-3 rounded-md p-1";

            return (
              <li key={`${result.provider}-${result.providerId}`} className="flex items-center gap-3 p-2">
                {result.externalUrl ? (
                  <a
                    href={result.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      bodyClass,
                      "outline-offset-2 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-brand-600",
                    )}
                  >
                    {body}
                  </a>
                ) : (
                  <div className={bodyClass}>{body}</div>
                )}

                <Button
                  variant={added ? "ghost" : "outline"}
                  size="sm"
                  onClick={() => onAdd(result)}
                  disabled={added || full}
                  aria-label={added ? `${result.title} is already in the list` : `Add ${result.title}`}
                  className="h-8 shrink-0"
                >
                  {added ? FAVORITE_SEARCH_COPY.added : FAVORITE_SEARCH_COPY.add}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {kind === "movie" || kind === "show" ? (
        <p className="text-[11px] text-slate-400">
          <a
            href={FAVORITE_SEARCH_COPY.attributionHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded underline underline-offset-2 hover:text-slate-600"
          >
            {FAVORITE_SEARCH_COPY.attribution}
          </a>
        </p>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * One selected row
 * ------------------------------------------------------------------------ */

function FavoriteRow({
  kind,
  row,
  index,
  total,
  state,
  onChange,
  onRemove,
  onMove,
}: {
  kind: FavoriteKind;
  row: FavoriteDraft;
  index: number;
  total: number;
  state: ActionState;
  onChange: (index: number, patch: Partial<FavoriteDraft>) => void;
  onRemove: (index: number) => void;
  onMove: (index: number, delta: -1 | 1) => void;
}) {
  const rules = FAVORITE_RULES[kind];
  const baseId = useId();

  return (
    <li className="flex gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
      <FavoriteArtwork
        kind={kind}
        title={row.title || "?"}
        imageUrl={row.imageUrl}
        className={kind === "channel" ? "size-12" : "h-16 w-12"}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${baseId}-title`} className="sr-only">
            Title
          </label>
          <input
            id={`${baseId}-title`}
            value={row.title}
            maxLength={FAVORITE_TITLE_LENGTH.max}
            placeholder={rules.titlePlaceholder}
            onChange={(event) => onChange(index, { title: event.target.value })}
            aria-invalid={rowError(state, index, "title") ? true : undefined}
            className={cn(
              controlClass,
              "h-9 min-h-9 py-1 text-sm font-medium",
              rowError(state, index, "title") && "border-red-400",
            )}
          />
          {rowError(state, index, "title") ? (
            <p className="text-xs font-medium text-red-600">{rowError(state, index, "title")}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {rules.credit ? (
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <label htmlFor={`${baseId}-credit`} className="sr-only">
                {rules.credit.label}
              </label>
              <input
                id={`${baseId}-credit`}
                value={row.credit}
                maxLength={FAVORITE_CREDIT_LENGTH.max}
                placeholder={rules.credit.label}
                onChange={(event) => onChange(index, { credit: event.target.value })}
                aria-invalid={rowError(state, index, "credit") ? true : undefined}
                className={cn(
                  controlClass,
                  "h-8 min-h-8 py-1 text-xs",
                  rowError(state, index, "credit") && "border-red-400",
                )}
              />
              {rowError(state, index, "credit") ? (
                <p className="text-xs font-medium text-red-600">
                  {rowError(state, index, "credit")}
                </p>
              ) : null}
            </div>
          ) : null}

          {rules.years === "none" ? null : (
            <div className="flex flex-col gap-0.5">
              <label htmlFor={`${baseId}-year`} className="sr-only">
                {rules.years === "range" ? "First year" : "Year"}
              </label>
              <input
                id={`${baseId}-year`}
                type="number"
                inputMode="numeric"
                min={FAVORITE_YEAR_RANGE.min}
                max={FAVORITE_YEAR_RANGE.max}
                value={row.year}
                placeholder={rules.years === "range" ? "First year" : "Year"}
                onChange={(event) => onChange(index, { year: event.target.value })}
                aria-invalid={rowError(state, index, "year") ? true : undefined}
                className={cn(
                  controlClass,
                  "h-8 min-h-8 w-24 py-1 text-xs",
                  rowError(state, index, "year") && "border-red-400",
                )}
              />
              {rowError(state, index, "year") ? (
                <p className="text-xs font-medium text-red-600">{rowError(state, index, "year")}</p>
              ) : null}
            </div>
          )}

          {rules.years === "range" ? (
            <div className="flex flex-col gap-0.5">
              <label htmlFor={`${baseId}-end-year`} className="sr-only">
                Last year
              </label>
              <input
                id={`${baseId}-end-year`}
                type="number"
                inputMode="numeric"
                min={FAVORITE_YEAR_RANGE.min}
                max={FAVORITE_YEAR_RANGE.max}
                value={row.endYear}
                placeholder="Last year"
                onChange={(event) => onChange(index, { endYear: event.target.value })}
                aria-invalid={rowError(state, index, "endYear") ? true : undefined}
                className={cn(
                  controlClass,
                  "h-8 min-h-8 w-24 py-1 text-xs",
                  rowError(state, index, "endYear") && "border-red-400",
                )}
              />
              {rowError(state, index, "endYear") ? (
                <p className="text-xs font-medium text-red-600">
                  {rowError(state, index, "endYear")}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-center gap-0.5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMove(index, -1)}
          disabled={index === 0}
          aria-label={`${FAVORITE_SEARCH_COPY.moveUp}: ${row.title || `entry ${index + 1}`}`}
          className="size-7 px-0"
        >
          <ArrowUp aria-hidden="true" className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMove(index, 1)}
          disabled={index === total - 1}
          aria-label={`${FAVORITE_SEARCH_COPY.moveDown}: ${row.title || `entry ${index + 1}`}`}
          className="size-7 px-0"
        >
          <ArrowDown aria-hidden="true" className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onRemove(index)}
          aria-label={`${FAVORITE_SEARCH_COPY.remove}: ${row.title || `entry ${index + 1}`}`}
          className="size-7 px-0 text-slate-500 hover:bg-red-50 hover:text-red-700"
        >
          <Trash2 aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </li>
  );
}

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------ */

/** The rows a dialog opens with: what is saved, or one blank row to type into. */
function openedRows(items: readonly FavoriteItem[]): FavoriteDraft[] {
  return items.length > 0 ? items.map(favoriteDraft) : [emptyFavoriteDraft()];
}

/**
 * The error for one field of one row.
 *
 * The server reports errors against the submitted document (`items.3.year`),
 * and the rows are never reordered by a failed save — so the index in the
 * message is still the index on screen, and the message lands on the field that
 * caused it rather than on the form.
 */
function rowError(state: ActionState, index: number, field: keyof FavoriteDraft) {
  return state.fieldErrors?.[`items.${index}.${field}`];
}
