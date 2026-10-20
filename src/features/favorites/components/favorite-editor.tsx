"use client";

import { useActionState, useId, useRef, useState, type ChangeEvent } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { saveFavoritesAction } from "@/features/favorites/actions";
import {
  emptyFavoriteDraft,
  FAVORITE_RULES,
  favoriteDraft,
  favoriteItemsFromDrafts,
  MAX_FAVORITE_ROWS,
  type FavoriteDraft,
} from "@/features/favorites/rules";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DIALOG_PANEL, DIALOG_SHEET } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { favoriteKindLabel } from "@/lib/labels";
import {
  FAVORITE_CREDIT_LENGTH,
  FAVORITE_TITLE_LENGTH,
  FAVORITE_YEAR_RANGE,
  type FavoriteKind,
} from "@/lib/constants";
import { IDLE_ACTION_STATE, type ActionState } from "@/types/domain";
import { cn } from "@/lib/utils";
import type { FavoriteItem } from "@/features/favorites/types";

/**
 * The dialog that edits one favourite list.
 *
 * A native `<dialog>`, like every other modal in the product, so focus trapping,
 * Escape and the backdrop are the platform's rather than ours. It needs
 * JavaScript to open at all; without it the card is a read of what the member
 * already saved, which is the same trade `ConfirmDialog` makes.
 *
 * The rows are one piece of client state, submitted as a single hidden JSON
 * document. That is deliberate: an entry is a group of values, so `title[]` /
 * `year[]` arrays would lose which value belonged to which entry the moment a
 * row was removed — and removing a row is a click, not an edge case.
 *
 * Opening always rebuilds the rows from what the server last said, so an
 * abandoned edit is discarded, a list changed in another tab is not written
 * over, and the dialog never reopens on a stale draft.
 */
