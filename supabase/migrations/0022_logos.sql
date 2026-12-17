-- School logos, uploaded from the getting-started guide. Public to read (families see them on forms and in the app).
-- Only a school's owner or admin can add or replace files in its own folder (<school_id>/...). PNG, JPEG or WebP, up to 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576, allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];

create or replace function public.logo_folder_ok(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when split_part(p_name, '/', 1) ~ '^[0-9a-f-]{36}$' then public.hub_lead(split_part(p_name, '/', 1)::uuid) else false end
$$;
revoke execute on function public.logo_folder_ok(text) from public, anon;

drop policy if exists logos_add on storage.objects;
drop policy if exists logos_change on storage.objects;
create policy logos_add on storage.objects for insert to authenticated with check (bucket_id = 'logos' and public.logo_folder_ok(name));
create policy logos_change on storage.objects for update to authenticated using (bucket_id = 'logos' and public.logo_folder_ok(name)) with check (bucket_id = 'logos' and public.logo_folder_ok(name));
