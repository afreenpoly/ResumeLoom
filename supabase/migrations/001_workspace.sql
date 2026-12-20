create table public.workspaces (
 owner uuid primary key references auth.users(id) on delete cascade,
 revision bigint not null check (revision > 0),
 body jsonb not null check (jsonb_typeof(body)='object' and body->>'version'='2' and octet_length(body::text)<8000000),
 updated_at timestamptz not null default now()
);
alter table public.workspaces enable row level security;
revoke all on public.workspaces from public,anon;
grant select,insert,update,delete on public.workspaces to authenticated;
create policy workspace_owner on public.workspaces for all to authenticated
using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create function public.workspace_revision() returns trigger language plpgsql set search_path='' as $$
begin
 if new.revision <> old.revision+1 then raise exception 'Revision conflict'; end if;
 new.updated_at := now();
 return new;
end $$;
create trigger workspace_revision before update on public.workspaces for each row execute function public.workspace_revision();
