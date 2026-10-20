-- ===========================================================================
-- OPTIONAL — local development demo content. NOT run automatically.
-- ===========================================================================
-- `supabase db reset` seeds supabase/seed.sql (the skill catalogue) only.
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
  v_tribe_frontend uuid;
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
  set display_name = 'Demo Frontend Dev',
      bio = 'Frontend developer focused on design systems and accessibility. Demo record for local development.',
      primary_role = 'frontend_developer',
      experience_level = 'senior',
      interests = array['web_development', 'software_engineering', 'ui_ux_design'],
      collaboration_goals = array['pair_programming', 'code_review'],
      city = 'Cairo',
      country = 'EG',
      github_url = 'https://github.com/example',
      onboarding_completed_at = now(),
      updated_at = now()
  where id = v_owner;

  update public.profiles
  set display_name = 'Demo Backend Dev',
      bio = 'Backend engineer working on APIs, queues and Postgres. Demo record for local development.',
      primary_role = 'backend_developer',
      experience_level = 'mid',
      interests = array['software_engineering', 'cloud_computing', 'data_science'],
      collaboration_goals = array['study_group', 'build_together'],
      city = 'Alexandria',
      country = 'EG',
      onboarding_completed_at = now(),
      updated_at = now()
  where id = v_second;

  if v_member is not null then
    update public.profiles
    set display_name = 'Demo Product Designer',
        bio = 'Product designer interested in UX research and early-stage products. Demo record for local development.',
        primary_role = 'ui_ux_designer',
        experience_level = 'mid',
        interests = array['ui_ux_design', 'graphic_design', 'startups'],
        collaboration_goals = array['portfolio_feedback', 'networking'],
        city = 'Cairo',
        country = 'EG',
        onboarding_completed_at = now(),
        updated_at = now()
    where id = v_member;
  end if;

  insert into public.profile_skills (profile_id, skill_id)
  select v_owner, s.id from public.skills s
  where s.slug in ('react', 'next.js', 'typescript', 'accessibility', 'design-systems')
  on conflict do nothing;

  insert into public.profile_skills (profile_id, skill_id)
  select v_second, s.id from public.skills s
  where s.slug in ('node.js', 'postgresql', 'typescript', 'docker', 'rest-apis')
  on conflict do nothing;

  if v_member is not null then
    insert into public.profile_skills (profile_id, skill_id)
    select v_member, s.id from public.skills s
    where s.slug in ('figma', 'ux-research', 'prototyping', 'design-systems')
    on conflict do nothing;
  end if;

  -- Demo tribes -----------------------------------------------------------
  insert into public.tribes (slug, name, description, category, tags, visibility, owner_id)
  values (
    'demo-nextjs-builders',
    'Demo — Next.js Builders',
    'Local demo tribe: App Router patterns, server components, caching and deployment discussions. Created by seed.demo.sql for local development only.',
    'frontend',
    array['next.js', 'react', 'typescript'],
    'public',
    v_owner
  )
  on conflict (slug) do nothing
  returning id into v_tribe;

  -- Remembered for the demo posts further down: a post can be attributed to a
  -- tribe its author belongs to.
  v_tribe_frontend := v_tribe;
  if v_tribe_frontend is null then
    select id into v_tribe_frontend from public.tribes where slug = 'demo-nextjs-builders';
  end if;

  if v_tribe is not null then
    insert into public.tribe_memberships (tribe_id, user_id, role, status)
    values (v_tribe, v_second, 'member', 'active')
    on conflict do nothing;
  end if;

  insert into public.tribes (slug, name, description, category, tags, visibility, owner_id)
  values (
    'demo-backend-builders',
    'Demo — Backend & Data',
    'Local demo tribe: API design, Postgres, queues and observability. Created by seed.demo.sql for local development only.',
    'backend',
    array['node.js', 'postgresql', 'docker'],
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

  -- Demo cowork sessions ---------------------------------------------------
  insert into public.cowork_sessions
    (host_id, title, description, starts_at, duration_minutes, format, location_text, capacity, topic_tags)
  values (
    v_owner,
    'Demo — Frontend coworking session',
    'Local demo session: pair on components, review pull requests and share what you are building this week.',
    now() + interval '2 days',
    90,
    'online',
    null,
    6,
    array['react', 'tailwind-css']
  );

  insert into public.cowork_sessions
    (host_id, title, description, starts_at, duration_minutes, format, location_text, capacity, topic_tags)
  values (
    v_second,
    'Demo — Postgres study group',
    'Local demo session: read query plans together and discuss indexing strategies for real workloads.',
    now() + interval '3 days',
    60,
    'online',
    null,
    8,
    array['postgresql', 'data-modelling']
  );

  insert into public.cowork_sessions
    (host_id, title, description, starts_at, duration_minutes, format, location_text, capacity, topic_tags)
  values (
    v_owner,
    'Demo — Coworking afternoon (public venue)',
    'Local demo session: bring your own project and work alongside other builders. Meet at a public venue, not a private address.',
    now() + interval '5 days',
    180,
    'in_person',
    'Cairo — a public co-working space in the city centre (exact venue shared with participants)',
    10,
    array['developer-experience', 'community-building']
  );

  -- Demo feed posts --------------------------------------------------------
  -- Guarded so re-running this file does not pile up duplicate posts. The
  -- variety is deliberate: the feed has to prove it behaves with a short post,
  -- a collapsed long one, a clickable link, topics, and a tribe attribution.
  if not exists (select 1 from public.posts where author_id = v_owner) then
    insert into public.posts (author_id, content, topic_tags, tribe_id)
    values (
      v_owner,
      E'Rewriting our design-system tokens this week. The interesting part is not the colours — it is that a token rename is a migration for every screen in the product.\n\nWhat is your rule for when a component earns its own token?',
      array['next.js', 'typescript', 'accessibility'],
      v_tribe_frontend
    );

    insert into public.posts (author_id, content, topic_tags)
    values (
      v_second,
      E'Spent the morning on a query that looked innocent and was doing a sequential scan over 4 million rows. EXPLAIN first, index later — every single time.\n\nWrote the plan up here for anyone who wants to compare notes: https://www.postgresql.org/docs/current/using-explain.html',
      array['postgresql', 'data-modelling']
    );

    insert into public.posts (author_id, content, topic_tags)
    values (
      v_second,
      E'Stuck on something that should be simple: a background job that talks to a third-party API intermittently returns 429, and our current retry logic makes the problem worse instead of better. We retry immediately, three times, and then fail loudly into an alert nobody reads before 10am.

What we tried so far: exponential backoff with jitter (better, but not fixed), a queue so a single busy tenant cannot starve the others, and a circuit breaker that trips after twenty consecutive failures. The circuit breaker helps the API but hurts that tenant, and the alert fires for them either way.

What I actually want is advice from somebody who has run this at a scale where the API is not your own: do you retry at the job level or at the request level? Do you cap the retry budget across the whole tenant instead of per job? And how do you make the alert say something a human can act on at 9am rather than paging somebody at 3am for a tenant that is already being rate-limited anyway?

Context in case it changes the answer: Node.js, Postgres, one worker pool per region, and the third party publishes a per-minute quota rather than a per-day one.',
      array['node.js', 'rest-apis', 'background-jobs']
    );

    if v_member is not null then
      insert into public.posts (author_id, content, topic_tags)
      values (
        v_member,
        E'Ran five user interviews this week for an onboarding flow we all agreed was "obviously fine". Four of the five could not tell me what the product was for after the first screen.\n\nCheapest research I have ever paid for.',
        array['ux-research', 'product-discovery']
      );
    end if;
  end if;

  raise notice 'seed.demo.sql: demo content created.';
end
$$;
