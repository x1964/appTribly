"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Eye } from "lucide-react";
import { saveAccountProfileAction } from "@/features/profiles/actions";
import {
  ACCOUNT_BIO_MAX,
  ACCOUNT_OCCUPATION_MAX,
  zodiacFor,
  type AccountProfileDefaults,
} from "@/features/profiles/rules";
import { AccountAvatarCard } from "@/features/profiles/components/account-avatar-card";
import { InterestPickerDialog } from "@/features/profiles/components/interest-picker-dialog";
import {
  ACCOUNT_GENDERS,
  COLLABORATION_GOALS,
  PROFILE_VISIBILITY_OPTIONS,
} from "@/lib/constants";
import { COUNTRIES } from "@/lib/countries";
import { cn } from "@/lib/utils";
import { USERNAME_MAX_LENGTH, USERNAME_MESSAGES } from "@/lib/username";
import { Alert } from "@/components/ui/alert";
import {
  CheckboxGroup,
  Field,
  SelectField,
  TextField,
  controlClass,
  fieldAria,
} from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { TriblySpinner } from "@/components/ui/tribly-loader";
import { IDLE_ACTION_STATE } from "@/types/domain";

const FORM_ID = "account-profile-form";

const COUNTRY_OPTIONS = COUNTRIES.map((country) => ({
  value: country.code,
  label: country.name,
}));

const BIO_HINT = "A line or two about yourself and what you would love to find here.";
const BIRTH_DATE_HINT = "Used to show your zodiac sign. Your date of birth is never shown.";
const OCCUPATION_HINT = "What you do, shown beside your name on your profile.";
const CITY_HINT = "A city or general area only — never a full private address.";

/**
 * The account editor at /account/edit.
 *
 * It owns the white page header (back, title, Save), the picture card and the
 * profile form, because the header's Save button submits *this* form and the two
 * therefore have to share one `useActionState`. The picture is a separate form
 * inside the same island — a form cannot contain another — which is why picking a
 * photo saves on its own while the rest of the page waits for Save.
 *
 * The fields here are the ones this screen shows and no others. Save goes through
 * `saveAccountProfileAction`, which writes exactly these columns — the editor is
 * the product's one profile screen, so nothing about the profile is edited in a
 * second place that could disagree with this one.
 */
