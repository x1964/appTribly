-- ===========================================================================
-- OPTIONAL -- local development demo content. NOT run automatically.
-- ===========================================================================
-- `supabase db reset` seeds supabase/seed.sql (nothing, since 0031 retired the
-- tag catalogue it used to hold) only.
--
-- Run this file manually against your *local* database when you want something
-- to click through:
--
--   supabase db reset
--   psql "$(supabase status -o env | grep DB_URL | cut -d= -f2 | tr -d '\"')" \
--        -f supabase/seed.demo.sql
--
--   (or paste it into the Supabase Studio SQL editor of your local stack)
--
-- REQUIREMENTS
--   * At least two real accounts must already exist (sign up through the app
--     or Studio -> Authentication -> Add user) so that the demo tribes and
--     sessions have real owners. This file never creates users or identities.
--   * Everything below is clearly labelled demo content for local use. Never
--     run it against a production project.
-- ===========================================================================

do $$
declare
  v_owner uuid;
  v_member uuid;
  v_second uuid;
  v_tribe uuid;
  v_tribe_photo uuid;
begin
  select id into v_owner from public.profiles order by created_at limit 1;
  select id into v_second from public.profiles order by created_at offset 1 limit 1;
  select id into v_member from public.profiles order by created_at offset 2 limit 1;

  if v_owner is null or v_second is null then
    raise notice 'seed.demo.sql: needs at least two profiles; sign up first. Skipping.';
    return;
  end if;

  -- Profiles: fill in the onboarding fields so discovery has something to show.
  update public.profiles
  set display_name = 'Demo Photographer',
      bio = 'Shoots film on weekends and develops at home. Demo record for local development.',
      interests = array['photography', 'film_photography', 'hiking'],
      collaboration_goals = array['attend_activities', 'share_experiences'],
      city = 'Cairo',
      country = 'EG',
      occupation = 'Photographer',
      onboarding_completed_at = now(),
      updated_at = now()
  where id = v_owner;

  update public.profiles
  set display_name = 'Demo Reader',
      bio = 'Reads two books a month and would happily argue about both. Demo record for local development.',
      interests = array['reading', 'book_clubs', 'coffee'],
      collaboration_goals = array['book_club', 'meet_people'],
      city = 'Alexandria',
      country = 'EG',
      occupation = 'Librarian',
      onboarding_completed_at = now(),
      updated_at = now()
  where id = v_second;

  if v_member is not null then
    update public.profiles
    set display_name = 'Demo Cook',
        bio = 'Bakes bread badly and cooks everything else well. Demo record for local development.',
        interests = array['cooking', 'baking', 'restaurants_food'],
        collaboration_goals = array['learn_together', 'explore_hobby'],
        city = 'Cairo',
        country = 'EG',
        occupation = 'Chef',
        onboarding_completed_at = now(),
        updated_at = now()
    where id = v_member;
  end if;

  -- Demo communities -------------------------------------------------------
  insert into public.tribes (slug, name, description, category, visibility, owner_id)
  values (
    'demo-film-photography',
    'Demo -- Film Photography Walks',
    'Local demo community: monthly walks with a roll of film each, then a shared contact sheet. Created by seed.demo.sql for local development only.',
    'photography',
    'public',
    v_owner
  )
  on conflict (slug) do nothing
  returning id into v_tribe;

  -- Remembered for the demo posts further down: a post can be attributed to a
  -- community its author belongs to.
  v_tribe_photo := v_tribe;
  if v_tribe_photo is null then
    select id into v_tribe_photo from public.tribes where slug = 'demo-film-photography';
  end if;

  if v_tribe is not null then
    insert into public.tribe_memberships (tribe_id, user_id, role, status)
    values (v_tribe, v_second, 'member', 'active')
    on conflict do nothing;
  end if;

  insert into public.tribes (slug, name, description, category, visibility, owner_id)
  values (
    'demo-sunday-readers',
    'Demo -- Sunday Readers',
    'Local demo community: one book a month, one long table, no assigned roles. Created by seed.demo.sql for local development only.',
    'books',
    'public',
    v_second
  )
  on conflict (slug) do nothing
  returning id into v_tribe;

  if v_tribe is not null then
    insert into public.tribe_memberships (tribe_id, user_id, role, status)
    values (v_tribe, v_owner, 'member', 'active')
    on conflict do nothing;
  end if;

  -- Demo meetups -----------------------------------------------------------
  insert into public.cowork_sessions
    (host_id, title, description, starts_at, duration_minutes, format, location_text, capacity, activity_category, city, status)
  values (
    v_owner,
    'Demo -- Golden hour photo walk',
    'Local demo meetup: meet by the water, shoot until the light goes, then compare contact sheets over coffee.',
    now() + interval '2 days',
    90,
    'in_person',
    'Alexandria -- Stanley bridge, public entrance',
    6,
    'creative',
    'Alexandria',
    'scheduled'
  );

  insert into public.cowork_sessions
    (host_id, title, description, starts_at, duration_minutes, format, location_text, capacity, activity_category, city, status)
  values (
    v_second,
    'Demo -- Sunday reading table',
    'Local demo meetup: bring whatever you are reading, read for an hour in company, then talk about it.',
    now() + interval '3 days',
    60,
    'in_person',
    'Cairo -- a public cafe in Zamalek (exact table shared with participants)',
    8,
    'reading',
    'Cairo',
    'scheduled'
  );

  insert into public.cowork_sessions
    (host_id, title, description, starts_at, duration_minutes, format, location_text, capacity, activity_category, city, status)
  values (
    v_owner,
    'Demo -- Board games night',
    'Local demo meetup: light games, shared table, beginners welcome. Bring a game if you have one.',
    now() + interval '5 days',
    180,
    'in_person',
    'Alexandria -- a public community space in Smouha',
    10,
    'games',
    'Alexandria',
    'scheduled'
  );

  -- Demo feed posts --------------------------------------------------------
  -- Guarded so re-running this file does not pile up duplicate posts. The
  -- variety is deliberate: the feed has to prove it behaves with a short post,
  -- a collapsed long one, a clickable link and a community attribution.
  if not exists (select 1 from public.posts where author_id = v_owner) then
    insert into public.posts (author_id, content, tribe_id)
    values (
      v_owner,
      E'Shot a whole roll at 400 ISO by mistake and the grain turned out to be the best thing about it.\n\nAnyone else develop their own black and white? Looking for a starting point that is not a shopping list.',
      v_tribe_photo
    );

    insert into public.posts (author_id, content)
    values (
      v_second,
      E'Finished a novel last night that I had been avoiding for years because everyone told me it was important. It was not important. It was just very good, which is a different thing and a better one.\n\nWhat is a book you put off for no good reason?'
    );

    insert into public.posts (author_id, content)
    values (
      v_second,
      E'A reading habit that finally worked for me: I stopped reading in the living room. Same book, same chair, different room, and the phone stays in the other one.

It sounds too small to matter and it took me two years to try it, so here it is in case it saves somebody those two years: the room is doing more work than the willpower. When I read where the television lives, I read four pages and check the time. When I read in a room with nothing in it but a chair and a lamp, an hour disappears without me noticing.

The other half of it was giving myself permission to abandon a book at page fifty. I used to finish everything out of some vague sense of obligation to a stranger who will never know. Now the fifty pages are a test, not a promise, and the pile of books I actually finish is shorter but the reading is better.

Context in case it changes the answer: small flat, no spare room, the chair is next to a window and the lamp is the only light after dark. If you have made a habit stick in a space that was not designed for it, I would like to hear how.',
      null
    );

    if v_member is not null then
      insert into public.posts (author_id, content)
      values (
        v_member,
        E'Baked the same loaf six times this month and only now realised the variable I was not controlling was the weather.\n\nCheapest hobby I have ever had, and the only one I can eat.',
        null
      );
    end if;
  end if;

  raise notice 'seed.demo.sql: demo content created.';
end
$$;
