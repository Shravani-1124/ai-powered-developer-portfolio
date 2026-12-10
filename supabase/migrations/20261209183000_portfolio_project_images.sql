-- Lets admins store project thumbnails in the existing portfolio-images bucket.
-- This is not applied by the app. Run it once in the Supabase SQL editor.
-- It does not change portfolio tables. Portrait paths stay allowed.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'portfolio-images',
  'portfolio-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set
  public = true,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists portfolio_images_public_read on storage.objects;
drop policy if exists portfolio_images_admin_insert on storage.objects;
drop policy if exists portfolio_images_admin_update on storage.objects;
drop policy if exists portfolio_images_admin_delete on storage.objects;

create policy portfolio_images_public_read
on storage.objects
for select
to anon, authenticated
using (
  bucket_id = 'portfolio-images'
  and name ~ '^(portraits|projects)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
);

create policy portfolio_images_admin_insert
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'portfolio-images'
  and public.is_admin()
  and name ~ '^(portraits|projects)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
);

create policy portfolio_images_admin_update
on storage.objects
for update
to authenticated
using (
  bucket_id = 'portfolio-images'
  and public.is_admin()
  and name ~ '^(portraits|projects)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
)
with check (
  bucket_id = 'portfolio-images'
  and public.is_admin()
  and name ~ '^(portraits|projects)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
);

create policy portfolio_images_admin_delete
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'portfolio-images'
  and public.is_admin()
  and name ~ '^(portraits|projects)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
);