export function FavoriteEditor({ kind, items }: { kind: FavoriteKind; items: FavoriteItem[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const baseId = useId();
  const rules = FAVORITE_RULES[kind];

  const [rows, setRows] = useState<FavoriteDraft[]>(() => openedRows(items));
  const [confirmation, setConfirmation] = useState<string | null>(null);

  // The dialog closes only after the write really landed, so a refused entry
  // stays on screen with its message instead of disappearing with the dialog.
  // The state change lives in the action wrapper rather than in an effect, the
  // same way the feed's composer clears itself.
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

  function open() {
    setRows(openedRows(items));
    setConfirmation(null);
    dialogRef.current?.showModal();
  }

  function close() {
    dialogRef.current?.close();
  }

  function update(index: number, patch: Partial<FavoriteDraft>) {
    setRows((current) =>
      current.map((row, position) => (position === index ? { ...row, ...patch } : row)),
    );
  }

  function addRow() {
    setRows((current) => (current.length >= MAX_FAVORITE_ROWS ? current : [...current, emptyFavoriteDraft()]));
  }

  function removeRow(index: number) {
    setRows((current) => current.filter((_, position) => position !== index));
  }

  const payload = JSON.stringify(favoriteItemsFromDrafts(kind, rows));
  const formError = state.fieldErrors?.items ?? state.fieldErrors?.kind;
  const heading = favoriteKindLabel(kind);
  const titleId = `${baseId}-title`;

  return (
    <>
      <div className="flex items-center gap-1">
        {/* Always present, so the confirmation is announced when it arrives: a
            live region that mounts with its text is missed by some readers. The
            sentence itself is the only thing that changes. */}
        <span role="status" className="sr-only">
          {confirmation ?? ""}
        </span>
        <Button
          variant="ghost"
          size="sm"
          onClick={open}
          aria-haspopup="dialog"
          aria-label={`Edit ${heading.toLowerCase()}`}
          className="h-8 w-8 px-0 text-slate-500"
        >
          <Pencil aria-hidden="true" className="size-3.5" />
        </Button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(40rem,calc(100vw-2rem))] max-sm:max-h-[90dvh]",
        )}
      >
        <form action={formAction} className="flex max-h-[85dvh] flex-col">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="items" value={payload} />

          <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
            <h2 id={titleId} className="text-base font-semibold text-slate-900">
              {heading}
            </h2>
            <Button variant="ghost" size="sm" onClick={close} aria-label="Close without saving">
              <X aria-hidden="true" className="size-4" />
            </Button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4 sm:p-5">
            {state.status === "error" && state.message ? (
              <Alert tone="error">{formError ?? state.message}</Alert>
            ) : null}

            {rows.length === 0 ? (
              <p className="text-sm text-slate-600">
                This list has no entries left. Saving now removes all of them.
              </p>
            ) : null}

            {rows.map((row, index) => (
              <fieldset
                key={index}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-3"
              >
                <legend className="px-1 text-xs font-semibold text-slate-500">
                  Entry {index + 1}
                </legend>

                <TextField
                  id={`${baseId}-title-${index}`}
                  label="Title"
                  value={row.title}
                  maxLength={FAVORITE_TITLE_LENGTH.max}
                  placeholder={rules.titlePlaceholder}
                  onChange={fieldChange(update, index, "title")}
                  error={rowError(state, index, "title")}
                />

                {rules.credit ? (
                  <TextField
                    id={`${baseId}-credit-${index}`}
                    label={rules.credit.label}
                    hint={rules.credit.hint}
                    value={row.credit}
                    maxLength={FAVORITE_CREDIT_LENGTH.max}
                    placeholder={rules.credit.placeholder}
                    onChange={fieldChange(update, index, "credit")}
                    error={rowError(state, index, "credit")}
                  />
                ) : null}

                {rules.years === "none" ? null : (
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <TextField
                      id={`${baseId}-year-${index}`}
                      label={rules.years === "range" ? "First year" : "Year"}
                      type="number"
                      inputMode="numeric"
                      min={FAVORITE_YEAR_RANGE.min}
                      max={FAVORITE_YEAR_RANGE.max}
                      className="sm:w-32"
                      placeholder={rules.years === "range" ? "2015" : "2010"}
                      value={row.year}
                      onChange={fieldChange(update, index, "year")}
                      error={rowError(state, index, "year")}
                    />

                    {rules.years === "range" ? (
                      <TextField
                        id={`${baseId}-end-year-${index}`}
                        label="Last year"
                        hint="Leave it empty while the show is still running."
                        type="number"
                        inputMode="numeric"
                        min={FAVORITE_YEAR_RANGE.min}
                        max={FAVORITE_YEAR_RANGE.max}
                        className="sm:w-32"
                        placeholder="2019"
                        value={row.endYear}
                        onChange={fieldChange(update, index, "endYear")}
                        error={rowError(state, index, "endYear")}
                      />
                    ) : null}
                  </div>
                )}

                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => removeRow(index)}>
                    <Trash2 aria-hidden="true" className="size-4" />
                    Remove
                  </Button>
                </div>
              </fieldset>
            ))}

            <Button
              variant="outline"
              size="sm"
              onClick={addRow}
              disabled={rows.length >= MAX_FAVORITE_ROWS}
              className="self-start"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add another
            </Button>

            {rows.length >= MAX_FAVORITE_ROWS ? (
              <p className="text-xs text-slate-500">
                A list holds up to {MAX_FAVORITE_ROWS} entries.
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 p-4 sm:p-5">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
          </div>
        </form>
      </dialog>
    </>
  );
}

/** The rows a dialog opens with: what is saved, or one blank row to type into. */
function openedRows(items: readonly FavoriteItem[]): FavoriteDraft[] {
  return items.length > 0 ? items.map(favoriteDraft) : [emptyFavoriteDraft()];
}

function fieldChange(
  update: (index: number, patch: Partial<FavoriteDraft>) => void,
  index: number,
  field: keyof FavoriteDraft,
) {
  return (event: ChangeEvent<HTMLInputElement>) => update(index, { [field]: event.target.value });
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
