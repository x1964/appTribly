import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseBrowserClient } from "./client";
import type {
  DbHangout,
  DbProfile,
  DbSquad,
  DbSquadMemberDirectory,
  DbSquadMessage,
} from "./types";

export async function getAuthUser(client: SupabaseClient) {
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error) throw error;
  return user;
}

async function ensureProfile(
  client: SupabaseClient,
  user: NonNullable<Awaited<ReturnType<typeof getAuthUser>>>,
) {
  const { data: existing, error: selectError } = await client
    .from("profiles")
    .select("id")
    .eq("id", user.id)
    .maybeSingle();

  if (selectError) throw selectError;
  if (existing) return;

  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const { error } = await client.from("profiles").upsert(
    {
      id: user.id,
      full_name:
        (meta.full_name as string) || (meta.name as string) || user.email || "",
      city: (meta.city as string) ?? "",
      interests: Array.isArray(meta.interests) ? meta.interests : [],
      contact:
        (meta.contact as string) || user.email || user.phone || "",
    },
    { onConflict: "id" },
  );

  if (error) throw error;
}

export async function fetchSquads(client = getSupabaseBrowserClient()) {
  if (!client) return null;

  const { data, error } = await client
    .from("squad_summaries")
    .select("*")
    .order("match_score", { ascending: false });

  if (error) throw error;
  return (data ?? []) as DbSquad[];
}

export async function fetchHangouts(client = getSupabaseBrowserClient()) {
  if (!client) return null;

  const { data, error } = await client
    .from("hangout_summaries")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as DbHangout[];
}

export async function fetchProfile(client = getSupabaseBrowserClient()) {
  if (!client) return null;

  const user = await getAuthUser(client);
  if (!user) return null;

  const { data, error } = await client
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as DbProfile | null;
}

export async function fetchMembershipSquadIds(
  client = getSupabaseBrowserClient(),
) {
  if (!client) return null;

  const user = await getAuthUser(client);
  if (!user) return null;

  const { data, error } = await client
    .from("squad_members")
    .select("squad_id")
    .eq("user_id", user.id);

  if (error) throw error;
  return (data ?? []).map((row) => row.squad_id as string);
}

export async function fetchMyHangoutIds(client = getSupabaseBrowserClient()) {
  if (!client) return null;

  const user = await getAuthUser(client);
  if (!user) return null;

  const { data, error } = await client
    .from("hangout_attendees")
    .select("hangout_id")
    .eq("user_id", user.id);

  if (error) throw error;
  return (data ?? []).map((row) => row.hangout_id as string);
}

export async function joinSquad(
  squadId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const { error } = await client.from("squad_members").upsert(
    {
      squad_id: squadId,
      user_id: user.id,
      role: "member",
    },
    { onConflict: "squad_id,user_id" },
  );

  if (error) throw error;
}

export async function leaveSquad(
  squadId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");

  const { error } = await client
    .from("squad_members")
    .delete()
    .eq("squad_id", squadId)
    .eq("user_id", user.id);

  if (error) throw error;
}

