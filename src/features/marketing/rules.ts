import { APP_NAME } from "@/lib/constants";

/**
 * The public member count's pure rules.
 *
 * The number itself comes from `platform_member_count()` (0050), which counts
 * profiles whose onboarding is complete. Everything in this file assumes that
 * definition: the sentence it builds says "set up their profile", not
 * "registered accounts", because that is the only claim the database supports.
 */

export type MemberCountRead = {
  /** The real count, or null when no number may be shown. */
  count: number | null;
  /** The read failed. The interface must not turn that into "0". */
  failed: boolean;
  /** The database has no `platform_member_count()` (0050 not applied). */
  unsupported: boolean;
};

export type MemberCountCopy = {
  /** The formatted number, drawn in its own emphasis. */
  number: string;
  /** What the number means, without the number itself. */
  sentence: string;
};

/**
 * `3862` -> `"3,862"`.
 *
 * Fixed to `en-US` rather than the server's locale so the server render and the
 * value in the HTML never disagree. Grouping is presentation only; the number is
 * unchanged.
 */
export function formatMemberCount(count: number): string {
  return new Intl.NumberFormat("en-US").format(count);
}

/**
 * The one sentence the hero may print, split so the number can be emphasised, or
 * null when there is nothing honest to say.
 *
 * A failed read, a missing migration and a genuine zero all produce `null`:
 * there is no social proof to state, and printing "0 people" would be a worse
 * claim than saying nothing. The component renders nothing in that case.
 */
export function memberCountCopy(count: number | null): MemberCountCopy | null {
  if (count === null || !Number.isFinite(count) || count < 1) return null;

  const rounded = Math.floor(count);
  const people = rounded === 1 ? "person" : "people";
  const verb = rounded === 1 ? "has" : "have";
  return {
    number: formatMemberCount(rounded),
    sentence: `${people} ${verb} set up their ${APP_NAME} profile`,
  };
}
