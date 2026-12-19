-- Выполнить один раз: Supabase -> SQL Editor -> New query -> Run
create table if not exists public.records (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  collection text not null check (collection in ('students', 'lessons', 'payments', 'settings')),
  id         text not null,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);

alter table public.records enable row level security;

-- Каждый учитель видит и меняет только свои записи
drop policy if exists "own records" on public.records;
create policy "own records" on public.records for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;
