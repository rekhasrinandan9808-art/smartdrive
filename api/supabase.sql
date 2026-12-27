-- Run once in the Supabase SQL editor.
create table if not exists docs (kind text, id text, body jsonb not null, primary key (kind, id));
alter table docs enable row level security;  -- no policies: only the server's service key can read or write
grant select, insert, update, delete on table public.docs to service_role;  -- lets the server's secret key use the table
revoke all on table public.docs from anon, authenticated;  -- app users can never read the table directly
