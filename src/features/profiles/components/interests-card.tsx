import { Lightbulb } from "lucide-react";
import { ProfileSection } from "@/components/shared/profile-section";
import { Badge } from "@/components/ui/badge";
import { InterestsEditor } from "@/features/profiles/components/interests-editor";
import { LIST_PREVIEW_COUNT } from "@/lib/constants";
import { interestEmoji, interestLabel } from "@/lib/labels";

/**
 * The member's interests, drawn as the first section of the profile card.
 *
 * Read from `profiles.interests`: the catalogue picks made at onboarding and on
 * /settings/profile, which discovery filters by and which the shared-interest
 * counts are built from. There is deliberately no second, free-form interests
 * list beside it — two things called "interests" on one page would be two
 * answers to one question, and a free-text one could not be filtered or matched.
 *
 * The Edit control opens {@link InterestsEditor}, which saves through the same
 * Server Action as `/settings/profile`. The catalogue is the one editor; the
 * profile simply no longer sends the member to another page to use it.
 *
 * Five chips, then a fold holding the rest — the same five the design reference
 * draws, and the same count at which the favourite shelves used to fold.
 */
export function InterestsCard({
  interests,
  isSelf,
}: {
  interests: string[];
  isSelf: boolean;
}) {
  // Like the favourite shelves: nothing at all for a visitor, an invitation for
  // the member who owns the profile.
  if (interests.length === 0 && !isSelf) return null;

  const preview = interests.slice(0, LIST_PREVIEW_COUNT);
  const rest = interests.slice(LIST_PREVIEW_COUNT);

  return (
    <ProfileSection
      title="Interests"
      count={interests.length}
      icon={<Lightbulb />}
      action={
        isSelf && interests.length > 0 ? (
          <InterestsEditor defaultSelected={interests} />
        ) : undefined
      }
      more={
        rest.length > 0
          ? { label: `Show ${rest.length} more`, content: <InterestChips values={rest} /> }
          : undefined
      }
    >
      {preview.length === 0 ? (
        <InterestsEditor defaultSelected={interests} variant="empty" />
      ) : (
        <InterestChips values={preview} />
      )}
    </ProfileSection>
  );
}

function InterestChips({ values }: { values: string[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {values.map((value) => (
        <li key={value}>
          <Badge tone="neutral" className="gap-1 px-2.5 py-1 text-[11px]">
            <span aria-hidden="true">{interestEmoji(value)}</span>
            {interestLabel(value)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
