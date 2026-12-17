import { matchNamedError } from "@/lib/errors";

/**
 * Product feedback delivered through the query string.
 *
 * Server Actions that finish with a redirect cannot return a result object, so
 * they pass a short machine code in the URL instead and the destination page
 * renders the wording from here. Error codes are either product codes
 * (`TRIBE_NOT_FOUND`) or the machine names the database raises (`NOT_AUTHORIZED`),
 * which `matchNamedError` already knows how to phrase — so the same failure reads
 * the same way whether it came from an action result or a redirect.
 */

export type NoticeTone = "info" | "success" | "warning" | "error";
export type Notice = { tone: NoticeTone; message: string };

export const PRODUCT_NOTICES: Record<string, Notice> = {
  "password-updated": { tone: "success", message: "Your password has been updated." },
  "onboarding-complete": {
    tone: "success",
    message:
      "Your profile is ready. Discover people who share your interests and the communities built around them.",
  },
  "profile-saved": { tone: "success", message: "Your profile is saved." },
  "tribe-created": {
    tone: "success",
    message: "Community created. You are its owner — invite the right people.",
  },
  "tribe-updated": { tone: "success", message: "Community details updated." },
  "community-privacy-updated": {
    tone: "success",
    message: "Privacy updated. Members keep their access.",
  },
  "community-asset-updated": { tone: "success", message: "Community picture updated." },
  "community-gallery-added": { tone: "success", message: "Picture added to the gallery." },
  "community-gallery-removed": { tone: "info", message: "Picture removed from the gallery." },
  "community-affiliation-added": { tone: "success", message: "Community linked." },
  "community-affiliation-removed": { tone: "info", message: "Community unlinked." },
  "community-deleted": {
    tone: "info",
    message:
      "Community deleted, together with its posts, memberships, chat, gallery and links. Its events were not deleted.",
  },
  "community-event-created": { tone: "success", message: "Event added to the community." },
  "tribe-joined": { tone: "success", message: "You joined the community." },
  "tribe-request-sent": {
    tone: "info",
    message: "Request sent. The community's moderators decide who gets in.",
  },
  "tribe-left": { tone: "info", message: "You left the community." },
  "tribe-request-withdrawn": { tone: "info", message: "Your join request was withdrawn." },
  "tribe-invited": {
    tone: "success",
    message: "Invitation sent.",
  },
  "tribe-invitation-accepted": {
    tone: "success",
    message: "You joined the community. Say hello in the chat.",
  },
  "tribe-invitation-declined": { tone: "info", message: "Invitation declined." },
  "tribe-invitation-withdrawn": { tone: "info", message: "Invitation withdrawn." },
  "project-created": { tone: "success", message: "Project added to the community." },
  "project-updated": { tone: "success", message: "Project updated." },
  "project-deleted": { tone: "info", message: "Project removed." },
  "task-created": { tone: "success", message: "Task added." },
  "task-updated": { tone: "success", message: "Task updated." },
  "task-deleted": { tone: "info", message: "Task removed." },
  "member-approved": { tone: "success", message: "Member approved." },
  "member-declined": { tone: "info", message: "Request declined." },
  "member-removed": { tone: "info", message: "Member removed from the community." },
  "member-role-updated": { tone: "success", message: "Member role updated." },
  "ownership-transferred": {
    tone: "success",
    message: "Ownership transferred. You are now a moderator of this community.",
  },
  "session-created": {
    tone: "success",
    message: "Event submitted — the team reviews it before it goes live.",
  },
  "session-updated": { tone: "success", message: "Event updated." },
  "session-cancelled": { tone: "info", message: "Event cancelled." },
  "session-joined": { tone: "success", message: "You are in. The host can see you joined." },
  "session-left": { tone: "info", message: "You left the event." },
  "report-submitted": {
    tone: "success",
    message: "Report received. A human reviews every report.",
  },
  "post-deleted": {
    tone: "info",
    message: "Your post is gone, together with its comments and likes.",
  },
  "post-published-to-global": {
    tone: "success",
    message: "Published to the global feed. Everyone in Tribly can now see this post.",
  },
  "post-removed-from-global": {
    tone: "info",
    message: "Removed from the global feed. The post is still in its community.",
  },
  "member-blocked": { tone: "info", message: "Member blocked. You will not see each other." },
  "member-unblocked": { tone: "info", message: "Member unblocked." },
  "circle-created": {
    tone: "success",
    message:
      "Circle created. Add the people you want, then share its link with anybody who should be in it.",
  },
  "circle-updated": { tone: "success", message: "Circle updated." },
  "circle-deleted": {
    tone: "info",
    message: "Circle deleted, together with its chat and album. Connections were not changed.",
  },
  "circle-joined": {
    tone: "success",
    message: "You joined the circle. Say hello in the chat or add a picture to the album.",
  },
  "circle-left": { tone: "info", message: "You left the circle." },
  "circle-member-removed": { tone: "info", message: "Member removed from the circle." },
  "circle-link-rotated": {
    tone: "success",
    message: "A new invite link was created. The previous link no longer works.",
  },
  "circle-album-deleted": { tone: "info", message: "Picture removed from the album." },
  "irl-left": { tone: "info", message: "You left the line. Your plan was not shared with anyone." },
  "meetup-request-withdrawn": {
    tone: "info",
    message: "Your meetup request was withdrawn.",
  },
  "irl-joined": {
    tone: "success",
    message:
      "You're in line. Tribly will match you with people who are free at the same time in your city.",
  },
  "game-invited": {
    tone: "success",
    message: "Invitation sent. They will see it when they open the Connection Game.",
  },
  "game-invitation-declined": { tone: "info", message: "Invitation declined." },
  "game-joined": {
    tone: "success",
    message: "You are in the room. The host can see you joined.",
  },
  "game-left": { tone: "info", message: "You left the game room." },
  "game-cancelled": { tone: "info", message: "The game room was cancelled." },
  "game-member-removed": { tone: "info", message: "Player removed from the room." },
  "game-restarted": {
    tone: "success",
    message: "A fresh deck is ready. Invite the room and start again.",
  },
  "assessment-progress-saved": {
    tone: "success",
    message: "Progress saved. You can pick this up again whenever you like.",
  },
};

