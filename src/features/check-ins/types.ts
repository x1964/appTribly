export type CheckInVisibility = "friends" | "only_me";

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
