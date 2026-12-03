export type CheckInVisibility = "everyone" | "friends" | "only_me";

export type CheckInItem = {
  id: string;
  title: string;
  emoji: string;
  position: number;
};

export type CheckInAuthor = {
  username: string;
  displayName: string;
  avatarUrl: string | null;
};

export type CheckIn = {
  id: string;
  userId: string;
  checkInDate: string;
  note: string | null;
  visibility: CheckInVisibility;
  createdAt: string;
  updatedAt: string;
  items: CheckInItem[];
  isFavorite: boolean;
  isOwner: boolean;
  author: CheckInAuthor | null;
};

export type CheckInPage = {
  items: CheckIn[];
  total: number;
  page: number;
  pageSize: number;
};

/** One activity inside a board column, as `check_in_board()` returns it. */
export type CheckInBoardItem = {
  title: string;
  emoji: string;
};

/** The Check-in a board column may show, already filtered by the database. */
export type CheckInBoardEntry = {
  id: string;
  date: string;
  note: string | null;
  visibility: CheckInVisibility;
  items: CheckInBoardItem[];
};

/**
 * One person on the board — the viewer or an accepted friend.
 *
 * `checkedInToday` is a fact the database counts even when the content stays
 * locked; `entry` is populated only when `check_in_is_visible` allowed it, so
 * a locked column carries no content at all — not even hidden in markup.
 */
export type CheckInBoardPerson = {
  id: string;
  username: string | null;
  displayName: string;
  avatarUrl: string | null;
  isSelf: boolean;
  isFavorite: boolean;
  checkedInToday: boolean;
  /** The stored visibility of today's Check-in, known even when locked. */
  checkInVisibility: CheckInVisibility | null;
  entry: CheckInBoardEntry | null;
};
