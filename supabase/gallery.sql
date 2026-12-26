-- The public gallery reads this row; only the site owner can change it.
create table if not exists public.gallery_data (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{"categories":[],"items":{},"settings":{}}'::jsonb,
  revision integer not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.gallery_data enable row level security;

drop policy if exists "gallery public read" on public.gallery_data;
create policy "gallery public read" on public.gallery_data for select using (true);

drop policy if exists "gallery owner write" on public.gallery_data;
create policy "gallery owner write" on public.gallery_data for all
  using ((auth.jwt() ->> 'email') = 'hnmodeq@gmail.com')
  with check ((auth.jwt() ->> 'email') = 'hnmodeq@gmail.com');

grant select on public.gallery_data to anon, authenticated;
grant insert, update, delete on public.gallery_data to authenticated;

insert into public.gallery_data (id) values (1)
on conflict (id) do nothing;
