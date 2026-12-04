-- 0073_session_schedule_guard_fix.sql
--
-- `enforce_cowork_session_schedule()` fired on EVERY update of
-- `cowork_sessions`, including updates that never touched `starts_at` or
-- `status`. That made deleting a community fail: `cowork_sessions.community_id`
-- is `on delete set null`, so removing the tribe row detaches its events with
-- an UPDATE — and any *past* scheduled event tripped
-- `COWORK_SESSION_START_IN_PAST`, aborting the whole deletion.
--
-- The schedule rule is about scheduling, so it now applies only when the
-- columns it guards actually change: on INSERT always (OLD is the null
-- record, so both comparisons are distinct), on UPDATE only when `starts_at`
-- or `status` moved. Detaching, renaming or re-categorising an event — past or
-- future — can no longer resurrect the schedule check.

create or replace function public.enforce_cowork_session_schedule()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.status = 'scheduled'
     and (
       new.starts_at is distinct from old.starts_at
       or new.status is distinct from old.status
     ) then
    if new.starts_at <= now() then
      raise exception 'COWORK_SESSION_START_IN_PAST' using errcode = '23514';
    end if;
    if new.starts_at > now() + interval '365 days' then
      raise exception 'COWORK_SESSION_TOO_FAR_AHEAD' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

comment on function public.enforce_cowork_session_schedule() is
  'Rejects a session scheduled in the past or beyond a year — but only when starts_at or status actually changes, so unrelated updates (including the on-delete-set-null detach when a community is removed) cannot trip it.';
