-- =============================================================================
-- Listen Together — scheduled lifecycle cleanup
-- =============================================================================
-- Runs public.cleanup_rooms() every 5 minutes with pg_cron (free on all
-- Supabase plans). If this reports that pg_cron is unavailable, enable it under
-- Database → Extensions and run this file again.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron is not available: enable it under Database → Extensions, then re-run this migration.';
    return;
  end if;

  begin
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('listen-together-cleanup', '*/5 * * * *', 'select public.cleanup_rooms();');
  exception when others then
    raise notice 'Could not schedule cleanup with pg_cron (%). Enable pg_cron, then re-run this migration.', sqlerrm;
  end;
end $$;
