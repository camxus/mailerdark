-- Run after Prisma has created the resend_accounts table.
-- RLS on with no policies: the table holds API keys, so it is only reachable
-- through the app's server routes (Prisma), never with the browser's anon key.
alter table public.resend_accounts enable row level security;
