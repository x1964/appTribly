"use client";

import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import { Plus, Search } from "lucide-react";
import { createCircleAction } from "@/features/circles/actions";
import {
  CIRCLE_MEMBER_LIMIT_LABEL,
  circleFriendSlots,
} from "@/features/circles/rules";
import type { CircleFriendOption } from "@/features/circles/types";
import {
  CIRCLE_COLORS,
  CIRCLE_DESCRIPTION_LENGTH,
  CIRCLE_ICONS,
  CIRCLE_MEMBER_LIMIT,
  CIRCLE_NAME_LENGTH,
} from "@/lib/constants";
import { Avatar } from "@/components/ui/avatar";
import { Alert } from "@/components/ui/alert";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * Create a circle.
 *
 * The colour and the symbol are the member's choice and are stored on the row,
 * so every surface draws the circle they made rather than a house theme. The
 * connection picker is fed by the accepted-connection read, and the database re-checks
 * each pick: a circle can only contain people the member is actually friends
 * with at the moment it is created.
 *
 * The dialog's contents are remounted on each open (`key={session}`), which is
 * what clears a cancelled draft and an old validation message without keeping a
 * second copy of the form's state in the parent.
 */
export function CircleCreateDialog({
  friends,
  triggerLabel = "New Circle",
  triggerVariant = "primary",
  triggerSize = "sm",
  triggerClassName,
}: {
  friends: CircleFriendOption[];
  triggerLabel?: string;
  triggerVariant?: ButtonVariant;
  triggerSize?: ButtonSize;
  triggerClassName?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [session, setSession] = useState(0);
  const titleId = useId();
  const descriptionId = useId();

  /*
   * Open only after the `session` re-render has replaced the form.
   *
   * The form is keyed by `session` so every open starts clean. Calling
   * `showModal()` in the click handler would run *before* React swapped that
   * keyed subtree, and the newly focused close button would be removed from the
   * DOM a moment later — leaving focus on `<body>` and the dialog without a
   * keyboard entry point. Opening in the effect lets the new form commit first,
   * so the browser's native focus step lands inside the dialog.
   */
  useEffect(() => {
    if (session > 0) dialogRef.current?.showModal();
  }, [session]);

  function openDialog() {
    setSession((current) => current + 1);
  }

  return (
    <>
      <Button
        type="button"
        variant={triggerVariant}
        size={triggerSize}
        onClick={openDialog}
        aria-haspopup="dialog"
        className={triggerClassName}
      >
        <Plus aria-hidden="true" className="size-4" />
        {triggerLabel}
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(42rem,calc(100vw-2rem))] max-sm:max-h-[90dvh]",
        )}
      >
        <CreateCircleForm
          key={session}
          friends={friends}
          titleId={titleId}
          descriptionId={descriptionId}
          onCancel={() => dialogRef.current?.close()}
        />
      </dialog>
    </>
  );
}

