-- Hierarchical folders table
create table public.folders (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.folders(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  color text not null default '#2563eb',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index folders_parent_id_idx on public.folders (parent_id);
create index folders_sort_order_idx on public.folders (sort_order, created_at);

-- Angle bending drawings table (MW-50 formulas: ro / ko / l)
create table public.drawings (
  id uuid primary key default gen_random_uuid(),
  folder_id uuid not null references public.folders(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  shape text not null check (shape in ('ro', 'ko', 'l')),
  thickness smallint not null check (thickness in (3, 4, 5, 6, 8, 9)),
  angle_size text not null default '50x50x5',
  dim_a numeric(8, 1) not null check (dim_a >= 20 and dim_a <= 5000),
  dim_b numeric(8, 1) not null check (dim_b >= 20 and dim_b <= 5000),
  dim_c numeric(8, 1) not null default 100 check (dim_c >= 10 and dim_c <= 5000),
  dim_d numeric(8, 1) not null default 200 check (dim_d >= 10 and dim_d <= 5000),
  seam_side text not null default 'left' check (seam_side in ('left', 'top', 'right', 'bottom')),
  quantity integer not null default 1 check (quantity >= 1 and quantity <= 9999),
  memo text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index drawings_folder_id_idx on public.drawings (folder_id);
create index drawings_updated_at_idx on public.drawings (updated_at desc);
create index drawings_shape_idx on public.drawings (shape);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger folders_set_updated_at
  before update on public.folders
  for each row execute function public.set_updated_at();

create trigger drawings_set_updated_at
  before update on public.drawings
  for each row execute function public.set_updated_at();

alter table public.folders enable row level security;
alter table public.drawings enable row level security;

grant select, insert, update, delete on public.folders to anon, authenticated;
grant select, insert, update, delete on public.drawings to anon, authenticated;

create policy "shared_folders_select" on public.folders
  for select to anon, authenticated using (true);
create policy "shared_folders_insert" on public.folders
  for insert to anon, authenticated with check (char_length(trim(name)) between 1 and 120);
create policy "shared_folders_update" on public.folders
  for update to anon, authenticated using (true) with check (char_length(trim(name)) between 1 and 120);
create policy "shared_folders_delete" on public.folders
  for delete to anon, authenticated using (true);

create policy "shared_drawings_select" on public.drawings
  for select to anon, authenticated using (true);
create policy "shared_drawings_insert" on public.drawings
  for insert to anon, authenticated with check (char_length(trim(name)) between 1 and 160);
create policy "shared_drawings_update" on public.drawings
  for update to anon, authenticated using (true) with check (char_length(trim(name)) between 1 and 160);
create policy "shared_drawings_delete" on public.drawings
  for delete to anon, authenticated using (true);
