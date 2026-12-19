-- Site photos taken in the operator app. Private: only signed-in staff can add or view them.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('job-photos', 'job-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy job_photos_read on storage.objects for select to authenticated
  using (bucket_id = 'job-photos' and (select private.is_staff()));
create policy job_photos_add on storage.objects for insert to authenticated
  with check (bucket_id = 'job-photos' and (select private.is_staff()));