function CreateCircleForm({
  friends,
  titleId,
  descriptionId,
  onCancel,
}: {
  friends: CircleFriendOption[];
  titleId: string;
  descriptionId: string;
  onCancel: () => void;
}) {
  const [state, formAction, pending] = useActionState(createCircleAction, IDLE_ACTION_STATE);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState<string>(CIRCLE_COLORS[0].value);
  const [icon, setIcon] = useState<string>(CIRCLE_ICONS[0].value);
  const [selectedFriends, setSelectedFriends] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const nameId = useId();
  const lineId = useId();
  const searchId = useId();
  const memberLimit = CIRCLE_MEMBER_LIMIT - 1;

  const filteredFriends = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return friends;
    return friends.filter(
      (friend) =>
        friend.displayName.toLowerCase().includes(term) ||
        friend.username.toLowerCase().includes(term),
    );
  }, [friends, query]);

  function toggleFriend(memberId: string) {
    setSelectedFriends((current) => {
      if (current.includes(memberId)) return current.filter((id) => id !== memberId);
      if (current.length >= memberLimit) return current;
      return [...current, memberId];
    });
  }

  const slots = circleFriendSlots(selectedFriends.length);
  const nameError = state.fieldErrors?.name;
  const memberError = state.fieldErrors?.memberIds;

  return (
    <form action={formAction} className="flex max-h-[85dvh] flex-col max-sm:max-h-[90dvh]">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id={titleId} className="text-base font-semibold text-slate-900">
            New circle
          </h2>
          <p id={descriptionId} className="text-sm text-slate-600">
            A small shared space for connections: a chat, a shared album, and a link anybody can join
            with.
          </p>
        </div>
        <DialogCloseButton
          onClick={onCancel}
          label="Close the new circle dialog"
          disabled={pending}
        />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
        {state.status === "error" && state.message ? (
          <Alert tone="error">{state.message}</Alert>
        ) : null}

        <TextField
          id={nameId}
          name="name"
          label="Circle name"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          placeholder="Coffee with a dee."
          maxLength={CIRCLE_NAME_LENGTH.max}
          required
          error={nameError}
          hint="2–40 characters. Everyone in the circle sees this."
        />

        <TextField
          id={lineId}
          name="description"
          label="One line about it"
          value={description}
          onChange={(event) => setDescription(event.currentTarget.value)}
          placeholder="Coffee, code and the occasional walk."
          maxLength={CIRCLE_DESCRIPTION_LENGTH.max}
          hint={`Optional, up to ${CIRCLE_DESCRIPTION_LENGTH.max} characters. Shown under the circle's name.`}
        />

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">Colour</legend>
          <p className="mt-0.5 text-xs text-slate-500">
            The disc takes this colour everywhere it appears.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CIRCLE_COLORS.map((option) => (
              <label
                key={option.value}
                className="group relative cursor-pointer rounded-full focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-600"
              >
                <input
                  type="radio"
                  name="color"
                  value={option.value}
                  checked={color === option.value}
                  onChange={() => setColor(option.value)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cn(
                    "block size-9 rounded-full ring-2 ring-offset-2 transition-transform group-hover:scale-105",
                    color === option.value
                      ? "ring-slate-900"
                      : "ring-transparent group-hover:ring-slate-300",
                  )}
                  style={{ backgroundColor: option.value }}
                />
                <span className="sr-only">{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">Symbol</legend>
          <p className="mt-0.5 text-xs text-slate-500">A small mark for the middle of the disc.</p>
          <div className="mt-2 grid grid-cols-4 gap-2 sm:grid-cols-6">
            {CIRCLE_ICONS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-2 text-center text-xs transition-colors",
                  icon === option.value
                    ? "border-brand-400 bg-brand-50 text-brand-900"
                    : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50",
                )}
              >
                <input
                  type="radio"
                  name="icon"
                  value={option.value}
                  checked={icon === option.value}
                  onChange={() => setIcon(option.value)}
                  className="sr-only"
                />
                <span aria-hidden="true" className="text-xl leading-none">
                  {option.emoji}
                </span>
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-medium text-slate-800">Connections</legend>
          <p className="mt-0.5 text-xs text-slate-500">
            {CIRCLE_MEMBER_LIMIT_LABEL} {selectedFriends.length} selected
            {slots === 1 ? " · 1 place left" : ` · ${slots} places left`}.
          </p>

          {friends.length === 0 ? (
            <p className="mt-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-slate-600">
              You do not have any accepted connections yet. You can still create a circle; it will
              hold just you until you have connections to add.
            </p>
          ) : (
            <div className="mt-2 flex flex-col gap-2">
              <div className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                />
                <label htmlFor={searchId} className="sr-only">
                  Search your friends
                </label>
                <input
                  id={searchId}
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.currentTarget.value)}
                  placeholder="Search your connections"
                  className="min-h-11 w-full rounded-lg border border-slate-300 bg-white py-2 pe-3 ps-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 sm:text-sm"
                />
              </div>

              <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto overscroll-contain pe-1">
                {filteredFriends.map((friend) => {
                  const checked = selectedFriends.includes(friend.memberId);
                  const atLimit = !checked && selectedFriends.length >= memberLimit;
                  return (
                    <li key={friend.memberId}>
                      <label
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-lg border p-2 transition-colors",
                          checked
                            ? "border-brand-300 bg-brand-50"
                            : "border-slate-200 hover:bg-slate-50",
                          atLimit && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <input
                          type="checkbox"
                          name="memberIds"
                          value={friend.memberId}
                          checked={checked}
                          disabled={atLimit}
                          onChange={() => toggleFriend(friend.memberId)}
                          className="size-4 shrink-0 accent-brand-600"
                        />
                        <Avatar name={friend.displayName} src={friend.avatarUrl} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-slate-900">
                            {friend.displayName}
                          </span>
                          <span className="block truncate text-xs text-slate-500">
                            @{friend.username}
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
                {filteredFriends.length === 0 ? (
                  <li className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                    No connections match “{query.trim()}”.
                  </li>
                ) : null}
              </ul>
            </div>
          )}

          {memberError ? (
            <p className="mt-1.5 text-xs font-medium text-red-600">{memberError}</p>
          ) : null}
        </fieldset>

        <p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-500">
          Everyone you add can see the circle, read and write in its chat and add pictures to its
          album. You can share an invite link with anybody else once the circle exists, and
          deleting the circle never changes a connection.
        </p>
      </div>

      <footer className="flex shrink-0 flex-col gap-3 border-t border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <p className="text-xs text-slate-500">You are always the first member.</p>
        <div className="flex shrink-0 items-center justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          <SubmitButton
            pendingLabel="Creating…"
            disabled={name.trim().length < CIRCLE_NAME_LENGTH.min}
          >
            Create circle
          </SubmitButton>
        </div>
      </footer>
    </form>
  );
}
