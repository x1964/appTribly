import { Lightbulb, Pencil } from "lucide-react";
import { ProfileSection } from "@/components/shared/profile-section";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { LIST_PREVIEW_COUNT } from "@/lib/constants";
import { interestLabel } from "@/lib/labels";

/**
 * The member's interests, drawn as the first section of the profile card.
 *
 * Read from `profiles.interests`: the catalogue picks made at onboarding and on
 * /settings/profile, which discovery filters by and which the shared-interest
 * counts are built from. There is deliberately no second, free-form interests
 * list beside it — two things called "interests" on one page would be two
 * answers to one question, and a free-text one could not be filtered or matched.
 *
 * The Edit control is a link to `/settings/profile`, which draws the compact
 * interest editor (the same one the account page has). Interests are saved by
 * their own action rather than by the profile form, so this is a link to a real
 * screen and not a second editor embedded in the profile page.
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
        isSelf ? (
          <ButtonLink
            href="/settings/profile"
            variant="ghost"
            size="sm"
            aria-label="Edit interests"
            className="h-8 w-8 px-0 text-slate-500"
          >
            <Pencil aria-hidden="true" className="size-3.5" />
          </ButtonLink>
        ) : undefined
      }
      more={
        rest.length > 0
          ? { label: `Show ${rest.length} more`, content: <InterestChips values={rest} /> }
          : undefined
      }
    >
      {preview.length === 0 ? (
        <p className="text-sm text-slate-500">Add the things you love to be found for them.</p>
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
          <Badge tone="neutral" className="px-2.5 py-1 text-[11px]">
            {interestLabel(value)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
