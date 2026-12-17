export type DbProfile = {
  id: string;
  full_name: string;
  city: string;
  interests: string[];
  contact: string;
  created_at: string;
};

export type DbSquad = {
  id: string;
  name: string;
  city: string;
  description: string;
  tags: string[];
  match_score: number;
  created_by: string | null;
  created_at: string;
  is_private: boolean;
  member_count: number;
  vouch_count: number;
};

export type DbHangout = {
  id: string;
  squad_id: string | null;
  title: string;
  activity: string;
  city: string;
  tags: string[];
  place: string;
  starts_at: string | null;
  cost_estimate: string;
  capacity: number;
  created_by: string | null;
  created_at: string;
  attendee_count: number;
};

export type DbSquadMemberDirectory = {
  squad_id: string;
  user_id: string;
  full_name: string;
  city: string;
  role: string;
  joined_at: string;
};

export type DbSquadMessage = {
  id: string;
  squad_id: string;
  sender_id: string;
  sender_name: string;
  body: string;
  image_url: string | null;
  created_at: string;
};
