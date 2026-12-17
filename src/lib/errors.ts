import type { PostgrestError } from "@supabase/supabase-js";
import type { ActionState } from "@/types/domain";

/**
 * Translates database and infrastructure errors into messages a member can act
 * on. Database exceptions raised by our own functions (see the migration) carry
 * stable machine names such as `SESSION_FULL`, which is what we switch on —
 * never the human text, which can change.
 */

const NAMED_ERROR_MESSAGES: Record<string, string> = {
  NOT_AUTHENTICATED: "Please sign in again and retry.",
  UNAUTHENTICATED: "Please sign in again and retry.",
  NOT_AUTHORIZED: "You do not have permission to do that.",
  REPORT_NOT_FOUND: "That report is no longer waiting for review.",
  REPORT_STATUS_INVALID: "That is not a valid report resolution.",
  WARNING_MESSAGE_INVALID: "The warning must be between 10 and 500 characters.",
  CANNOT_WARN_SELF: "You cannot send a warning to yourself.",
  PROFILE_NOT_FOUND: "We could not find your profile. Try signing in again.",
  PROFILE_CANNOT_VERIFY_SELF: "You cannot approve your own profile verification.",
  PROFILE_VERIFICATION_INVALID: "Choose whether to approve or remove verification.",
  PROFILE_VERIFICATION_ADMIN_ONLY: "Only a platform administrator can change verification.",
  PROFILE_SEARCH_INVALID: "Search with 2 to 80 characters.",
  // Admin console (0041)
  FEEDBACK_NOT_FOUND: "That feedback note is no longer available.",
  FEEDBACK_REVIEW_INVALID: "Choose whether to close or reopen the note.",
  FEEDBACK_FILTER_INVALID: "That is not a valid feedback filter. Refresh and try again.",
  // Profile favourites (0013)
  FAVORITE_KIND_UNKNOWN: "That is not one of the lists Tribly has. Refresh and try again.",
  FAVORITES_INVALID: "One of those entries is empty. Give every one a title.",
  TOO_MANY_FAVORITES: "That is more entries than a list can hold.",
  SESSION_NOT_FOUND: "That session no longer exists.",
  SESSION_FULL: "This session just filled up. Try another one, or host your own.",
  SESSION_CANCELLED: "This session has been cancelled by the host.",
  SESSION_ALREADY_STARTED: "This session has already started.",
  SESSION_NOT_PENDING: "That event is no longer waiting for review.",
  SESSION_STATUS_LOCKED: "That status change is not allowed.",
  HOST_CANNOT_JOIN_OWN_SESSION: "You are hosting this session.",
  // Meetup hosting abuse limits (0049)
  HOSTING_TOO_FAST:
    "You have scheduled several meetups in the last few minutes. Wait a little, then try again.",
  HOSTING_TOO_MANY:
    "You have scheduled the maximum number of meetups for today. Try again tomorrow.",
  ALREADY_GOING: "You are already going to this meetup, so interest does not apply.",
  INVALID_MEETUP_REQUEST: "That request could not be understood. Check the city, activity and times.",
  BLOCKED_RELATIONSHIP: "You cannot interact with this member.",
  MEMBER_NOT_FOUND: "That member is no longer part of this community.",
  // Connections (0011)
  FRIEND_REQUEST_SELF: "You cannot connect with yourself.",
  FRIEND_REQUEST_NOT_FOUND: "That connection request is no longer waiting.",
  NOT_FRIENDS: "You are not connected with that member.",
  // Direct messages (0021)
  CANNOT_MESSAGE_SELF: "You cannot send a direct message to yourself.",
  CONVERSATION_NOT_FOUND: "That conversation is no longer available.",
  // Circles (0020, widened by 0022)
  CIRCLE_NAME_INVALID: "Give the circle a name between 2 and 40 characters.",
  CIRCLE_DESCRIPTION_INVALID: "Keep the circle's line under 160 characters.",
  CIRCLE_COLOR_INVALID: "Pick one of the circle colours.",
  CIRCLE_ICON_INVALID: "Pick one of the circle symbols.",
  CIRCLE_MEMBERS_LIMIT: "A circle can hold up to 24 members, including you.",
  CIRCLE_MEMBER_NOT_FRIEND: "A circle can only include people you are connected with.",
  CIRCLE_NOT_FOUND: "That circle no longer exists.",
  CIRCLE_LINK_INVALID: "That invite link is not valid any more. Ask for a fresh one.",
  CIRCLE_OWNER_CANNOT_LEAVE:
    "You own this circle, so you cannot leave it. Delete it if you no longer want it.",
  CIRCLE_NOT_A_MEMBER: "You are not a member of that circle.",
  REQUEST_NOT_FOUND: "That join request has already been handled.",
  CANNOT_REMOVE_OWNER: "Transfer ownership before leaving this community.",
  // Tribe workspace: invitations
  INVITE_TARGET_REQUIRED: "Type the username of the member you want to invite.",
  CANNOT_INVITE_SELF: "You are already in this community.",
  ALREADY_MEMBER: "They are already a member of this community.",
  ALREADY_INVITED: "They already have an invitation waiting.",
  INVITATION_NOT_FOUND: "That invitation is no longer waiting.",
  CANNOT_INVITE_TO_PUBLIC_TRIBE:
    "This community is public — anyone can join it, so there is nothing to invite them to.",
  // Tribe workspace: chat
  MESSAGE_RATE_LIMITED:
    "You are sending messages very fast. Wait a moment, then send the next one.",
  MESSAGE_NOT_FOUND: "That message is already gone.",
  // Tribe workspace: projects
  PROJECT_NOT_FOUND: "That project no longer exists.",
  PROJECT_OWNER_NOT_MEMBER: "A project owner must be an active member of the community.",
  // Tribe workspace: tasks
  TASK_NOT_FOUND: "That task no longer exists.",
  TASK_ASSIGNEE_NOT_MEMBER: "Assign a task only to an active member of the community.",
  TASK_PROJECT_MISMATCH: "That project belongs to a different community.",
  MODERATORS_CANNOT_REMOVE_MODERATORS: "Only the owner or an admin can remove a moderator.",
  ADMINS_CANNOT_REMOVE_ADMINS: "Only the owner can remove an admin.",
  // Communities: privacy and password joins (0044)
  INVALID_VISIBILITY: "That is not a valid privacy setting. Refresh and try again.",
  COMMUNITY_PASSWORD_TOO_SHORT: "Choose a password of at least 8 characters.",
  COMMUNITY_PASSWORD_TOO_LONG: "Keep the community password under 128 characters.",
  COMMUNITY_PASSWORD_REQUIRED: "Enter this community's password to join.",
  COMMUNITY_PASSWORD_INVALID:
    "That password is not correct. Check it with the community owner and try again.",
  COMMUNITY_PASSWORD_RATE_LIMITED:
    "Too many wrong attempts. Wait fifteen minutes before trying again.",
  COMMUNITY_NOT_PASSWORD_PROTECTED: "This community is not password protected.",
  INVALID_ASSET_KIND: "That picture kind is not valid.",
  INVALID_ASSET_PATH: "That picture does not belong to this community.",
  CANNOT_CHANGE_OWNER_ROLE: "Transfer ownership instead of changing the owner's role.",
  ALREADY_OWNER: "You already own this community.",
  NEW_OWNER_MUST_BE_ACTIVE_MEMBER: "Choose an active member of this community.",
  INVALID_ROLE: "That role is not valid.",
  COMMUNITY_NOT_FOUND: "That community no longer exists.",
  POST_RATE_LIMITED:
    "You have posted a lot in the last hour. Give it a few minutes, then post again.",
  POST_NOT_FOUND: "That post no longer exists.",
  COMMENT_NOT_FOUND: "That comment no longer exists.",
  MEMBER_SUSPENDED:
    "Your account is suspended, so you cannot publish posts or comments right now.",
  PROFILE_SUSPENSION_ADMIN_ONLY: "Only a platform administrator can change suspension.",
  CANNOT_SUSPEND_SELF: "You cannot suspend your own account.",
  CANNOT_SUSPEND_ADMIN: "Platform administrators cannot be suspended.",
  SUSPENSION_REASON_REQUIRED: "Give a short reason for the suspension (5–500 characters).",
  SUSPENSION_INVALID: "That suspension request is not valid.",
  POST_NOT_IN_COMMUNITY: "Only a post written inside a community can be published this way.",
  COMMUNITY_NOT_PUBLIC:
    "Only a public community can publish to the global feed. Change the community's privacy first.",
  PUBLICATION_STATE_MANAGED:
    "Global-feed publication is decided by the community's owner or an admin.",
  COMMUNITY_POST_MUST_STAY_IN_COMMUNITY:
    "A community post stays in its community. Publish it to the global feed instead of removing it.",
  POST_IMAGE_LIMIT: "A post can carry up to four pictures.",
  POST_IMAGE_MIGRATION_MISSING:
    "Post pictures need a database update. Apply 0028_post_images.sql to the project first.",
  COMMENT_RATE_LIMITED:
    "You have commented a lot in the last hour. Give it a few minutes, then reply again.",
  COMMENTS_DISABLED: "Comments are off for this post.",
  COWORK_SESSION_START_IN_PAST: "Pick a start time in the future.",
  COWORK_SESSION_TOO_FAR_AHEAD: "Sessions can be scheduled up to a year ahead.",
  MEETING_LINK_REQUIRES_ONLINE_SESSION: "Meeting links only apply to online sessions.",
  LOCATION_LOOKS_LIKE_PRIVATE_ADDRESS:
    "For safety, in-person sessions must use a public venue or a general area, not a private address.",
  SESSION_CITY_REQUIRED:
    "Add the city or area this meetup is in so members nearby can find it.",
  SESSION_CITY_REQUIRES_IN_PERSON: "Only in-person meetups have a city.",
  // Connection Game (0025)
  GAME_NOT_FOUND: "That game room is no longer available. Ask for a fresh link.",
  GAME_ENDED: "That game has already ended.",
  GAME_ALREADY_STARTED: "This game has already started. Ask the host for a new room.",
  GAME_FULL: "This room is full. A game holds up to eight players.",
  GAME_NEEDS_PLAYERS: "A game needs at least two players. Invite someone first.",
  GAME_ROUNDS_INVALID: "Pick 3, 5 or 7 rounds.",
  GAME_DECK_INVALID: "We could not prepare the questions. Refresh and try again.",
  GAME_CODE_UNAVAILABLE: "We could not create a room code. Please try again.",
  GAME_MEMBER_REMOVED: "The host removed you from that game, so the link no longer works for you.",
  GAME_INVITATION_NOT_FOUND: "That invitation is no longer waiting.",
  GAME_NOT_A_MEMBER: "You are not in that game.",
  GAME_NOT_PLAYING: "That game is not running.",
  GAME_ROUND_NOT_FOUND: "That round is no longer available.",
  GAME_ROUND_CLOSED: "That round has already been revealed.",
  GAME_ROUND_NOT_REVEALED: "Reveal the round before moving on.",
  GAME_ANSWER_INVALID: "Write an answer between 1 and 280 characters.",
  GAME_NOT_ENDED: "That game is still running.",
  GAME_CANNOT_REMOVE_HOST: "The host cannot be removed. Ask them to leave the room instead.",
  GAME_CANNOT_INVITE_SELF: "You are already in this room.",
  GAME_ALREADY_MEMBER: "They are already in this room.",
  GAME_ALREADY_INVITED: "They already have an invitation to this room.",
  GAME_CANDIDATES_UNAVAILABLE: "We could not search members just now. Try again in a moment.",
  // Leaf assistant (0047)
  LEAF_MESSAGE_INVALID: "Write a question between 2 and 500 characters.",
  LEAF_CONVERSATION_NOT_FOUND: "That conversation is no longer available. Start a new chat.",
  LEAF_RATE_LIMITED:
    "You are asking Leaf quickly. Wait a minute, then send the next question.",
  LEAF_CONVERSATION_FULL:
    "This conversation is full. Start a new chat and keep going there.",
  // Personality & interests assessment (0034)
  ASSESSMENT_NOT_FOUND: "That assessment is no longer available. Start a new one.",
  ASSESSMENT_START_FAILED: "We could not start the assessment. Refresh and try again.",
  ASSESSMENT_ALREADY_COMPLETED:
    "That assessment is already complete. Open your results, or start a new one.",
  ASSESSMENT_INCOMPLETE: "Answer the required questions before finishing.",
  ASSESSMENT_ANSWERS_INVALID: "Some of those answers are not valid. Refresh and try again.",
  ASSESSMENT_NOT_COMPLETED: "Complete the assessment first, then you can edit your answers.",
  CHECK_IN_MIGRATION_MISSING:
    "Check-ins need a database update before they can be saved. Apply migrations 0054 and 0055, then try again.",
  CHECK_IN_DATE_FUTURE: "You cannot check in for a future date.",
  CHECK_IN_VISIBILITY_INVALID: "That is not a valid sharing setting. Refresh and try again.",
  CHECK_IN_ITEMS_INVALID: "Add between one and eight activities.",
  CHECK_IN_ITEM_INVALID:
    "One of the activities is empty or too long. Keep each title under 80 characters and each emoji short.",
  CHECK_IN_NOT_FOUND: "That Check-in no longer exists.",
  CHECK_IN_INPUT_INVALID: "Some of those Check-in values are not valid. Refresh and try again.",
  CHECK_IN_FAVORITE_INVALID: "That is not a valid favorite.",
  CHECK_IN_FAVORITE_NOT_FRIEND:
    "Only your connections can be favorite friends.",
  // Public community events and RSVP (0056)
  EVENT_UNAVAILABLE: "That event is not open for registration.",
  NAME_INVALID: "Enter your full name.",
  PHONE_INVALID: "Enter a valid Egyptian WhatsApp number.",
  INTERESTS_INVALID: "Pick up to five interests from the list.",
  EVENT_FULL: "This event is full.",
  ALREADY_REGISTERED: "This WhatsApp number is already registered for this event.",
  CAPACITY_INVALID: "Capacity must be between 1 and 500.",
  EVENT_STATUS_INVALID: "That is not a valid event status.",
  REGISTRATION_STATUS_INVALID: "That is not a valid registration status.",
  REGISTRATION_NOT_FOUND: "That registration no longer exists.",
};

