-- Vertonte Dialoge der Serien (D-074): privat, Ordner = user_id, geschrieben nur vom Server
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-takes', 'voice-takes', false, 20971520, array['audio/wav', 'audio/mpeg'])
on conflict (id) do nothing;

create policy "voice_takes_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'voice-takes' and (storage.foldername(name))[1] = (select auth.uid())::text);
