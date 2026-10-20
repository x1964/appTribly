-- ===========================================================================
-- 0014 — Profile identity: occupation, birthday, gender, country
-- ===========================================================================
--
-- Why this migration exists
-- -------------------------
-- The account editor (/account/edit) collects four facts a member's profile has
-- never stored: what they do (`occupation`), when they were born
-- (`birth_date`), their gender (`gender`) and the country they are in
-- (`country`). They are the fields the design reference asks for, and the public
-- profile reads three of them back: occupation, country, and the zodiac sign
-- derived from the birth date.
--
-- Four things are deliberate
-- --------------------------
--   * `birth_date` is a real `date`, not a string. The editor's own Zod rule is
--     what refuses a date in the future (a CHECK constraint cannot: `current_date`
--     is not immutable, so Postgres rejects it inside a check). A member could
--     therefore store a future date through a hand-written PostgREST request —
--     their own row, on their own profile — and the interface simply would not
--     make that claim about them. There is no range constraint either: a fixed
--     lower bound would be a product statement about how old a member may be.
--   * The **public profile never shows the raw birth date.** It shows the zodiac
--     sign, which is a decoration derived in TypeScript (`zodiacFor` in
--     `src/features/profiles/rules.ts`) — the same function the editor's live
--     preview uses, so a boundary day cannot read two ways. A birthday is
--     personal data the reference does not put on the card, so `v_profile_detail`
--     carries `birth_date` for the member's own editor and the card maps it
--     through that one function.
--   * `country` stores an **ISO 3166-1 alpha-2 code** (uppercase), never a
--     display name. The name is presentation and changes; a code is stable and
--     is what `src/lib/countries.ts` renders. The check below is the format, not
--     the membership of the list — the list is data, and a code the interface
--     does not yet offer is still a real country.
--   * `gender` mirrors `ACCOUNT_GENDERS` in `src/lib/constants.ts`, and
--     "Prefer not to say" is a **stored answer** rather than an empty value. A
--     member who picks it is never asked again; null means the question has not
--     been answered yet, which is a different fact.
--
-- It is strictly additive: four nullable columns, four check constraints and one
-- replaced view. No policy, privilege or grant changes — a member already has
-- `select, insert, update` on their own `profiles` row (0003) and RLS already
-- scopes it, so a new column needs no new rule.
--
-- No index is added. Nothing filters or orders by any of these columns yet
-- (`country` is displayed, never searched), and an index the planner has no
-- query for is a cost with no benefit. If discovery ever filters by country, the
-- index ships with that query.
--
-- Apply with:
--
--   supabase db push            # or the SQL editor, in order, after 0013
--
-- `add column if not exists` and the guarded `add constraint` blocks make this
-- file safe to re-run on a database where a script stopped part-way.
-- ===========================================================================


-- ---------------------------------------------------------------------------
-- 1. The columns
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists occupation text,
  add column if not exists birth_date date,
  add column if not exists gender text,
  add column if not exists country text;

comment on column public.profiles.occupation is
  'What the member does, e.g. "Backend developer". Shown beside their name on the profile; mirrors ACCOUNT_OCCUPATION_MAX (80) in src/features/profiles/rules.ts.';
comment on column public.profiles.birth_date is
  'The member''s date of birth. Read by their own editor and reduced to a zodiac sign by zodiacFor() before anything public is drawn; the raw date is never rendered on a profile.';
comment on column public.profiles.gender is
  'Mirrors ACCOUNT_GENDERS in src/lib/constants.ts. NULL means the question is unanswered; ''prefer_not_to_say'' is a stored answer, not the absence of one.';
comment on column public.profiles.country is
  'ISO 3166-1 alpha-2 country code, uppercase, or NULL. The display name lives in src/lib/countries.ts; a name is presentation and a code is stable.';


-- ---------------------------------------------------------------------------
-- 2. The rules
-- ---------------------------------------------------------------------------
-- Guarded because `add constraint` has no `if not exists`. Each check names the
-- table it belongs to as well, so a constraint of the same name on another table
-- cannot make this one be skipped.

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_occupation_length'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_occupation_length
      check (occupation is null or char_length(occupation) between 1 and 80);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_gender_valid'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_gender_valid
      check (gender is null or gender in ('male', 'female', 'prefer_not_to_say'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'profiles_country_valid'
      and conrelid = 'public.profiles'::regclass
  ) then
    alter table public.profiles
      add constraint profiles_country_valid
      check (country is null or country ~ '^[A-Z]{2}$');
  end if;
end $$;


-- ---------------------------------------------------------------------------
-- 3. Read model
-- ---------------------------------------------------------------------------
--
-- The three columns the profile card and the member's own editor need are
-- appended to the end of `v_profile_detail`. A `create or replace view` may only
-- append: inserting a column earlier in the list is refused at apply time with
-- `42P16: cannot change name of view column ...`. Replacing the view preserves
-- its privileges, so the grants from 0001/0003 still hold.

create or replace view public.v_profile_detail
with (security_invoker = true)
as
select
  p.id,
  p.username,
  p.display_name,
  p.bio,
  p.primary_role,
  p.experience_level,
  p.interests,
  p.collaboration_goals,
  p.city,
  p.portfolio_url,
  p.github_url,
  p.profile_visibility,
  p.onboarding_completed_at,
  p.created_at,
  p.updated_at,
  coalesce(sk.ids, '{}') as skill_ids,
  coalesce(sk.slugs, '{}') as skill_slugs,
  coalesce(sk.names, '{}') as skill_names,
  p.avatar_path,
  public.is_following(auth.uid(), p.id) as is_followed_by_viewer,
  public.follower_count(p.id) as follower_count,
  public.following_count(p.id) as following_count,
  public.friendship_status(auth.uid(), p.id) as friendship_status,
  public.friend_count(p.id) as friend_count,
  p.occupation,
  p.country,
  p.birth_date
from public.profiles p
left join lateral (
  select
    array_agg(s.id order by s.name) as ids,
    array_agg(s.slug order by s.name) as slugs,
    array_agg(s.name order by s.name) as names
  from public.profile_skills ps
  join public.skills s on s.id = ps.skill_id
  where ps.profile_id = p.id
) sk on true;

comment on view public.v_profile_detail is
  'Profile page and editor read model. skill_ids is what the skill picker pre-selects; visibility is decided by RLS on public.profiles; the follow and friendship columns describe the viewer''s own relationship to the profile, taken from auth.uid(). occupation, country and birth_date (0014) back the account editor and the identity line; birth_date is reduced to a zodiac sign before it is drawn, never rendered raw.';
