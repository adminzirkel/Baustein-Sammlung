-- Baustein-Sammlung: Grundgerüst der Online-Datenbank
--
-- Sicherheitskonzept:
--  * Jede Zeile gehört genau einem Nutzer (user_id).
--  * Zeilen-Sicherheitsregeln (RLS): nur der Eigentümer sieht und ändert seine Daten.
--  * Zugriff nur nach Anmeldung MIT zweitem Faktor (Authenticator-App, aal2).
--  * Fotos liegen in einem privaten Speicher-Bucket, Ordner je Nutzer.

-- ---------------------------------------------------------------------------
-- Datensätze (Sets, Anleitungen, eigene Hersteller, Einstellungen) als JSON
-- ---------------------------------------------------------------------------
create table if not exists public.records (
  user_id    uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text    not null check (kind in ('set', 'instruction', 'manufacturer', 'settings')),
  id         text    not null check (char_length(id) between 1 and 100),
  data       jsonb   check (data is null or pg_column_size(data) < 4000000),
  updated_at bigint  not null,                     -- Änderungszeit des Geräts (ms), neuester Stand gewinnt
  deleted    boolean not null default false,       -- gelöscht (bleibt als Markierung für andere Geräte)
  synced_at  timestamptz not null default now(),   -- Serverzeit, Grundlage für den Abgleich
  primary key (user_id, kind, id)
);

create index if not exists records_user_synced_idx on public.records (user_id, synced_at);

-- Serverzeit setzen; ältere Stände überschreiben nie neuere
create or replace function public.records_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.updated_at < old.updated_at then
      return old;
    end if;
    new.user_id := old.user_id;
  end if;
  new.synced_at := now();
  return new;
end;
$$;

revoke execute on function public.records_before_write() from public, anon, authenticated;

drop trigger if exists records_before_write on public.records;
create trigger records_before_write
  before insert or update on public.records
  for each row execute function public.records_before_write();

alter table public.records enable row level security;
alter table public.records force row level security;

drop policy if exists "records_select_own" on public.records;
drop policy if exists "records_insert_own" on public.records;
drop policy if exists "records_update_own" on public.records;
drop policy if exists "records_delete_own" on public.records;

create policy "records_select_own" on public.records
  for select to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2');

create policy "records_insert_own" on public.records
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2');

create policy "records_update_own" on public.records
  for update to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2')
  with check (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2');

create policy "records_delete_own" on public.records
  for delete to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2');

-- Standardrechte (auch TRUNCATE, das RLS umgehen würde) entfernen, dann gezielt vergeben
revoke all on public.records from anon;
revoke all on public.records from public;
revoke all on public.records from authenticated;
grant select, insert, update, delete on public.records to authenticated;

-- ---------------------------------------------------------------------------
-- Fotos: privater Bucket, Pfad <user_id>/<datei-id>.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "photos_select_own" on storage.objects;
drop policy if exists "photos_insert_own" on storage.objects;
drop policy if exists "photos_update_own" on storage.objects;
drop policy if exists "photos_delete_own" on storage.objects;

create policy "photos_select_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select auth.jwt() ->> 'aal') = 'aal2');

create policy "photos_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select auth.jwt() ->> 'aal') = 'aal2');

create policy "photos_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select auth.jwt() ->> 'aal') = 'aal2');

create policy "photos_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select auth.jwt() ->> 'aal') = 'aal2');