export async function toggleHangoutRsvp(
  hangoutId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const { data: existing, error: existingError } = await client
    .from("hangout_attendees")
    .select("hangout_id")
    .eq("hangout_id", hangoutId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (existingError) throw existingError;

  if (existing) {
    const { error } = await client
      .from("hangout_attendees")
      .delete()
      .eq("hangout_id", hangoutId)
      .eq("user_id", user.id);
    if (error) throw error;
    return false;
  }

  const { error } = await client.from("hangout_attendees").insert({
    hangout_id: hangoutId,
    user_id: user.id,
  });
  if (error) throw error;
  return true;
}

export async function joinSquadWithPassword(
  squadId: string,
  password: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const { data, error } = await client.rpc("join_squad_with_password", {
    p_squad_id: squadId,
    p_password: password,
  });

  if (error) throw error;
  if (!data) throw new Error("الباسورد غلط — جرب تاني");
}

export async function setSquadPassword(
  squadId: string,
  password: string | null,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");

  const { error } = await client.rpc("set_squad_password", {
    p_squad_id: squadId,
    p_password: password,
  });

  if (error) throw error;
}

export async function createSquad(
  input: {
    name: string;
    city: string;
    tags: string[];
    description?: string;
    password?: string;
  },
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const { data, error } = await client
    .from("squads")
    .insert({
      name: input.name,
      city: input.city,
      tags: input.tags,
      description: input.description ?? "",
      match_score: 88,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) throw error;

  const { error: memberError } = await client.from("squad_members").upsert(
    {
      squad_id: data.id,
      user_id: user.id,
      role: "owner",
    },
    { onConflict: "squad_id,user_id" },
  );

  if (memberError) throw memberError;

  if (input.password && input.password.trim().length >= 4) {
    const { error: passwordError } = await client.rpc("set_squad_password", {
      p_squad_id: data.id,
      p_password: input.password.trim(),
    });
    if (passwordError) throw passwordError;
  }

  return {
    ...(data as Omit<DbSquad, "member_count" | "vouch_count" | "is_private">),
    is_private: Boolean(input.password && input.password.trim().length >= 4),
    member_count: 1,
    vouch_count: 0,
  } as DbSquad;
}

export async function createHangout(
  input: {
    title: string;
    activity: string;
    city: string;
    place: string;
    tags?: string[];
    costEstimate?: string;
    squadId?: string | null;
    startsAt?: string | null;
  },
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const { data, error } = await client
    .from("hangouts")
    .insert({
      title: input.title,
      activity: input.activity,
      city: input.city,
      tags: input.tags ?? [input.activity],
      place: input.place,
      cost_estimate: input.costEstimate ?? "",
      capacity: 8,
      squad_id: input.squadId ?? null,
      starts_at: input.startsAt ?? null,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) throw error;

  return {
    ...(data as Omit<DbHangout, "attendee_count">),
    attendee_count: 0,
  } as DbHangout;
}

export async function fetchSquadById(
  squadId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) return null;

  const { data, error } = await client
    .from("squad_summaries")
    .select("*")
    .eq("id", squadId)
    .maybeSingle();

  if (error) throw error;
  return (data ?? null) as DbSquad | null;
}

export async function fetchSquadHangouts(
  squadId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) return null;

  const { data, error } = await client
    .from("hangout_summaries")
    .select("*")
    .eq("squad_id", squadId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data ?? []) as DbHangout[];
}

export async function fetchSquadMessages(
  squadId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) return null;

  const { data, error } = await client
    .from("squad_messages")
    .select("*")
    .eq("squad_id", squadId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) throw error;
  return (data ?? []) as DbSquadMessage[];
}

export async function uploadSquadImage(
  squadId: string,
  file: File,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const ext = file.name.split(".").pop()?.toLowerCase() || "jpg";
  const path = `${squadId}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await client.storage
    .from("squad-media")
    .upload(path, file, { cacheControl: "3600", upsert: false });

  if (uploadError) throw uploadError;

  const {
    data: { publicUrl },
  } = client.storage.from("squad-media").getPublicUrl(path);

  return publicUrl;
}

export async function sendSquadMessage(
  squadId: string,
  body: string,
  imageUrl?: string | null,
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");
  await ensureProfile(client, user);

  const trimmed = body.trim();
  if (!trimmed && !imageUrl) throw new Error("اكتب رسالة أو ضيف صورة");

  const { data, error } = await client
    .from("squad_messages")
    .insert({
      squad_id: squadId,
      sender_id: user.id,
      body: trimmed,
      image_url: imageUrl ?? null,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data as DbSquadMessage;
}

export function subscribeSquadMessages(
  squadId: string,
  onMessage: (message: DbSquadMessage) => void,
  client = getSupabaseBrowserClient(),
) {
  if (!client) return () => {};

  const channel = client
    .channel(`squad-messages:${squadId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "squad_messages",
        filter: `squad_id=eq.${squadId}`,
      },
      (payload) => {
        onMessage(payload.new as DbSquadMessage);
      },
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}

export async function fetchSquadMembers(
  squadId: string,
  client = getSupabaseBrowserClient(),
) {
  if (!client) return null;

  const { data, error } = await client
    .from("squad_member_directory")
    .select("*")
    .eq("squad_id", squadId)
    .order("joined_at", { ascending: true });

  if (error) throw error;
  return (data ?? []) as DbSquadMemberDirectory[];
}

export async function updateProfile(
  input: {
    fullName: string;
    city: string;
    interests: string[];
  },
  client = getSupabaseBrowserClient(),
) {
  if (!client) throw new Error("Supabase is not configured");

  const user = await getAuthUser(client);
  if (!user) throw new Error("سجّل دخولك الأول");

  const { error } = await client
    .from("profiles")
    .update({
      full_name: input.fullName.trim(),
      city: input.city,
      interests: input.interests,
    })
    .eq("id", user.id);

  if (error) throw error;
}
