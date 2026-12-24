-- Alternative Resend accounts. Creates what prisma/schema.prisma describes and
-- locks the table down. Safe to run more than once, and after `prisma db push`.
create table if not exists public.resend_accounts (
  id             text not null,
  workspace_id   text not null,
  name           text not null,
  api_key        text not null,
  webhook_secret text,
  created_at     timestamp(3) not null default current_timestamp,
  constraint resend_accounts_pkey primary key (id),
  constraint resend_accounts_workspace_id_fkey foreign key (workspace_id)
    references public.workspaces (id) on delete cascade on update cascade
);

create unique index if not exists resend_accounts_workspace_id_name_key
  on public.resend_accounts (workspace_id, name);

alter table public.sending_domains add column if not exists resend_account_id text;

alter table public.sending_domains drop constraint if exists sending_domains_resend_account_id_fkey;
alter table public.sending_domains add constraint sending_domains_resend_account_id_fkey
  foreign key (resend_account_id) references public.resend_accounts (id)
  on delete no action on update cascade;

-- RLS on with no policies: the table holds API keys, so it is only reachable
-- through the app's server routes (Prisma), never with the browser's anon key.
alter table public.resend_accounts enable row level security;
