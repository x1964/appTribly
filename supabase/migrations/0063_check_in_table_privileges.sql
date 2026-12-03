-- ===========================================================================
-- 0063 — Table privileges for the Check-in tables
-- ===========================================================================
-- 0054 created the check-in tables, their policies and their RPCs but never
-- granted the `authenticated` role table privileges — the same gap 0003 closed
-- for the original schema. On a hosted project without Supabase's default
-- privileges every signed-in member gets `permission denied for table
-- check_ins` and the whole feature reads as empty.
--
-- The grants are deliberately `select` only: every write goes through a
-- `security definer` function (create/update/delete check-in, favorite,
-- reminder settings, reminder dispatcher) that re-derives the caller from
-- auth.uid(). The RLS policies from 0054 decide which rows a select may see;
-- these grants only decide whether the role may touch the table at all.

grant select on public.check_ins to authenticated;
grant select on public.check_in_items to authenticated;
grant select on public.check_in_favorites to authenticated;
grant select on public.check_in_reminder_settings to authenticated;
grant select on public.check_in_reminder_deliveries to authenticated;
