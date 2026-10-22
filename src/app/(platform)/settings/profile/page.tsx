import { redirect } from "next/navigation";

/**
 * Settings → Profile.
 *
 * The profile is edited in one place — the account editor, which owns every
 * column a member can change about how they appear. This address used to draw a
 * second, narrower form over the same columns, so a member could be looking at
 * two versions of their own bio with different rules behind each. It now sends
 * them to the real editor, and the old link keeps working.
 */
export default function ProfileSettingsPage() {
  redirect("/account/edit");
}
