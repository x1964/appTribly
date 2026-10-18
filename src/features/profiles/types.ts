import type { FollowState, ProfileDetail } from "@/types/domain";

/**
 * Profile view types shared by the server queries and the profile components.
 */

export type ProfileDetailResult =
  | {
      status: "found";
      profile: ProfileDetail;
      /**
       * False on a project that has not had `0005_profile_avatars.sql` applied:
       * `v_profile_detail` has no picture column at all, so there is nothing to
       * load a picture from and nowhere to record one. The editor hides itself
       * rather than offering an upload that cannot land — the same honest
       * degradation the blocked-members list does when 0002 is missing.
       */
      picturesAvailable: boolean;
      /**
       * Null on a project that has not had `0009_follows.sql` applied: the read
       * model has no follow columns, so there is no relationship to describe.
       * Null rather than zeroed counts, because "0 followers" is a claim and an
       * absent migration is not evidence for it.
       */
      followState: FollowState | null;
    }
  | { status: "missing" }
  | { status: "error" };
