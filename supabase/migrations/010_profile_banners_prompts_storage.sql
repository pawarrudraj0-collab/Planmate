-- ============================================================================
-- PlanMate Migration 010: Profile Banners, Icebreaker Prompts & Storage Bucket
-- ============================================================================

alter table public.profiles
  add column if not exists banner_url text,
  add column if not exists preset_banner text,
  add column if not exists twitter_handle text,
  add column if not exists website_url text,
  add column if not exists prompts jsonb not null default '[]'::jsonb;

-- Ensure any authenticated or public viewer can inspect profile cards (incl. pending applicants)
drop policy if exists "Profiles are viewable by everyone" on public.profiles;
create policy "Profiles are viewable by everyone"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- Public storage bucket for profile avatars and cover banners
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'profile-media',
  'profile-media',
  true,
  1048576,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 1048576,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "Public can view profile media" on storage.objects;
create policy "Public can view profile media"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'profile-media');

drop policy if exists "Authenticated users can upload own profile media" on storage.objects;
create policy "Authenticated users can upload own profile media"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can update own profile media" on storage.objects;
create policy "Authenticated users can update own profile media"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Authenticated users can delete own profile media" on storage.objects;
create policy "Authenticated users can delete own profile media"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'profile-media'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
