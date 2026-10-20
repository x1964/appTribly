"use client";

import { useActionState, useId, useRef, useState } from "react";
import { LogOut, Settings, Trash2 } from "lucide-react";
import {
  deleteCircleAction,
  leaveCircleAction,
  rotateCircleShareLinkAction,
  updateCircleAction,
  type CircleInviteActionState,
} from "@/features/circles/actions";
import { CircleInviteLink } from "@/features/circles/components/circle-invite-link";
import {
  CIRCLE_COLORS,
  CIRCLE_DESCRIPTION_LENGTH,
  CIRCLE_ICONS,
  CIRCLE_NAME_LENGTH,
} from "@/lib/constants";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DIALOG_PANEL, DIALOG_SHEET, DialogCloseButton } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { cn } from "@/lib/utils";
import { IDLE_ACTION_STATE } from "@/types/domain";

/**
 * The gear: what the owner can change, and how a member leaves.
 *
 * Two different audiences share one dialog because they share one entry point.
 * The owner gets the identity form (name, line, colour, symbol), the invitation
 * link and the delete action; a member gets the honest explanation that the owner
 * decides those things, plus "Leave circle". Everything here is re-checked by
 * `update_circle`, `rotate_circle_share_token`, `leave_circle` and
 * `delete_circle`, so a member who crafts the owner's form still cannot use it.
 */
export function CircleSettingsDialog({
  circleId,
  circleName,
  description,
  color: initialColor,
  icon: initialIcon,
  isOwner,
}: {
  circleId: string;
  circleName: string;
  description: string | null;
  color: string;
  icon: string;
  isOwner: boolean;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => dialogRef.current?.showModal()}
        aria-haspopup="dialog"
        aria-label="Circle settings"
        title="Circle settings"
        className="size-9 rounded-lg p-0"
      >
        <Settings aria-hidden="true" className="size-4" />
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          DIALOG_PANEL,
          DIALOG_SHEET,
          "w-[min(34rem,calc(100vw-2rem))] max-sm:max-h-[90dvh]",
        )}
      >
        <div className="flex max-h-[85dvh] flex-col max-sm:max-h-[90dvh]">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-4 sm:p-5">
            <div className="flex min-w-0 flex-col gap-1">
              <h2 id={titleId} className="text-base font-semibold text-slate-900">
                {circleName} settings
              </h2>
              <p id={descriptionId} className="text-sm text-slate-600">
                {isOwner
                  ? "Change how the circle looks, replace its invite link, or delete it."
                  : "Only the circle's owner can change its details or its invite link."}
              </p>
            </div>
            <DialogCloseButton
              onClick={() => dialogRef.current?.close()}
              label="Close circle settings"
            />
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overscroll-contain p-4 sm:p-5">
            {isOwner ? (
              <OwnerDetailsForm
                circleId={circleId}
                initialName={circleName}
                initialDescription={description}
                initialColor={initialColor}
                initialIcon={initialIcon}
              />
            ) : null}

            {isOwner ? <OwnerInviteLink circleId={circleId} /> : null}

            <section className="flex flex-col gap-2 border-t border-slate-200 pt-5">
              <h3 className="text-sm font-semibold text-slate-900">
                {isOwner ? "Delete this circle" : "Leave this circle"}
              </h3>
              {isOwner ? (
                <>
                  <p className="text-sm text-slate-600">
                    The chat, the album and the invite link are deleted for everybody. Your
                    friendships are not changed.
                  </p>
                  <ConfirmDialog
                    trigger="Delete circle"
                    title="Delete this circle?"
                    description="This cannot be undone. Every member loses the chat and the album, and the invite link stops working."
                    confirmLabel="Delete circle"
                    pendingLabel="Deleting…"
                    action={deleteCircleAction}
                    hiddenFields={{ circleId }}
                    icon={<Trash2 aria-hidden="true" className="size-4" />}
                    triggerClassName="w-fit"
                  />
                </>
              ) : (
                <>
                  <p className="text-sm text-slate-600">
                    You will lose access to the chat and the album. You can join again if somebody
                    sends you a fresh invite link.
                  </p>
                  <ConfirmDialog
                    trigger="Leave circle"
                    title="Leave this circle?"
                    description="Your messages stay in the circle's chat; you will no longer be able to read or write there."
                    confirmLabel="Leave circle"
                    pendingLabel="Leaving…"
                    action={leaveCircleAction}
                    hiddenFields={{ circleId }}
                    icon={<LogOut aria-hidden="true" className="size-4" />}
                    triggerClassName="w-fit"
                  />
                </>
              )}
            </section>
          </div>
        </div>
      </dialog>
    </>
  );
}

function OwnerDetailsForm({
  circleId,
  initialName,
  initialDescription,
  initialColor,
  initialIcon,
}: {
  circleId: string;
  initialName: string;
  initialDescription: string | null;
  initialColor: string;
  initialIcon: string;
}) {
  const [state, formAction] = useActionState(updateCircleAction, IDLE_ACTION_STATE);
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription ?? "");
  const [color, setColor] = useState(initialColor);
  const [icon, setIcon] = useState(initialIcon);
  const nameId = useId();
  const lineId = useId();

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="circleId" value={circleId} />

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}

      <TextField
        id={nameId}
        name="name"
        label="Circle name"
        value={name}
        onChange={(event) => setName(event.currentTarget.value)}
        maxLength={CIRCLE_NAME_LENGTH.max}
        required
        error={state.fieldErrors?.name}
      />

      <TextField
        id={lineId}
        name="description"
        label="One line about it"
        value={description}
        onChange={(event) => setDescription(event.currentTarget.value)}
        maxLength={CIRCLE_DESCRIPTION_LENGTH.max}
        placeholder="Coffee, code and the occasional walk."
        error={state.fieldErrors?.description}
        hint={`Optional, up to ${CIRCLE_DESCRIPTION_LENGTH.max} characters.`}
      />

      <fieldset>
        <legend className="text-sm font-medium text-slate-800">Colour</legend>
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

      <div className="flex justify-end">
        <SubmitButton pendingLabel="Saving…" disabled={name.trim().length < CIRCLE_NAME_LENGTH.min}>
          Save changes
        </SubmitButton>
      </div>
    </form>
  );
}

function OwnerInviteLink({ circleId }: { circleId: string }) {
  const [state, formAction] = useActionState<CircleInviteActionState, FormData>(
    rotateCircleShareLinkAction,
    IDLE_ACTION_STATE,
  );

  return (
    <section className="flex flex-col gap-2 border-t border-slate-200 pt-5">
      <h3 className="text-sm font-semibold text-slate-900">Invite link</h3>
      <p className="text-sm text-slate-600">
        Replace the link if it reached somebody it should not have. The old link stops working
        immediately.
      </p>

      {state.status === "error" && state.message ? (
        <Alert tone="error">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.message ? (
        <Alert tone="success">{state.message}</Alert>
      ) : null}
      {state.status === "success" && state.inviteUrl ? (
        <CircleInviteLink url={state.inviteUrl} />
      ) : null}

      <form action={formAction} className="flex justify-start">
        <input type="hidden" name="circleId" value={circleId} />
        <SubmitButton variant="outline" size="sm" pendingLabel="Replacing…">
          Replace invite link
        </SubmitButton>
      </form>
    </section>
  );
}
