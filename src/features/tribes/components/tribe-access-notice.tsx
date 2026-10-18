import { TribeMembershipButton } from "@/features/tribes/components/tribe-membership-button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/**
 * What a non-member sees where a member sees the workspace.
 *
 * Every workspace page renders this instead of its data when the viewer's
 * membership row is not `active` — so the reason is the same everywhere, and the
 * way in is always one click away. Nothing is read from the database before this
 * decision is made: the page checks access first and returns early.
 */
export function TribeAccessNotice({
  tribeId,
  visibility,
  viewerRole,
  viewerStatus,
  area,
}: {
  tribeId: string;
  visibility: string;
  viewerRole: string | null;
  viewerStatus: string | null;
  /** What the member is missing, e.g. "The chat". Rendered as a sentence. */
  area: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{area} is for members</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-slate-600">
          Join this tribe to open {area.toLowerCase()}. Members-only content stays members-only:
          the database refuses to return it to anybody without an active membership.
        </p>
        <TribeMembershipButton
          tribeId={tribeId}
          visibility={visibility}
          viewerRole={viewerRole}
          viewerStatus={viewerStatus}
        />
      </CardContent>
    </Card>
  );
}
