begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('chat-media','chat-media',false,26214400,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime','audio/mpeg','audio/mp4','audio/ogg','audio/wav','audio/x-wav','audio/webm','audio/aac'])
on conflict (id) do nothing;
drop policy if exists "members read chat media" on storage.objects;
create policy "members read chat media" on storage.objects for select to authenticated using
(bucket_id='chat-media' and exists(select from public.chat_members where id=auth.uid()));
drop policy if exists "members upload chat media" on storage.objects;
create policy "members upload chat media" on storage.objects for insert to authenticated with check
(bucket_id='chat-media' and (storage.foldername(name))[1]=auth.uid()::text and exists(select from public.chat_members where id=auth.uid()));
commit;
