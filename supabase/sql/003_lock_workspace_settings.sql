-- For databases that already ran 001_init.sql: stop workspace members reading
-- API keys directly through Supabase. Safe to run more than once.
alter table public.workspace_settings enable row level security;
drop policy if exists "workspace_settings_rw" on public.workspace_settings;