export function AccountEditForm({
  defaults,
  today,
  avatarUrl,
  picturesAvailable,
  backHref,
}: {
  defaults: AccountProfileDefaults;
  /** The server's date, `YYYY-MM-DD`, used as the date field's ceiling. */
  today: string;
  avatarUrl: string | null;
  picturesAvailable: boolean;
  /** Where the back arrow goes — the member's own profile. */
  backHref: string;
}) {
  const [state, formAction, isPending] = useActionState(saveAccountProfileAction, IDLE_ACTION_STATE);

  // The two fields with live output of their own: the bio counter and the zodiac
  // preview. Everything else is uncontrolled, so a failed save keeps what was
  // typed without this component holding it.
  const [bio, setBio] = useState(defaults.bio);
  const [birthDate, setBirthDate] = useState(defaults.birthDate);
  const zodiac = zodiacFor(birthDate);

  return (
    <div className="min-h-full bg-brand-50">
      <PageHeader backHref={backHref} pending={isPending} />

      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-5 sm:gap-5 sm:px-6 sm:py-6">
        <AccountAvatarCard
          displayName={defaults.displayName || "Your profile"}
          avatarUrl={avatarUrl}
          picturesAvailable={picturesAvailable}
        />

        {/*
          Interests sit above the details form and outside it: the card saves
          through its own action, so this form neither shows nor writes
          `profiles.interests` and saving a name can never blank the picks.
        */}
        <InterestPickerDialog defaultSelected={defaults.interests} />

        <form id={FORM_ID} action={formAction} className="flex flex-col gap-4 sm:gap-5">
          {state.status === "error" && state.message ? (
            <Alert tone="error">{state.message}</Alert>
          ) : null}
          {state.status === "success" && state.message ? (
            <Alert tone="success">{state.message}</Alert>
          ) : null}

          <Card title="Basic Information">
            <TextField
              id="displayName"
              name="displayName"
              label="Full Name"
              defaultValue={defaults.displayName}
              required
              maxLength={60}
              autoComplete="name"
              error={state.fieldErrors?.displayName}
            />

            <TextField
              id="username"
              name="username"
              label="Username"
              defaultValue={defaults.username}
              required
              maxLength={USERNAME_MAX_LENGTH}
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              error={state.fieldErrors?.username}
              hint={USERNAME_MESSAGES.fieldHint}
            />

            <Field
              htmlFor="bio"
              label="Bio"
              error={state.fieldErrors?.bio}
              hint={BIO_HINT}
            >
              <textarea
                id="bio"
                name="bio"
                value={bio}
                onChange={(event) => setBio(event.currentTarget.value)}
                maxLength={ACCOUNT_BIO_MAX}
                rows={3}
                className={cn(controlClass, "min-h-24 resize-y")}
                {...fieldAria("bio", { hint: BIO_HINT, error: state.fieldErrors?.bio })}
              />
              <p className="text-xs text-slate-500 tabular-nums">
                {bio.length}/{ACCOUNT_BIO_MAX} characters
              </p>
            </Field>

            <TextField
              id="occupation"
              name="occupation"
              label="Occupation"
              defaultValue={defaults.occupation}
              maxLength={ACCOUNT_OCCUPATION_MAX}
              placeholder="What you do"
              error={state.fieldErrors?.occupation}
              hint={OCCUPATION_HINT}
            />
          </Card>

          <Card title="Personal Details">
            <Field
              htmlFor="birthDate"
              label="Birth Date"
              required
              error={state.fieldErrors?.birthDate}
              hint={BIRTH_DATE_HINT}
            >
              <input
                id="birthDate"
                name="birthDate"
                type="date"
                value={birthDate}
                onChange={(event) => setBirthDate(event.currentTarget.value)}
                max={today}
                required
                className={controlClass}
                {...fieldAria("birthDate", {
                  hint: BIRTH_DATE_HINT,
                  error: state.fieldErrors?.birthDate,
                })}
              />
            </Field>

            <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <span
                aria-hidden="true"
                className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-white text-xl text-slate-700 shadow-xs"
              >
                {zodiac ? zodiac.glyph : "?"}
              </span>

              <div className="min-w-0 flex-1">
                {zodiac ? (
                  <p className="text-sm font-medium text-slate-900">
                    {zodiac.sign}{" "}
                    <span className="font-normal text-slate-500">{zodiac.range}</span>
                  </p>
                ) : (
                  <p className="text-sm font-medium text-slate-600">
                    Enter your birth date to see your zodiac sign
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  {zodiac
                    ? "Your zodiac sign is visible on your profile."
                    : "Nothing is added to your profile until a date is entered."}
                </p>
              </div>

              {zodiac ? (
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand-100 px-2.5 py-1 text-xs font-medium text-brand-800">
                  <Eye aria-hidden="true" className="size-3" />
                  Visible
                </span>
              ) : null}
            </div>

            <fieldset className="flex flex-col gap-1.5">
              <legend className="text-sm font-medium text-slate-800">
                Gender
                <span className="ml-1 text-brand-700" aria-hidden="true">
                  *
                </span>
                <span className="sr-only"> (required)</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {ACCOUNT_GENDERS.map((option) => (
                  <label
                    key={option.value}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition-colors",
                      "border-slate-300 bg-white text-slate-700 hover:border-slate-400",
                      "has-[:checked]:border-brand-700 has-[:checked]:bg-brand-500 has-[:checked]:text-brand-950",
                      option.value === "prefer_not_to_say" && "col-span-2",
                    )}
                  >
                    <input
                      type="radio"
                      name="gender"
                      value={option.value}
                      defaultChecked={defaults.gender === option.value}
                      required
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
              {state.fieldErrors?.gender ? (
                <p className="text-xs font-medium text-red-600">{state.fieldErrors.gender}</p>
              ) : null}
            </fieldset>
          </Card>

          <Card title="Location">
            <SelectField
              id="country"
              name="country"
              label="Country"
              options={COUNTRY_OPTIONS}
              placeholder="Select your country"
              defaultValue={defaults.country}
              required
              error={state.fieldErrors?.country}
            />

            <TextField
              id="city"
              name="city"
              label="City"
              defaultValue={defaults.city}
              required
              maxLength={80}
              error={state.fieldErrors?.city}
              hint={CITY_HINT}
            />
          </Card>

          <Card title="On your profile">
            <CheckboxGroup
              name="collaborationGoals"
              legend="Open to"
              hint="Optional. Shown beside your name so members know what to reach out about."
              options={COLLABORATION_GOALS}
              selected={defaults.collaborationGoals}
              columns={2}
            />
            {state.fieldErrors?.collaborationGoals ? (
              <p className="text-xs font-medium text-red-600">
                {state.fieldErrors.collaborationGoals}
              </p>
            ) : null}

            <fieldset className="flex flex-col gap-2 border-t border-slate-100 pt-4">
              <legend className="text-sm font-medium text-slate-800">Visibility</legend>
              <p className="text-xs leading-relaxed text-slate-500">
                Who can open this profile, and whether it appears in discovery.
              </p>
              <div className="mt-1 grid gap-2">
                {PROFILE_VISIBILITY_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                      "border-slate-300 bg-white hover:border-slate-400",
                      "has-[:checked]:border-brand-400 has-[:checked]:bg-brand-50/70",
                    )}
                  >
                    <input
                      type="radio"
                      name="profileVisibility"
                      value={option.value}
                      defaultChecked={defaults.profileVisibility === option.value}
                      className="mt-0.5 size-5 shrink-0 border-slate-300 text-brand-600 focus:ring-brand-500/40"
                    />
                    <span className="leading-snug">
                      <span className="block text-sm font-medium text-slate-800">
                        {option.label}
                      </span>
                      <span className="block text-xs text-slate-500">{option.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {state.fieldErrors?.profileVisibility ? (
                <p className="text-xs font-medium text-red-600">
                  {state.fieldErrors.profileVisibility}
                </p>
              ) : null}
            </fieldset>
          </Card>

          <SubmitButton pendingLabel="Saving…" size="lg" className="w-full">
            <Check aria-hidden="true" className="size-5" />
            Save Changes
          </SubmitButton>
        </form>
      </div>
    </div>
  );
}

/**
 * The page-local white bar: back, a centred title and Save.
 *
 * Save sits outside the form in the markup (it is in the header, the fields are
 * below), so it reaches that form through the `form` attribute rather than
 * through nesting — the same native mechanism a plain HTML page would use, and
 * the reason both this button and the one under the fields submit one request.
 */
function PageHeader({ backHref, pending }: { backHref: string; pending: boolean }) {
  return (
    <header className="sticky top-[var(--shell-topbar-height)] z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto grid h-14 w-full max-w-2xl grid-cols-[2.5rem_1fr_auto] items-center gap-2 px-4 sm:px-6">
        <Link
          href={backHref}
          aria-label="Back"
          className="inline-flex size-10 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>

        <h1 className="truncate text-center text-base font-semibold text-slate-900">
          Edit Profile
        </h1>

        <button
          type="submit"
          form={FORM_ID}
          disabled={pending}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-brand-500 px-4 text-sm font-medium text-brand-950 transition-colors hover:bg-brand-600 active:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? (
            <TriblySpinner size="sm" />
          ) : (
            <Check aria-hidden="true" className="size-4" />
          )}
          Save
        </button>
      </div>
    </header>
  );
}

/** One white card of the editor: a small heading and the fields under it. */
function Card({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {children}
    </section>
  );
}