/** Product-specific error codes (database errors are handled by name). */
export const PRODUCT_ERRORS: Record<string, Notice> = {
  "tribe-not-found": { tone: "error", message: "That community is no longer available." },
  "community-gallery-failed": {
    tone: "error",
    message: "We could not load this gallery. Refresh the page to try again.",
  },
  "community-gallery-upload-failed": {
    tone: "error",
    message: "We could not add that picture. Please try again.",
  },
  "community-affiliation-failed": {
    tone: "error",
    message: "We could not link that community. Check the address and try again.",
  },
  "community-delete-failed": {
    tone: "error",
    message: "We could not delete that community. Please try again.",
  },
  "community-event-failed": {
    tone: "error",
    message: "We could not add that event. Please try again.",
  },
  "session-not-found": { tone: "error", message: "That event is no longer available." },
  "profile-not-found": { tone: "error", message: "That member is no longer available." },
  "assessment-profile-required": {
    tone: "error",
    message: "Finish setting up your profile before starting the assessment.",
  },
  "assessment-action-failed": {
    tone: "error",
    message: "We could not open the assessment just now. Refresh and try again.",
  },
  "post-not-found": {
    tone: "error",
    message: "That post is no longer available. It may have been deleted.",
  },
  "feed-load-more": {
    tone: "error",
    message: "We could not load more posts. Check your connection and try again.",
  },
  "project-not-found": {
    tone: "error",
    message: "That project is no longer available. It may have been deleted.",
  },
  "task-not-found": {
    tone: "error",
    message: "That task is no longer available. It may have been deleted.",
  },
  "circle-not-found": {
    tone: "error",
    message: "That circle is no longer available. It may have been deleted.",
  },
  "circle-delete-failed": {
    tone: "error",
    message: "We could not delete that circle. Please try again.",
  },
  "circle-invite-failed": {
    tone: "error",
    message: "We could not create that invite link. Please try again.",
  },
  "circle-album-failed": {
    tone: "error",
    message: "We could not load this album. Refresh the page to try again.",
  },
  "circle-album-upload-failed": {
    tone: "error",
    message: "We could not add that picture. Please try again.",
  },
  "messages-load-failed": {
    tone: "error",
    message: "We could not load your messages. Refresh the page to try again.",
  },
  "conversation-load-failed": {
    tone: "error",
    message: "We could not load this conversation. Refresh the page to try again.",
  },
  "message-send-failed": {
    tone: "error",
    message: "We could not reach Tribly. Check your connection and try again.",
  },
  "message-delete-failed": {
    tone: "error",
    message: "We could not delete that message. Check your connection and try again.",
  },
  "not-configured": {
    tone: "warning",
    message:
      "Tribly is not connected to Supabase yet. Add your credentials to .env.local (see docs/SETUP.md).",
  },
  "game-unavailable": {
    tone: "warning",
    message:
      "Online game rooms are not available on this deployment yet. The in-the-room game below still works, with no account and no storage.",
  },
  "game-create-failed": {
    tone: "error",
    message: "We could not open a game room. Please try again.",
  },
  "game-join-failed": {
    tone: "error",
    message: "We could not join that room. Check the link and try again.",
  },
  "game-action-failed": {
    tone: "error",
    message: "We could not do that just now. Refresh the room and try again.",
  },
  "game-not-found": {
    tone: "error",
    message: "That game room is no longer available. Ask for a fresh link.",
  },
  "irl-city-invalid": {
    tone: "error",
    message: "That city is not one Tribly supports. Pick one from the list.",
  },
  // IRL location. These are drawn inline by the location control, not through
  // `?error=`, because a browser's geolocation answer never reaches the URL.
  "location-denied": {
    tone: "warning",
    message: "Location permission was denied. Choose a city manually instead.",
  },
  "location-unavailable": {
    tone: "error",
    message: "Your device could not determine a location just now. Choose a city manually instead.",
  },
  "location-timeout": {
    tone: "warning",
    message: "Finding your location took too long. Try again, or choose a city manually.",
  },
  "location-unsupported": {
    tone: "warning",
    message: "This browser cannot share a location. Choose a city manually instead.",
  },
  "location-outside": {
    tone: "info",
    message:
      "Tribly's IRL line is not open near you yet. Choose one of the supported cities to see what is happening there.",
  },
};

export function firstParam(value: string | string[] | undefined): string | null {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

/** Resolves `?error=` first, then `?notice=`; returns null when neither is known. */
export function productFeedbackFromSearchParams(params: {
  notice?: string | string[];
  error?: string | string[];
}): Notice | null {
  const error = firstParam(params.error);
  if (error) {
    const known = PRODUCT_ERRORS[error];
    if (known) return known;

    const named = matchNamedError(error);
    if (named) return { tone: "error", message: named };

    return {
      tone: "error",
      message: "Something went wrong with that action. Please try again.",
    };
  }

  const notice = firstParam(params.notice);
  if (!notice) return null;
  return PRODUCT_NOTICES[notice] ?? null;
}