/** Postgres error codes we can explain better than the raw driver message. */
const SQLSTATE_MESSAGES: Record<string, string> = {
  "23505": "That value is already taken. Try a different one.",
  "23503": "That item is no longer available.",
  "23514": "Some of the submitted values are not allowed.",
  "23502": "A required value is missing.",
  "42501": "You do not have permission to do that.",
  "PT401": "Please sign in again and retry.",
  "PT403": "You do not have permission to do that.",
  "PGRST301": "Please sign in again and retry.",
};

/**
 * Looks for one of our named exceptions anywhere in an error message. Postgres
 * wraps exceptions raised inside functions, and PostgREST sometimes returns the
 * name only as the message body, so a substring search is the reliable check.
 */
export function matchNamedErrorName(message: string | null | undefined): string | null {
  if (!message) return null;
  for (const name of Object.keys(NAMED_ERROR_MESSAGES)) {
    if (message.includes(name)) return name;
  }
  return null;
}

export function matchNamedError(message: string | null | undefined): string | null {
  const name = matchNamedErrorName(message);
  return name ? NAMED_ERROR_MESSAGES[name] : null;
}

type UnknownDbError = PostgrestError | { message?: string; code?: string } | null | undefined;

export function toUserMessage(
  error: UnknownDbError,
  fallback = "Something went wrong. Please try again.",
): string {
  if (!error) return fallback;

  const named = matchNamedError(error.message);
  if (named) return named;

  if (error.code && SQLSTATE_MESSAGES[error.code]) {
    // Unique violations on a username are the most common 23505 in the product.
    if (error.code === "23505" && error.message?.includes("username")) {
      return "That username is already taken.";
    }
    return SQLSTATE_MESSAGES[error.code];
  }

  // Network / fetch level failures bubble up without a code.
  if (error.message && /fetch failed|network/i.test(error.message)) {
    return "We could not reach the server. Check your connection and try again.";
  }

  return fallback;
}

export function errorState(message: string, fieldErrors?: Record<string, string>): ActionState {
  return { status: "error", message, fieldErrors };
}

export function fieldErrorState(fieldErrors: Record<string, string>): ActionState {
  return { status: "error", message: "Please fix the highlighted fields.", fieldErrors };
}

export function successState(message: string): ActionState {
  return { status: "success", message };
}

/** Collects Zod field errors into the flat shape forms render. */
export function collectFieldErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".") || "form";
    if (!result[key]) result[key] = issue.message;
  }
  return result;
}
