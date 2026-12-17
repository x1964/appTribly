/**
 * Database types for Tribly.
 *
 * HAND-WRITTEN STUB — not generated output.
 *
 * It mirrors `supabase/migrations/0001_initial_schema.sql` and exists so the
 * Supabase clients are typed without a running local stack. Once the local
 * Supabase stack is up, replace this file with the real generated types:
 *
 *   npm run db:types      # supabase gen types typescript --local
 *
 * Keep the structure identical to the generator output (Tables / Views /
 * Functions / Enums / CompositeTypes + the helper types at the bottom) so the
 * regenerated file is a drop-in replacement with no call-site changes.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      admin_actions: {
        Row: {
          id: string;
          actor_id: string;
          action: string;
          target_type: string;
          target_label: string | null;
          detail: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id: string;
          action: string;
          target_type: string;
          target_label?: string | null;
          detail?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string;
          action?: string;
          target_type?: string;
          target_label?: string | null;
          detail?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      assessment_attempts: {
        Row: {
          id: string;
          user_id: string;
          version: number;
          status: string;
          started_at: string;
          updated_at: string;
          completed_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          version?: number;
          status?: string;
          started_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          version?: number;
          status?: string;
          started_at?: string;
          updated_at?: string;
          completed_at?: string | null;
        };
        Relationships: [];
      };
      assessment_responses: {
        Row: {
          attempt_id: string;
          question_id: string;
          option_values: string[];
          text_value: string | null;
        };
        Insert: {
          attempt_id: string;
          question_id: string;
          option_values?: string[];
          text_value?: string | null;
        };
        Update: {
          attempt_id?: string;
          question_id?: string;
          option_values?: string[];
          text_value?: string | null;
        };
        Relationships: [];
      };
      member_warnings: {
        Row: { id: string; recipient_id: string; issued_by: string; message: string; created_at: string; acknowledged_at: string | null };
        Insert: { id?: string; recipient_id: string; issued_by: string; message: string; created_at?: string; acknowledged_at?: string | null };
        Update: { id?: string; recipient_id?: string; issued_by?: string; message?: string; created_at?: string; acknowledged_at?: string | null };
        Relationships: [];
      };
      circle_album_items: {
        Row: {
          id: string;
          circle_id: string;
          author_id: string;
          object_path: string;
          caption: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          circle_id: string;
          author_id: string;
          object_path: string;
          caption?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          circle_id?: string;
          author_id?: string;
          object_path?: string;
          caption?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      circle_message_reactions: {
        Row: {
          message_id: string;
          member_id: string;
          created_at: string;
        };
        Insert: {
          message_id: string;
          member_id: string;
          created_at?: string;
        };
        Update: {
          message_id?: string;
          member_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      circle_messages: {
        Row: {
          id: string;
          circle_id: string;
          author_id: string;
          body: string;
          client_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          circle_id: string;
          author_id: string;
          body: string;
          client_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          circle_id?: string;
          author_id?: string;
          body?: string;
          client_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      circle_share_links: {
        Row: {
          circle_id: string;
          token: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          circle_id: string;
          token: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          circle_id?: string;
          token?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      circle_members: {
        Row: {
          circle_id: string;
          member_id: string;
          added_at: string;
        };
        Insert: {
          circle_id: string;
          member_id: string;
          added_at?: string;
        };
        Update: {
          circle_id?: string;
          member_id?: string;
          added_at?: string;
        };
        Relationships: [];
      };
      circles: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          description: string | null;
          color: string;
          icon: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          description?: string | null;
          color: string;
          icon?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          name?: string;
          description?: string | null;
          color?: string;
          icon?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      connection_game_answers: {
        Row: {
          id: string;
          game_id: string;
          round_id: string;
          user_id: string;
          answer: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          game_id: string;
          round_id: string;
          user_id: string;
          answer: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          game_id?: string;
          round_id?: string;
          user_id?: string;
          answer?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      connection_game_players: {
        Row: {
          game_id: string;
          user_id: string;
          role: string;
          status: string;
          invited_by: string | null;
          created_at: string;
          updated_at: string;
          joined_at: string | null;
        };
        Insert: {
          game_id: string;
          user_id: string;
          role?: string;
          status?: string;
          invited_by?: string | null;
          created_at?: string;
          updated_at?: string;
          joined_at?: string | null;
        };
        Update: {
          game_id?: string;
          user_id?: string;
          role?: string;
          status?: string;
          invited_by?: string | null;
          created_at?: string;
          updated_at?: string;
          joined_at?: string | null;
        };
        Relationships: [];
      };
      connection_game_rounds: {
        Row: {
          id: string;
          game_id: string;
          round_number: number;
          prompt_id: string;
          prompt_text: string;
          theme: string;
          status: string;
          answer_count: number;
          created_at: string;
          updated_at: string;
          revealed_at: string | null;
        };
        Insert: {
          id?: string;
          game_id: string;
          round_number: number;
          prompt_id: string;
          prompt_text: string;
          theme?: string;
          status?: string;
          answer_count?: number;
          created_at?: string;
          updated_at?: string;
          revealed_at?: string | null;
        };
        Update: {
          id?: string;
          game_id?: string;
          round_number?: number;
          prompt_id?: string;
          prompt_text?: string;
          theme?: string;
          status?: string;
          answer_count?: number;
          created_at?: string;
          updated_at?: string;
          revealed_at?: string | null;
        };
        Relationships: [];
      };
      connection_games: {
        Row: {
          id: string;
          code: string;
          host_id: string;
          status: string;
          round_count: number;
          current_round: number;
          created_at: string;
          updated_at: string;
          started_at: string | null;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          code: string;
          host_id: string;
          status?: string;
          round_count?: number;
          current_round?: number;
          created_at?: string;
          updated_at?: string;
          started_at?: string | null;
          finished_at?: string | null;
        };
        Update: {
          id?: string;
          code?: string;
          host_id?: string;
          status?: string;
          round_count?: number;
          current_round?: number;
          created_at?: string;
          updated_at?: string;
          started_at?: string | null;
          finished_at?: string | null;
        };
        Relationships: [];
      };
      cowork_sessions: {
        Row: {
          id: string;
          host_id: string;
          title: string;
          description: string;
          starts_at: string;
          duration_minutes: number;
          format: string;
          activity_category: string;
          city: string | null;
          location_text: string | null;
          capacity: number;
          status: string;
          cover_key: string | null;
          community_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          host_id: string;
          title: string;
          description: string;
          starts_at: string;
          duration_minutes: number;
          format: string;
          activity_category?: string;
          city?: string | null;
          location_text?: string | null;
          capacity: number;
          status?: string;
          cover_key?: string | null;
          community_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          host_id?: string;
          title?: string;
          description?: string;
          starts_at?: string;
          duration_minutes?: number;
          format?: string;
          activity_category?: string;
          city?: string | null;
          location_text?: string | null;
          capacity?: number;
          status?: string;
          cover_key?: string | null;
          community_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      community_affiliations: {
        Row: {
          tribe_id: string;
          affiliated_tribe_id: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          tribe_id: string;
          affiliated_tribe_id: string;
          created_by: string;
          created_at?: string;
        };
        Update: {
          tribe_id?: string;
          affiliated_tribe_id?: string;
          created_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      community_gallery_items: {
        Row: {
          id: string;
          tribe_id: string;
          author_id: string;
          object_path: string;
          caption: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tribe_id: string;
          author_id: string;
          object_path: string;
          caption?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          tribe_id?: string;
          author_id?: string;
          object_path?: string;
          caption?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      community_join_passwords: {
        Row: {
          tribe_id: string;
          password_hash: string;
          updated_by: string | null;
          updated_at: string;
        };
        Insert: {
          tribe_id: string;
          password_hash: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Update: {
          tribe_id?: string;
          password_hash?: string;
          updated_by?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      community_password_attempts: {
        Row: {
          id: string;
          tribe_id: string;
          user_id: string;
          attempted_at: string;
        };
        Insert: {
          id?: string;
          tribe_id: string;
          user_id: string;
          attempted_at?: string;
        };
        Update: {
          id?: string;
          tribe_id?: string;
          user_id?: string;
          attempted_at?: string;
        };
        Relationships: [];
      };
      community_events: {
        Row: {
          id: string;
          slug: string;
          title: string;
          title_ar: string | null;
          description: string | null;
          description_ar: string | null;
          starts_at: string;
          timezone: string;
          location_name: string;
          location_name_ar: string | null;
          location_detail: string | null;
          capacity: number;
          status: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          title: string;
          title_ar?: string | null;
          description?: string | null;
          description_ar?: string | null;
          starts_at: string;
          timezone?: string;
          location_name: string;
          location_name_ar?: string | null;
          location_detail?: string | null;
          capacity?: number;
          status?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          title?: string;
          title_ar?: string | null;
          description?: string | null;
          description_ar?: string | null;
          starts_at?: string;
          timezone?: string;
          location_name?: string;
          location_name_ar?: string | null;
          location_detail?: string | null;
          capacity?: number;
          status?: string;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      community_event_daily_stats: {
        Row: {
          event_id: string;
          day: string;
          views: number;
          registrations: number;
        };
        Insert: {
          event_id: string;
          day: string;
          views?: number;
          registrations?: number;
        };
        Update: {
          event_id?: string;
          day?: string;
          views?: number;
          registrations?: number;
        };
        Relationships: [];
      };
      event_registrations: {
        Row: {
          id: string;
          event_id: string;
          full_name: string;
          phone: string;
          interests: string[];
          status: string;
          registered_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          full_name: string;
          phone: string;
          interests?: string[];
          status?: string;
          registered_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          full_name?: string;
          phone?: string;
          interests?: string[];
          status?: string;
          registered_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      direct_conversations: {
        Row: {
          id: string;
          member_a: string;
          member_b: string;
          a_last_read_at: string;
          b_last_read_at: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          member_a: string;
          member_b: string;
          a_last_read_at?: string;
          b_last_read_at?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          member_a?: string;
          member_b?: string;
          a_last_read_at?: string;
          b_last_read_at?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      direct_messages: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          client_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          sender_id: string;
          body: string;
          client_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          sender_id?: string;
          body?: string;
          client_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      follows: {
        Row: {
          follower_id: string;
          following_id: string;
          created_at: string;
        };
        Insert: {
          follower_id: string;
          following_id: string;
          created_at?: string;
        };
        Update: {
          follower_id?: string;
          following_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      friendships: {
        Row: {
          id: string;
          requester_id: string;
          addressee_id: string;
          status: string;
          created_at: string;
          responded_at: string | null;
        };
        Insert: {
          id?: string;
          requester_id: string;
          addressee_id: string;
          status?: string;
          created_at?: string;
          responded_at?: string | null;
        };
        Update: {
          id?: string;
          requester_id?: string;
          addressee_id?: string;
          status?: string;
          created_at?: string;
          responded_at?: string | null;
        };
        Relationships: [];
      };
      irl_queue_entries: {
        Row: {
          user_id: string;
          city: string;
          activity_category: string;
          days: string[];
          times: string[];
          areas: string[];
          status: string;
          created_at: string;
          updated_at: string;
          expires_at: string;
        };
        Insert: {
          user_id: string;
          city: string;
          activity_category: string;
          days: string[];
          times?: string[];
          areas: string[];
          status?: string;
          created_at?: string;
          updated_at?: string;
          expires_at: string;
        };
        Update: {
          user_id?: string;
          city?: string;
          activity_category?: string;
          days?: string[];
          times?: string[];
          areas?: string[];
          status?: string;
          created_at?: string;
          updated_at?: string;
          expires_at?: string;
        };
        Relationships: [];
      };
      leaf_conversations: {
        Row: {
          id: string;
          owner_id: string;
          title: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          title: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_id?: string;
          title?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      leaf_messages: {
        Row: {
          id: string;
          conversation_id: string;
          role: string;
          body: string;
          intent: string | null;
          cards: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          conversation_id: string;
          role: string;
          body: string;
          intent?: string | null;
          cards?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          conversation_id?: string;
          role?: string;
          body?: string;
          intent?: string | null;
          cards?: Json;
          created_at?: string;
        };
        Relationships: [];
      };
      meetup_requests: {
        Row: {
          id: string;
          user_id: string;
          city: string;
          activity_category: string;
          days: string[];
          times: string[];
          status: string;
          threshold_notified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          city: string;
          activity_category: string;
          days?: string[];
          times?: string[];
          status?: string;
          threshold_notified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          city?: string;
          activity_category?: string;
          days?: string[];
          times?: string[];
          status?: string;
          threshold_notified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      notification_preferences: {
        Row: {
          user_id: string;
          meetup_updates: boolean;
          social_activity: boolean;
          community_activity: boolean;
          product_updates: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          meetup_updates?: boolean;
          social_activity?: boolean;
          community_activity?: boolean;
          product_updates?: boolean;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          meetup_updates?: boolean;
          social_activity?: boolean;
          community_activity?: boolean;
          product_updates?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          recipient_id: string;
          actor_id: string;
          kind: string;
          subject_type: string | null;
          subject_id: string | null;
          created_at: string;
          read_at: string | null;
        };
        Insert: {
          id?: string;
          recipient_id: string;
          actor_id: string;
          kind: string;
          subject_type?: string | null;
          subject_id?: string | null;
          created_at?: string;
          read_at?: string | null;
        };
        Update: {
          id?: string;
          recipient_id?: string;
          actor_id?: string;
          kind?: string;
          subject_type?: string | null;
          subject_id?: string | null;
          created_at?: string;
          read_at?: string | null;
        };
        Relationships: [];
      };
      post_bookmarks: {
        Row: {
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          post_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      post_archives: {
        Row: {
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          post_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      post_comments: {
        Row: {
          id: string;
          post_id: string;
          author_id: string;
          content: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          author_id: string;
          content: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          author_id?: string;
          content?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      post_images: {
        Row: {
          id: string;
          post_id: string;
          author_id: string;
          object_path: string;
          position: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          author_id: string;
          object_path: string;
          position?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          post_id?: string;
          author_id?: string;
          object_path?: string;
          position?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      post_likes: {
        Row: {
          post_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          post_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          post_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      check_ins: {
        Row: { id: string; user_id: string; check_in_date: string; note: string | null; visibility: string; created_at: string; updated_at: string; };
        Insert: { id?: string; user_id: string; check_in_date?: string; note?: string | null; visibility?: string; created_at?: string; updated_at?: string; };
        Update: { id?: string; user_id?: string; check_in_date?: string; note?: string | null; visibility?: string; created_at?: string; updated_at?: string; };
        Relationships: [];
      };
      check_in_items: {
        Row: { id: string; check_in_id: string; title_snapshot: string; emoji_snapshot: string; position: number; created_at: string; };
        Insert: { id?: string; check_in_id: string; title_snapshot: string; emoji_snapshot?: string; position?: number; created_at?: string; };
        Update: { id?: string; check_in_id?: string; title_snapshot?: string; emoji_snapshot?: string; position?: number; created_at?: string; };
        Relationships: [];
      };
      check_in_favorites: {
        Row: { user_id: string; check_in_id: string; created_at: string };
        Insert: { user_id: string; check_in_id: string; created_at?: string };
        Update: { user_id?: string; check_in_id?: string; created_at?: string };
        Relationships: [];
      };
      check_in_friend_favorites: {
        Row: { user_id: string; friend_id: string; created_at: string };
        Insert: { user_id: string; friend_id: string; created_at?: string };
        Update: { user_id?: string; friend_id?: string; created_at?: string };
        Relationships: [];
      };
      check_in_reminder_settings: {
        Row: { user_id: string; enabled: boolean; first_reminder_time: string; second_reminder_time: string; timezone: string; updated_at: string; };
        Insert: { user_id: string; enabled?: boolean; first_reminder_time?: string; second_reminder_time?: string; timezone?: string; updated_at?: string; };
        Update: { user_id?: string; enabled?: boolean; first_reminder_time?: string; second_reminder_time?: string; timezone?: string; updated_at?: string; };
        Relationships: [];
      };
      check_in_reminder_deliveries: {
        Row: { id: string; user_id: string; reminder_date: string; reminder_slot: string; created_at: string; };
        Insert: { id?: string; user_id: string; reminder_date: string; reminder_slot: string; created_at?: string };
        Update: { id?: string; user_id?: string; reminder_date?: string; reminder_slot?: string; created_at?: string };
        Relationships: [];
      };
      posts: {
        Row: {
          id: string;
          author_id: string;
          tribe_id: string | null;
          content: string;
          focus_duration_minutes: number | null;
          audience: string;
          comments_disabled: boolean;
          distribution_scope: string;
          global_published_at: string | null;
          global_published_by: string | null;
          post_kind: string;
          check_in_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          author_id: string;
          tribe_id?: string | null;
          content: string;
          focus_duration_minutes?: number | null;
          audience?: string;
          comments_disabled?: boolean;
          distribution_scope?: string;
          global_published_at?: string | null;
          global_published_by?: string | null;
          post_kind?: string;
          check_in_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          author_id?: string;
          tribe_id?: string | null;
          content?: string;
          focus_duration_minutes?: number | null;
          audience?: string;
          comments_disabled?: boolean;
          distribution_scope?: string;
          global_published_at?: string | null;
          global_published_by?: string | null;
          post_kind?: string;
          check_in_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      product_feedback: {
        Row: {
          id: string;
          author_id: string;
          body: string;
          created_at: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
        };
        Insert: {
          id?: string;
          author_id: string;
          body: string;
          created_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
        };
        Update: {
          id?: string;
          author_id?: string;
          body?: string;
          created_at?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
        };
        Relationships: [];
      };
      profile_favorites: {
        Row: {
          id: string;
          profile_id: string;
          kind: string;
          position: number;
          title: string;
          credit: string | null;
          year: number | null;
          end_year: number | null;
          provider: string | null;
          provider_id: string | null;
          image_url: string | null;
          external_url: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          profile_id: string;
          kind: string;
          position: number;
          title: string;
          credit?: string | null;
          year?: number | null;
          end_year?: number | null;
          provider?: string | null;
          provider_id?: string | null;
          image_url?: string | null;
          external_url?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          profile_id?: string;
          kind?: string;
          position?: number;
          title?: string;
          credit?: string | null;
          year?: number | null;
          end_year?: number | null;
          provider?: string | null;
          provider_id?: string | null;
          image_url?: string | null;
          external_url?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          keys: Json;
          user_agent: string | null;
          created_at: string;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          keys: Json;
          user_agent?: string | null;
          created_at?: string;
          last_used_at?: string | null;
        };
        Update: {
          id?: string;
          user_id?: string;
          endpoint?: string;
          keys?: Json;
          user_agent?: string | null;
          created_at?: string;
          last_used_at?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          bio: string | null;
          interests: string[];
          collaboration_goals: string[];
          city: string | null;
          profile_visibility: string;
          onboarding_completed_at: string | null;
          occupation: string | null;
          birth_date: string | null;
          gender: string | null;
          country: string | null;
          verified_at: string | null;
          suspended_at: string | null;
          timezone: string | null;
          locale: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          username: string;
          display_name: string;
          avatar_path?: string | null;
          bio?: string | null;
          interests?: string[];
          collaboration_goals?: string[];
          city?: string | null;
          profile_visibility?: string;
          onboarding_completed_at?: string | null;
          occupation?: string | null;
          birth_date?: string | null;
          gender?: string | null;
          country?: string | null;
          verified_at?: string | null;
          suspended_at?: string | null;
          timezone?: string | null;
          locale?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          username?: string;
          display_name?: string;
          avatar_path?: string | null;
          bio?: string | null;
          interests?: string[];
          collaboration_goals?: string[];
          city?: string | null;
          profile_visibility?: string;
          onboarding_completed_at?: string | null;
          occupation?: string | null;
          birth_date?: string | null;
          gender?: string | null;
          country?: string | null;
          verified_at?: string | null;
          suspended_at?: string | null;
          timezone?: string | null;
          locale?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_interests: {
        Row: {
          session_id: string;
          user_id: string;
          created_at: string;
        };
        Insert: {
          session_id: string;
          user_id: string;
          created_at?: string;
        };
        Update: {
          session_id?: string;
          user_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      session_meeting_links: {
        Row: {
          session_id: string;
          join_url: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          session_id: string;
          join_url: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          session_id?: string;
          join_url?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      session_participants: {
        Row: {
          session_id: string;
          user_id: string;
          joined_at: string;
        };
        Insert: {
          session_id: string;
          user_id: string;
          joined_at?: string;
        };
        Update: {
          session_id?: string;
          user_id?: string;
          joined_at?: string;
        };
        Relationships: [];
      };
      tribe_memberships: {
        Row: {
          tribe_id: string;
          user_id: string;
          role: string;
          status: string;
          invited_by: string | null;
          joined_at: string;
          updated_at: string;
        };
        Insert: {
          tribe_id: string;
          user_id: string;
          role?: string;
          status?: string;
          invited_by?: string | null;
          joined_at?: string;
          updated_at?: string;
        };
        Update: {
          tribe_id?: string;
          user_id?: string;
          role?: string;
          status?: string;
          invited_by?: string | null;
          joined_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tribe_messages: {
        Row: {
          id: string;
          tribe_id: string;
          author_id: string;
          body: string;
          client_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          tribe_id: string;
          author_id: string;
          body: string;
          client_id?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          tribe_id?: string;
          author_id?: string;
          body?: string;
          client_id?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      tribe_projects: {
        Row: {
          id: string;
          tribe_id: string;
          title: string;
          summary: string;
          status: string;
          owner_id: string;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tribe_id: string;
          title: string;
          summary: string;
          status?: string;
          owner_id: string;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tribe_id?: string;
          title?: string;
          summary?: string;
          status?: string;
          owner_id?: string;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tribe_tasks: {
        Row: {
          id: string;
          tribe_id: string;
          project_id: string | null;
          title: string;
          details: string | null;
          status: string;
          assignee_id: string | null;
          due_on: string | null;
          created_by: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          tribe_id: string;
          project_id?: string | null;
          title: string;
          details?: string | null;
          status?: string;
          assignee_id?: string | null;
          due_on?: string | null;
          created_by: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          tribe_id?: string;
          project_id?: string | null;
          title?: string;
          details?: string | null;
          status?: string;
          assignee_id?: string | null;
          due_on?: string | null;
          created_by?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tribes: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          category: string;
          visibility: string;
          owner_id: string;
          short_description: string | null;
          cover_path: string | null;
          avatar_path: string | null;
          country: string | null;
          city: string | null;
          website_url: string | null;
          social_links: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          slug: string;
          name: string;
          description: string;
          category: string;
          visibility?: string;
          owner_id: string;
          short_description?: string | null;
          cover_path?: string | null;
          avatar_path?: string | null;
          country?: string | null;
          city?: string | null;
          website_url?: string | null;
          social_links?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          slug?: string;
          name?: string;
          description?: string;
          category?: string;
          visibility?: string;
          owner_id?: string;
          short_description?: string | null;
          cover_path?: string | null;
          avatar_path?: string | null;
          country?: string | null;
          city?: string | null;
          website_url?: string | null;
          social_links?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_blocks: {
        Row: {
          blocker_id: string;
          blocked_id: string;
          created_at: string;
        };
        Insert: {
          blocker_id: string;
          blocked_id: string;
          created_at?: string;
        };
        Update: {
          blocker_id?: string;
          blocked_id?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      user_reports: {
        Row: {
          id: string;
          reporter_id: string;
          subject_type: string;
          subject_id: string;
          reason: string;
          details: string | null;
          status: string;
          created_at: string;
          reviewed_at: string | null;
        };
        Insert: {
          id?: string;
          reporter_id: string;
          subject_type: string;
          subject_id: string;
          reason: string;
          details?: string | null;
          status?: string;
          created_at?: string;
          reviewed_at?: string | null;
        };
        Update: {
          id?: string;
          reporter_id?: string;
          subject_type?: string;
          subject_id?: string;
          reason?: string;
          details?: string | null;
          status?: string;
          created_at?: string;
          reviewed_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      v_circle_list: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          color: string;
          icon: string;
          created_at: string;
          member_count: number;
          description: string | null;
          is_owner: boolean;
        };
        Relationships: [];
      };
      v_circle_album_item_list: {
        Row: {
          id: string;
          circle_id: string;
          author_id: string;
          object_path: string;
          caption: string | null;
          created_at: string;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
        };
        Relationships: [];
      };
      v_circle_message_list: {
        Row: {
          id: string;
          circle_id: string;
          author_id: string;
          client_id: string | null;
          body: string;
          created_at: string;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
          is_author: boolean;
          reaction_count: number;
          reacted_by_me: boolean;
        };
        Relationships: [];
      };
      v_circle_member_list: {
        Row: {
          circle_id: string;
          member_id: string;
          added_at: string;
          is_owner: boolean;
          username: string;
          display_name: string;
          avatar_path: string | null;
        };
        Relationships: [];
      };
      v_community_affiliation_list: {
        Row: {
          tribe_id: string;
          affiliated_tribe_id: string;
          slug: string;
          name: string;
          category: string;
          short_description: string | null;
          avatar_path: string | null;
          member_count: number;
          created_at: string;
        };
        Relationships: [];
      };
      v_community_gallery_item_list: {
        Row: {
          id: string;
          tribe_id: string;
          author_id: string;
          object_path: string;
          caption: string | null;
          created_at: string;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
          is_author: boolean;
        };
        Relationships: [];
      };
      v_cowork_session_listing: {
        Row: {
          id: string;
          host_id: string;
          title: string;
          description: string;
          starts_at: string;
          duration_minutes: number;
          format: string;
          location_text: string | null;
          capacity: number;
          status: string;
          created_at: string;
          updated_at: string;
          joined_count: number;
          available_places: number;
          is_host: boolean;
          is_joined: boolean;
          host_username: string | null;
          host_display_name: string | null;
          activity_category: string;
          city: string | null;
          host_avatar_path: string | null;
          cover_key: string | null;
          interested_count: number;
          is_interested: boolean;
          community_id: string | null;
          community_slug: string | null;
          community_name: string | null;
          community_avatar_path: string | null;
        };
        Relationships: [];
      };
      v_direct_conversation_list: {
        Row: {
          id: string;
          created_at: string;
          other_id: string;
          other_username: string | null;
          other_display_name: string | null;
          other_avatar_path: string | null;
          last_message_id: string | null;
          last_message_body: string | null;
          last_message_sender_id: string | null;
          last_message_at: string | null;
          unread_count: number;
          can_send: boolean;
        };
        Relationships: [];
      };
      v_direct_message_list: {
        Row: {
          id: string;
          conversation_id: string;
          sender_id: string;
          client_id: string | null;
          body: string;
          created_at: string;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
          is_author: boolean;
          is_read: boolean | null;
        };
        Relationships: [];
      };
      v_friend_list: {
        Row: {
          friendship_id: string;
          status: string;
          created_at: string;
          responded_at: string | null;
          is_outgoing: boolean;
          member_id: string;
          username: string;
          display_name: string;
          city: string | null;
          bio: string | null;
          avatar_path: string | null;
          friendship_status: string;
          friend_count: number;
          country: string | null;
        };
        Relationships: [];
      };
      v_notification_list: {
        Row: {
          id: string;
          kind: string;
          created_at: string;
          read_at: string | null;
          actor_id: string;
          actor_username: string;
          actor_display_name: string;
          actor_avatar_path: string | null;
          subject_type: string | null;
          subject_id: string | null;
          subject_tribe_slug: string | null;
          subject_tribe_name: string | null;
          subject_circle_id: string | null;
          subject_circle_name: string | null;
        };
        Relationships: [];
      };
      v_post_comments: {
        Row: {
          id: string;
          post_id: string;
          author_id: string;
          content: string;
          created_at: string;
          author_username: string;
          author_display_name: string;
          author_avatar_path: string | null;
          is_author: boolean;
        };
        Relationships: [];
      };
      v_post_feed: {
        Row: {
          id: string;
          author_id: string;
          tribe_id: string | null;
          content: string;
          created_at: string;
          updated_at: string;
          is_edited: boolean;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
          author_city: string | null;
          tribe_slug: string | null;
          tribe_name: string | null;
          like_count: number;
          comment_count: number;
          is_liked: boolean;
          is_bookmarked: boolean;
          is_author: boolean;
          in_viewer_tribe: boolean;
          focus_duration_minutes: number | null;
          is_followed_author: boolean;
          author_friendship_status: string;
          author_shared_interests: number;
          author_country: string | null;
          image_ids: string[];
          image_paths: string[];
          audience: string;
          comments_disabled: boolean;
          distribution_scope: string;
          global_published_at: string | null;
          global_published_by: string | null;
          show_in_global_feed: boolean;
          can_manage_publication: boolean;
          post_kind: string;
          check_in_id: string | null;
          is_archived: boolean;
        };
        Relationships: [];
      };
      v_global_feed: {
        Row: {
          id: string;
          author_id: string;
          tribe_id: string | null;
          content: string;
          created_at: string;
          updated_at: string;
          is_edited: boolean;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
          author_city: string | null;
          tribe_slug: string | null;
          tribe_name: string | null;
          like_count: number;
          comment_count: number;
          is_liked: boolean;
          is_bookmarked: boolean;
          is_author: boolean;
          in_viewer_tribe: boolean;
          focus_duration_minutes: number | null;
          is_followed_author: boolean;
          author_friendship_status: string;
          author_shared_interests: number;
          author_country: string | null;
          image_ids: string[];
          image_paths: string[];
          audience: string;
          comments_disabled: boolean;
          distribution_scope: string;
          global_published_at: string | null;
          global_published_by: string | null;
          show_in_global_feed: boolean;
          can_manage_publication: boolean;
          post_kind: string;
          check_in_id: string | null;
          is_archived: boolean;
        };
        Relationships: [];
      };
      v_profile_detail: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          bio: string | null;
          interests: string[];
          collaboration_goals: string[];
          city: string | null;
          profile_visibility: string;
          onboarding_completed_at: string | null;
          created_at: string;
          updated_at: string;
          is_followed_by_viewer: boolean;
          follower_count: number;
          following_count: number;
          friendship_status: string;
          friend_count: number;
          occupation: string | null;
          country: string | null;
          zodiac: string | null;
          is_verified: boolean;
        };
        Relationships: [];
      };
      v_profile_discovery: {
        Row: {
          id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          bio: string | null;
          interests: string[];
          collaboration_goals: string[];
          city: string | null;
          created_at: string;
          updated_at: string;
          shared_goals: number;
          friendship_status: string;
          shared_interests: number;
          shared_interest_values: string[];
          country: string | null;
        };
        Relationships: [];
      };
      v_session_participant_list: {
        Row: {
          session_id: string;
          user_id: string;
          joined_at: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
        };
        Relationships: [];
      };
      v_tribe_invitation_list: {
        Row: {
          tribe_id: string;
          invited_at: string;
          tribe_slug: string;
          tribe_name: string;
          tribe_category: string;
          visibility: string;
          member_count: number;
          invited_by_username: string | null;
          invited_by_display_name: string | null;
        };
        Relationships: [];
      };
      v_tribe_listing: {
        Row: {
          id: string;
          slug: string;
          name: string;
          description: string;
          category: string;
          visibility: string;
          owner_id: string;
          created_at: string;
          updated_at: string;
          member_count: number;
          pending_request_count: number;
          viewer_role: string | null;
          viewer_status: string | null;
          is_owner: boolean;
          owner_username: string | null;
          owner_display_name: string | null;
          message_count: number;
          last_message_at: string | null;
          short_description: string | null;
          cover_path: string | null;
          avatar_path: string | null;
          country: string | null;
          city: string | null;
          website_url: string | null;
          social_links: Json;
          requires_password: boolean;
          is_manager: boolean;
        };
        Relationships: [];
      };
      v_tribe_member_list: {
        Row: {
          tribe_id: string;
          user_id: string;
          role: string;
          status: string;
          joined_at: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          city: string | null;
          country: string | null;
        };
        Relationships: [];
      };
      v_tribe_message_list: {
        Row: {
          id: string;
          tribe_id: string;
          author_id: string;
          client_id: string | null;
          body: string;
          created_at: string;
          author_username: string | null;
          author_display_name: string | null;
          author_avatar_path: string | null;
          is_author: boolean;
        };
        Relationships: [];
      };
      v_tribe_project_list: {
        Row: {
          id: string;
          tribe_id: string;
          title: string;
          summary: string;
          status: string;
          owner_id: string;
          created_by: string;
          created_at: string;
          updated_at: string;
          owner_username: string | null;
          owner_display_name: string | null;
          owner_avatar_path: string | null;
          is_owner: boolean;
        };
        Relationships: [];
      };
      v_tribe_task_list: {
        Row: {
          id: string;
          tribe_id: string;
          project_id: string | null;
          title: string;
          details: string | null;
          status: string;
          assignee_id: string | null;
          created_by: string;
          due_on: string | null;
          created_at: string;
          updated_at: string;
          project_title: string | null;
          assignee_username: string | null;
          assignee_display_name: string | null;
          assignee_avatar_path: string | null;
          is_creator: boolean;
          is_assigned_to_viewer: boolean;
        };
        Relationships: [];
      };
    };
    Functions: {
      create_check_in: { Args: { p_check_in_date: string; p_note: string | null; p_visibility: string; p_items: Json }; Returns: string; };
      update_check_in: { Args: { p_check_in: string; p_check_in_date: string; p_note: string | null; p_visibility: string; p_items: Json }; Returns: string; };
      delete_check_in: { Args: { p_check_in: string }; Returns: boolean; };
      set_check_in_favorite: { Args: { p_check_in: string; p_favorite: boolean }; Returns: boolean; };
      set_check_in_reminder_settings: { Args: { p_enabled: boolean; p_first_reminder_time: string; p_second_reminder_time: string; p_timezone: string }; Returns: undefined; };
      my_check_in_activity: { Args: Record<string, never>; Returns: { day: string; check_in_count: number; item_count: number }[] };
      member_local_today: { Args: Record<string, never>; Returns: string };
      visible_check_in_ids: { Args: { p_ids: string[] }; Returns: { check_in_id: string }[] };
      set_check_in_friend_favorite: { Args: { p_friend: string; p_favorite: boolean }; Returns: boolean; };
      check_in_board: {
        Args: Record<string, never>;
        Returns: {
          person_id: string;
          username: string | null;
          display_name: string;
          avatar_path: string | null;
          is_self: boolean;
          is_favorite: boolean;
          checked_in_today: boolean;
          check_in_visible: boolean;
          check_in_id: string | null;
          check_in_date: string | null;
          check_in_visibility: string | null;
          note: string | null;
          items: Json | null;
        }[];
      };
      append_leaf_turn: {
        Args: {
          p_conversation_id: string | null;
          p_user_body: string;
          p_assistant_body: string;
          p_intent: string | null;
          p_cards: Json;
        };
        Returns: string;
      };
      can_manage_tribe: {
        Args: { tribe: string; member: string };
        Returns: boolean;
      };
      unread_tribe_ids: {
        Args: Record<string, never>;
        Returns: string[];
      };
      mark_tribe_seen: {
        Args: { p_tribe: string };
        Returns: undefined;
      };
      community_asset_manageable: {
        Args: { p_name: string };
        Returns: boolean;
      };
      community_gallery_object_tribe: {
        Args: { p_name: string };
        Returns: string | null;
      };
      community_gallery_object_visible: {
        Args: { p_name: string };
        Returns: boolean;
      };
      community_gallery_uploadable: {
        Args: { p_name: string };
        Returns: boolean;
      };
      community_requires_password: {
        Args: { tribe: string };
        Returns: boolean;
      };
      community_event_interest_valid: {
        Args: { p_interests: string[] };
        Returns: boolean;
      };
      normalize_event_phone: {
        Args: { p_phone: string };
        Returns: string;
      };
      register_for_community_event: {
        Args: {
          p_slug: string;
          p_full_name: string;
          p_phone: string;
          p_interests: string[];
        };
        Returns: { registration_id: string; seats_left: number }[];
      };
      record_community_event_view: {
        Args: { p_slug: string };
        Returns: undefined;
      };
      community_event_seats_left: {
        Args: { p_slug: string };
        Returns: number;
      };
      create_community: {
        Args: {
          p_name: string;
          p_slug: string;
          p_description: string;
          p_short_description: string;
          p_category: string;
          p_visibility: string;
          p_country: string;
          p_city: string;
          p_website_url: string;
          p_social_links: Json;
          p_password: string;
        };
        Returns: string;
      };
      delete_community: {
        Args: { p_tribe_id: string };
        Returns: undefined;
      };
      join_community_with_password: {
        Args: { p_tribe_id: string; p_password: string };
        Returns: undefined;
      };
      publish_post_to_global: {
        Args: { p_post_id: string };
        Returns: undefined;
      };
      remove_post_from_global: {
        Args: { p_post_id: string };
        Returns: undefined;
      };
      set_community_asset: {
        Args: { p_tribe_id: string; p_kind: string; p_path: string };
        Returns: undefined;
      };
      set_community_privacy: {
        Args: { p_tribe_id: string; p_visibility: string; p_password: string };
        Returns: undefined;
      };
      update_community_details: {
        Args: {
          p_tribe_id: string;
          p_name: string;
          p_slug: string;
          p_description: string;
          p_short_description: string;
          p_category: string;
          p_country: string;
          p_city: string;
          p_website_url: string;
          p_social_links: Json;
        };
        Returns: string;
      };
      complete_assessment_attempt: {
        Args: { p_attempt_id: string; p_responses: Json };
        Returns: undefined;
      };
      edit_assessment_answers: {
        Args: Record<string, never>;
        Returns: string;
      };
      retake_assessment: {
        Args: Record<string, never>;
        Returns: string;
      };
      save_assessment_progress: {
        Args: { p_attempt_id: string; p_responses: Json };
        Returns: undefined;
      };
      start_assessment_attempt: {
        Args: Record<string, never>;
        Returns: string;
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      viewer_birth_date: {
        Args: Record<string, never>;
        Returns: string | null;
      };
      profile_zodiac: {
        Args: { p_profile: string };
        Returns: string | null;
      };
      admin_set_profile_verification: {
        Args: { p_profile_id: string; p_verified: boolean };
        Returns: undefined;
      };
      admin_search_profiles: {
        Args: { p_query: string };
        Returns: {
          profile_id: string;
          username: string;
          display_name: string;
          is_verified: boolean;
        }[];
      };
      admin_issue_member_warning: { Args: { p_username: string; p_message: string }; Returns: undefined; };
      acknowledge_member_warning: { Args: { p_warning: string }; Returns: undefined; };
      admin_member_warnings: { Args: Record<string, never>; Returns: { id: string; recipient_username: string; recipient_display_name: string; message: string; created_at: string; acknowledged_at: string | null }[]; };
      admin_dashboard_metrics: {
        Args: Record<string, never>;
        Returns: {
          member_count: number;
          community_count: number;
          scheduled_event_count: number;
          open_report_count: number;
          feedback_count: number;
        }[];
      };
      admin_feedback: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          author_username: string;
          author_display_name: string;
          body: string;
          created_at: string;
        }[];
      };
      admin_reports: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          reporter_username: string;
          reporter_display_name: string;
          subject_type: string;
          subject_id: string;
          reason: string;
          details: string | null;
          status: string;
          created_at: string;
          reviewed_at: string | null;
        }[];
      };
      admin_set_report_status: {
        Args: { p_report: string; p_status: string };
        Returns: undefined;
      };
      admin_overview_metrics: {
        Args: Record<string, never>;
        Returns: {
          member_count: number;
          new_member_count_7d: number;
          new_member_count_30d: number;
          community_count: number;
          upcoming_event_count: number;
          upcoming_event_count_7d: number;
          post_count_7d: number;
          open_report_count: number;
          oldest_open_report_at: string | null;
          feedback_count: number;
          unreviewed_feedback_count: number;
          unacknowledged_warning_count: number;
          verified_profile_count: number;
        }[];
      };
      admin_report_status_counts: {
        Args: Record<string, never>;
        Returns: {
          open_count: number;
          reviewed_count: number;
          dismissed_count: number;
        }[];
      };
      admin_report_queue: {
        Args: { p_status?: string | null };
        Returns: {
          id: string;
          reporter_username: string;
          reporter_display_name: string;
          subject_type: string;
          subject_id: string;
          subject_label: string | null;
          subject_username: string | null;
          subject_slug: string | null;
          reason: string;
          details: string | null;
          status: string;
          created_at: string;
          reviewed_at: string | null;
        }[];
      };
      admin_directory: {
        Args: { p_query: string };
        Returns: {
          profile_id: string;
          username: string;
          display_name: string;
          is_verified: boolean;
          is_admin: boolean;
          is_suspended: boolean;
          suspended_at: string | null;
          city: string | null;
          country: string | null;
          joined_at: string;
          post_count: number;
          warning_count: number;
          open_report_count: number;
        }[];
      };
      admin_set_member_suspension: {
        Args: { p_profile_id: string; p_suspend: boolean; p_reason: string | null };
        Returns: undefined;
      };
      admin_delete_post: {
        Args: { p_post: string };
        Returns: { object_path: string }[];
      };
      admin_delete_post_comment: {
        Args: { p_comment: string };
        Returns: undefined;
      };
      admin_recent_posts: {
        Args: { p_limit?: number };
        Returns: {
          id: string;
          author_username: string;
          author_display_name: string;
          excerpt: string;
          comment_count: number;
          like_count: number;
          created_at: string;
        }[];
      };
      admin_recent_comments: {
        Args: { p_limit?: number };
        Returns: {
          id: string;
          post_id: string;
          post_excerpt: string;
          author_username: string;
          author_display_name: string;
          excerpt: string;
          created_at: string;
        }[];
      };
      admin_delete_community: {
        Args: { p_tribe: string };
        Returns: undefined;
      };
      admin_pending_sessions: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          title: string;
          format: string;
          activity_category: string;
          city: string | null;
          starts_at: string;
          duration_minutes: number;
          capacity: number;
          community_name: string | null;
          host_username: string | null;
          host_display_name: string | null;
          created_at: string;
        }[];
      };
      admin_review_session: {
        Args: { p_session_id: string; p_approve: boolean };
        Returns: undefined;
      };
      admin_community_directory: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          slug: string;
          name: string;
          visibility: string;
          owner_username: string;
          owner_display_name: string;
          member_count: number;
          post_count: number;
          created_at: string;
        }[];
      };
      admin_analytics: {
        Args: Record<string, never>;
        Returns: Json;
      };
      admin_warning_log: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          recipient_username: string;
          recipient_display_name: string;
          issued_by_username: string;
          issued_by_display_name: string;
          message: string;
          created_at: string;
          acknowledged_at: string | null;
        }[];
      };
      admin_action_log: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          actor_username: string;
          actor_display_name: string;
          action: string;
          target_type: string;
          target_label: string | null;
          detail: string | null;
          created_at: string;
        }[];
      };
      admin_feedback_inbox: {
        Args: { p_filter?: string };
        Returns: {
          id: string;
          author_username: string;
          author_display_name: string;
          body: string;
          created_at: string;
          reviewed_at: string | null;
        }[];
      };
      admin_set_feedback_reviewed: {
        Args: { p_feedback: string; p_reviewed: boolean };
        Returns: undefined;
      };
      admin_community_events: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          slug: string;
          title: string;
          title_ar: string | null;
          starts_at: string;
          timezone: string;
          location_name: string;
          location_name_ar: string | null;
          capacity: number;
          status: string;
          confirmed_count: number;
          cancelled_count: number;
          total_views: number;
          total_registrations: number;
          created_at: string;
        }[];
      };
      admin_community_event_registrations: {
        Args: { p_event_id: string };
        Returns: {
          id: string;
          full_name: string;
          phone: string;
          interests: string[];
          status: string;
          registered_at: string;
        }[];
      };
      admin_community_event_stats: {
        Args: { p_event_id: string };
        Returns: { day: string; views: number; registrations: number }[];
      };
      admin_update_community_event: {
        Args: { p_event_id: string; p_capacity: number; p_status: string };
        Returns: undefined;
      };
      admin_set_event_registration_status: {
        Args: { p_registration_id: string; p_status: string };
        Returns: undefined;
      };
      advance_connection_game: {
        Args: { p_game: string };
        Returns: Json;
      };
      cancel_connection_game: {
        Args: { p_game: string };
        Returns: undefined;
      };
      connection_game_invite_candidates: {
        Args: { p_game: string; p_query: string };
        Returns: {
          user_id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
        }[];
      };
      connection_game_my_games: {
        Args: Record<string, never>;
        Returns: {
          id: string;
          code: string;
          status: string;
          role: string;
          player_status: string;
          round_count: number;
          current_round: number;
          joined_count: number;
          host_display_name: string;
          host_username: string;
          host_avatar_path: string | null;
          created_at: string;
          updated_at: string;
        }[];
      };
      connection_game_state: {
        Args: { p_code: string };
        Returns: Json;
      };
      create_connection_game: {
        Args: { p_rounds?: number };
        Returns: Json;
      };
      invite_connection_game_player: {
        Args: { p_game: string; p_member: string };
        Returns: undefined;
      };
      join_connection_game: {
        Args: { p_code: string };
        Returns: Json;
      };
      leave_connection_game: {
        Args: { p_game: string };
        Returns: Json;
      };
      remove_connection_game_player: {
        Args: { p_game: string; p_member: string };
        Returns: Json;
      };
      respond_connection_game_invitation: {
        Args: { p_game: string; p_accept: boolean };
        Returns: Json;
      };
      restart_connection_game: {
        Args: { p_game: string };
        Returns: Json;
      };
      reveal_connection_game_round: {
        Args: { p_game: string };
        Returns: Json;
      };
      start_connection_game: {
        Args: { p_game: string; p_prompts: Json };
        Returns: Json;
      };
      submit_connection_game_answer: {
        Args: { p_game: string; p_round: number; p_answer: string };
        Returns: Json;
      };
      circle_id_from_object_path: {
        Args: { p_name: string };
        Returns: string | null;
      };
      circle_of_membership: {
        Args: { p_member: string };
        Returns: string | null;
      };
      circle_preview_by_token: {
        Args: { p_token: string };
        Returns: {
          id: string;
          name: string;
          description: string | null;
          color: string;
          icon: string;
          member_count: number;
        }[];
      };
      circle_share_token: {
        Args: { p_circle: string };
        Returns: string;
      };
      circle_streak: {
        Args: { p_circle: string };
        Returns: number;
      };
      is_circle_member: {
        Args: { p_circle: string; p_member: string };
        Returns: boolean;
      };
      join_circle_by_token: {
        Args: { p_token: string };
        Returns: string;
      };
      leave_circle: {
        Args: { p_circle: string };
        Returns: undefined;
      };
      platform_member_count: {
        Args: Record<string, never>;
        Returns: number;
      };
      remove_circle_member: {
        Args: { p_circle: string; p_member: string };
        Returns: undefined;
      };
      rotate_circle_share_token: {
        Args: { p_circle: string };
        Returns: string;
      };
      update_circle: {
        Args: {
          p_circle: string;
          p_name: string;
          p_description: string;
          p_color: string;
          p_icon: string;
        };
        Returns: undefined;
      };
      approve_tribe_membership: {
        Args: { p_tribe_id: string; p_user_id: string };
        Returns: undefined;
      };
      blocked_member_summaries: {
        Args: Record<string, never>;
        Returns: {
          user_id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          blocked_at: string;
        }[];
      };
      blocked_member_username: {
        Args: { p_user_id: string };
        Returns: string | null;
      };
      cancel_friend_request: {
        Args: { p_member: string };
        Returns: string;
      };
      can_post_to_tribe: {
        Args: { tribe: string; member: string };
        Returns: boolean;
      };
      create_circle: {
        Args: {
          p_name: string;
          p_description: string;
          p_color: string;
          p_icon: string;
          p_member_ids?: string[];
        };
        Returns: string;
      };
      create_meetup_request: {
        Args: {
          p_city: string;
          p_activity: string;
          p_days?: string[];
          p_times?: string[];
        };
        Returns: {
          request_id: string;
          interested_count: number;
          threshold_reached: boolean;
        }[];
      };
      create_notification: {
        Args: {
          p_recipient: string;
          p_actor: string;
          p_kind: string;
          p_subject_type?: string | null;
          p_subject_id?: string | null;
        };
        Returns: undefined;
      };
      delete_circle: {
        Args: { p_circle: string };
        Returns: undefined;
      };
      direct_conversation_can_send: {
        Args: { p_conversation: string };
        Returns: boolean;
      };
      is_direct_conversation_participant: {
        Args: { p_conversation: string };
        Returns: boolean;
      };
      mark_direct_conversation_read: {
        Args: { p_conversation: string };
        Returns: undefined;
      };
      start_direct_conversation: {
        Args: { p_member: string };
        Returns: string;
      };
      follower_count: {
        Args: { p_member: string };
        Returns: number;
      };
      following_count: {
        Args: { p_member: string };
        Returns: number;
      };
      friend_count: {
        Args: { p_member: string };
        Returns: number;
      };
      friendship_status: {
        Args: { p_viewer: string; p_member: string };
        Returns: string;
      };
      invite_tribe_member: {
        Args: { p_tribe_id: string; p_username: string };
        Returns: undefined;
      };
      irl_activity_waiting_counts: {
        Args: { p_city: string };
        Returns: {
          activity_category: string;
          waiting_count: number;
        }[];
      };
      irl_day_waiting_counts: {
        Args: { p_city: string; p_activity: string };
        Returns: {
          day: string;
          waiting_count: number;
        }[];
      };
      irl_discoverable_waiting_counts: {
        Args: { p_city: string };
        Returns: {
          activity_category: string;
          waiting_count: number;
        }[];
      };
      irl_line_matches: {
        Args: Record<string, never>;
        Returns: {
          member_id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          shared_areas: string[];
          shared_days: string[];
          shared_times: string[];
          waiting_since: string;
        }[];
      };
      irl_city_lines: {
        Args: { p_city?: string | null; p_activity?: string | null; p_limit?: number | null };
        Returns: {
          member_id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          city: string;
          activity_category: string;
          days: string[];
          times: string[];
          areas: string[];
          shared_interests: string[];
          friendship_status: string;
          updated_at: string;
          total_count: number;
        }[];
      };
      irl_feed_lines: {
        Args: Record<string, never>;
        Returns: {
          member_id: string;
          username: string;
          display_name: string;
          avatar_path: string | null;
          city: string;
          activity_category: string;
          days: string[];
          times: string[];
          areas: string[];
          shared_interests: string[];
          friendship_status: string;
          updated_at: string;
        }[];
      };
      is_following: {
        Args: { p_follower: string; p_following: string };
        Returns: boolean;
      };
      is_invited_to_tribe: {
        Args: { tribe: string; member: string };
        Returns: boolean;
      };
      join_cowork_session: {
        Args: { p_session_id: string };
        Returns: {
          joined_count: number;
          available_places: number;
          is_joined: boolean;
        }[];
      };
      leave_cowork_session: {
        Args: { p_session_id: string };
        Returns: {
          joined_count: number;
          available_places: number;
          is_joined: boolean;
        }[];
      };
      session_interest_count: {
        Args: { p_session_id: string };
        Returns: number;
      };
      session_participant_count: {
        Args: { session: string };
        Returns: number;
      };
      set_session_interest: {
        Args: { p_session_id: string; p_interested: boolean };
        Returns: {
          interested_count: number;
          is_interested: boolean;
        }[];
      };
      post_comment_count: {
        Args: { p_post_id: string };
        Returns: number;
      };
      post_is_bookmarked_by: {
        Args: { p_post_id: string; p_member: string };
        Returns: boolean;
      };
      post_is_liked_by: {
        Args: { p_post_id: string; p_member: string };
        Returns: boolean;
      };
      post_is_visible: {
        Args: { post: string };
        Returns: boolean;
      };
      post_like_count: {
        Args: { p_post_id: string };
        Returns: number;
      };
      set_post_like: {
        Args: { p_liked: boolean; p_post_id: string };
        Returns: {
          active: boolean;
          like_count: number;
        }[];
      };
      replace_post_images: {
        Args: { p_post: string; p_keep: string[]; p_new_paths: string[] };
        Returns: string[];
      };
      reject_tribe_membership: {
        Args: { p_tribe_id: string; p_user_id: string };
        Returns: undefined;
      };
      respond_friend_request: {
        Args: { p_member: string; p_accept: boolean };
        Returns: string;
      };
      respond_tribe_invitation: {
        Args: { p_tribe_id: string; p_accept: boolean };
        Returns: undefined;
      };
      remove_friend: {
        Args: { p_member: string };
        Returns: string;
      };
      remove_tribe_member: {
        Args: { p_tribe_id: string; p_user_id: string };
        Returns: undefined;
      };
      send_friend_request: {
        Args: { p_member: string };
        Returns: string;
      };
      set_profile_favorites: {
        Args: { p_kind: string; p_items: Json };
        Returns: number;
      };
      set_tribe_member_role: {
        Args: { p_tribe_id: string; p_user_id: string; p_role: string };
        Returns: undefined;
      };
      transfer_tribe_ownership: {
        Args: { p_tribe_id: string; p_new_owner_id: string };
        Returns: undefined;
      };
      tribe_last_message_at: {
        Args: { tribe: string };
        Returns: string | null;
      };
      tribe_message_count: {
        Args: { tribe: string };
        Returns: number;
      };
      tribe_viewable_by: {
        Args: { tribe: string; member: string };
        Returns: boolean;
      };
      tribe_visibility: {
        Args: { tribe: string };
        Returns: string | null;
      };
      username_available: {
        Args: { candidate: string };
        Returns: boolean;
      };
      withdraw_tribe_invitation: {
        Args: { p_tribe_id: string; p_user_id: string };
        Returns: undefined;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DefaultSchema = Database["public"];

export type Tables<
  TableName extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]),
> = (DefaultSchema["Tables"] & DefaultSchema["Views"])[TableName] extends {
  Row: infer Row;
}
  ? Row
  : never;

export type TablesInsert<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName] extends { Insert: infer Insert }
    ? Insert
    : never;

export type TablesUpdate<TableName extends keyof DefaultSchema["Tables"]> =
  DefaultSchema["Tables"][TableName] extends { Update: infer Update }
    ? Update
    : never;
