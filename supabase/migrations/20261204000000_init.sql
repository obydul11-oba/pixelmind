-- PixelMind: future cloud schema (NOT used by the 7-day MVP, which stores everything in IndexedDB).
-- Apply with: supabase db push   (or paste into the Supabase SQL editor)

-- ───────────────────────── tables ─────────────────────────

create table public.projects (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 120),
  category          text not null check (category in ('website', 'mobile', 'graphic')),
  canvas_width      integer not null check (canvas_width between 1 and 20000),
  canvas_height     integer not null check (canvas_height between 1 and 20000),
  original_path     text,                      -- storage object path of the untouched screenshot
  current_design_id uuid,                      -- FK added below (circular reference)
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz                -- soft delete
);

-- One row per saved version of the Design JSON (enables version history later).
create table public.designs (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null references public.projects (id) on delete cascade,
  owner_id       uuid not null default auth.uid() references auth.users (id) on delete cascade, -- denormalised: keeps RLS a cheap equality check
  version        integer not null check (version >= 1),
  schema_version integer not null default 1,
  doc            jsonb not null check (jsonb_typeof(doc) = 'object'), -- the DesignDocument (see lib/validations/design.ts)
  created_at     timestamptz not null default now(),
  unique (project_id, version)
);

alter table public.projects
  add constraint projects_current_design_fk
  foreign key (current_design_id) references public.designs (id) on delete set null;

create table public.comparisons (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id      uuid references public.projects (id) on delete set null,
  image_a_path    text not null,
  image_b_path    text not null,
  diff_path       text,
  sensitivity     text not null default 'medium' check (sensitivity in ('low', 'medium', 'high')),
  strategy        text not null check (strategy in ('identical-size', 'scaled', 'padded')),
  changed_pixels  bigint not null check (changed_pixels >= 0),
  total_pixels    bigint not null check (total_pixels > 0),
  changed_percent numeric(7, 4) not null,
  result          jsonb not null,              -- AI explanation + warnings (CompareSuccess minus the images)
  created_at      timestamptz not null default now()
);

-- ───────────────────────── indexes ─────────────────────────

create index projects_owner_updated_idx on public.projects (owner_id, updated_at desc) where deleted_at is null;
create index designs_project_version_idx on public.designs (project_id, version desc);
create index designs_owner_idx           on public.designs (owner_id);
create index comparisons_owner_created_idx on public.comparisons (owner_id, created_at desc);
create index comparisons_project_idx       on public.comparisons (project_id);
-- Optional: only worth it if you later query inside the JSON (e.g. "projects containing a button").
create index designs_doc_gin_idx on public.designs using gin (doc jsonb_path_ops);

-- ───────────────────────── updated_at trigger ─────────────────────────

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ───────────────────────── row level security ─────────────────────────
-- (select auth.uid()) is evaluated once per statement instead of once per row.

alter table public.projects    enable row level security;
alter table public.designs     enable row level security;
alter table public.comparisons enable row level security;

create policy "projects: owner can read"   on public.projects for select to authenticated using (owner_id = (select auth.uid()));
create policy "projects: owner can insert" on public.projects for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "projects: owner can update" on public.projects for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "projects: owner can delete" on public.projects for delete to authenticated using (owner_id = (select auth.uid()));

create policy "designs: owner can read"   on public.designs for select to authenticated using (owner_id = (select auth.uid()));
create policy "designs: owner can insert" on public.designs for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (select 1 from public.projects p where p.id = project_id and p.owner_id = (select auth.uid()))
  );
create policy "designs: owner can update" on public.designs for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "designs: owner can delete" on public.designs for delete to authenticated using (owner_id = (select auth.uid()));

create policy "comparisons: owner can read"   on public.comparisons for select to authenticated using (owner_id = (select auth.uid()));
create policy "comparisons: owner can insert" on public.comparisons for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "comparisons: owner can delete" on public.comparisons for delete to authenticated using (owner_id = (select auth.uid()));

-- ───────────────────────── storage ─────────────────────────
-- Path convention: {user_id}/{project_id}/{asset_id}.png  → the first folder is the owner's id.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-assets', 'project-assets', false, 10485760, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "assets: owner can read"   on storage.objects for select to authenticated
  using (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "assets: owner can upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "assets: owner can update" on storage.objects for update to authenticated
  using (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "assets: owner can delete" on storage.objects for delete to authenticated
  using (bucket_id = 'project-assets' and (storage.foldername(name))[1] = (select auth.uid())::text);
