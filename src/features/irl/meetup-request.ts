/**
 * The result shape of `requestMeetupAction`, kept out of `actions.ts` because a
 * "use server" module may only export async functions.
 */
export type MeetupRequestResult =
  | { status: "idle" }
  | { status: "success"; interestedCount: number; thresholdReached: boolean }
  | { status: "error"; message: string };

export const IDLE_MEETUP_REQUEST: MeetupRequestResult = { status: "idle" };
