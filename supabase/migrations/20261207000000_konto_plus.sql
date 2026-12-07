-- Konto löschen, Baustein-Sammlung Plus und Kontingent für die Websuche
--
-- Plus: Abgleich zwischen Geräten (Schreiben in records und photos) und mehr Websuchen im Monat.
-- Lesen und Löschen bleiben immer erlaubt, damit niemand den Zugriff auf seine Daten verliert.
-- Freigeschaltet wird Plus nur vom Server (Kauf über Google Play, geprüft in der Funktion
-- anleitung-suchen) oder von Hand (source 'owner' bzw. 'gift').

-- ---------------------------------------------------------------------------
-- Konto löschen (verlangt Google Play). Fotos löscht die App vorher über die Speicher-Schnittstelle;
-- die Datensätze in records hängen per "on delete cascade" am Konto.
-- ---------------------------------------------------------------------------
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or (auth.jwt() ->> 'aal') is distinct from 'aal2' then
    raise exception 'Bitte mit dem Code aus der Authenticator-App anmelden.' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Plus
-- ---------------------------------------------------------------------------
create table if not exists public.plus (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  source         text not null check (source in ('play', 'owner', 'gift')),
  product        text check (char_length(product) <= 100),
  purchase_token text check (char_length(purchase_token) <= 1000),
  -- null: unbefristet (owner/gift)
  expires_at     timestamptz,
  state          text check (char_length(state) <= 60),
  updated_at     timestamptz not null default now()
);

-- Ein Kauf gehört zu genau einem Konto
create unique index if not exists plus_purchase_token_idx on public.plus (purchase_token) where purchase_token is not null;

alter table public.plus enable row level security;
alter table public.plus force row level security;
revoke all on public.plus from public, anon, authenticated;
-- Keine Richtlinien: Lesen nur über my_plus(), Schreiben nur über set_play_plus() (Server)

create or replace function public.has_plus()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.plus p
    where p.user_id = auth.uid() and (p.expires_at is null or p.expires_at > now())
  );
$$;

revoke execute on function public.has_plus() from public, anon;
grant execute on function public.has_plus() to authenticated;

-- Websuchen im Monat (Anleitungssuche, Set-Daten, Strichcode – nur Abfragen beim Suchdienst zählen)
create or replace function public.quota_limit(is_plus boolean)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case when is_plus then 60 else 5 end;
$$;

-- Alle bisherigen Konten gehören dem Betreiber und seinen Geräten: Plus unbefristet
insert into public.plus (user_id, source)
select id, 'owner' from auth.users
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------
-- Kontingent
-- ---------------------------------------------------------------------------
create table if not exists public.usage (
  user_id uuid    not null references auth.users (id) on delete cascade,
  month   date    not null,
  action  text    not null check (action in ('websuche')),
  count   integer not null default 0 check (count >= 0),
  primary key (user_id, month, action)
);

alter table public.usage enable row level security;
alter table public.usage force row level security;
revoke all on public.usage from public, anon, authenticated;

-- Zählt eine Nutzung, wenn das Kontingent es erlaubt. Aufrufbar mit dem Token des Nutzers
-- (die Server-Funktion ruft sie vor jeder Abfrage beim Suchdienst auf). Man kann sein eigenes
-- Kontingent damit nur verbrauchen, nie zurücksetzen.
create or replace function public.use_quota(p_action text)
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid    uuid := auth.uid();
  m      date := date_trunc('month', now() at time zone 'Europe/Berlin')::date;
  is_plus boolean;
  lim    integer;
  n      integer;
begin
  if uid is null then
    raise exception 'Bitte anmelden.' using errcode = '42501';
  end if;
  if p_action is distinct from 'websuche' then
    raise exception 'Unbekannte Aktion.' using errcode = '22023';
  end if;
  is_plus := public.has_plus();
  lim := public.quota_limit(is_plus);
  insert into public.usage as u (user_id, month, action, count)
  values (uid, m, p_action, 1)
  on conflict (user_id, month, action) do update
    set count = u.count + 1
    where u.count < lim
  returning u.count into n;
  if n is null then
    return json_build_object('ok', false, 'plus', is_plus, 'limit', lim, 'used', lim);
  end if;
  return json_build_object('ok', true, 'plus', is_plus, 'limit', lim, 'used', n);
end;
$$;

revoke execute on function public.use_quota(text) from public, anon;
grant execute on function public.use_quota(text) to authenticated;

-- Stand für die App: Plus ja/nein, bis wann, Websuchen in diesem Monat
create or replace function public.my_plus()
returns json
language sql
stable
security definer
set search_path = ''
as $$
  select json_build_object(
    'plus', public.has_plus(),
    'source', (select p.source from public.plus p where p.user_id = auth.uid()),
    'until', (select p.expires_at from public.plus p where p.user_id = auth.uid()),
    'product', (select p.product from public.plus p where p.user_id = auth.uid()),
    'used', coalesce((
      select u.count from public.usage u
      where u.user_id = auth.uid()
        and u.month = date_trunc('month', now() at time zone 'Europe/Berlin')::date
        and u.action = 'websuche'), 0),
    'limit', public.quota_limit(public.has_plus())
  );
$$;

revoke execute on function public.my_plus() from public, anon;
grant execute on function public.my_plus() to authenticated;

-- Nur für den Server (Schlüssel service_role): Kauf aus Google Play eintragen bzw. aktualisieren.
-- Gibt 'ok' zurück, oder 'anderes-konto', wenn der Kauf schon zu einem anderen Konto gehört.
create or replace function public.set_play_plus(
  p_user uuid, p_token text, p_product text, p_expires timestamptz, p_state text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  select user_id into owner_id from public.plus where purchase_token = p_token;
  if owner_id is not null and owner_id <> p_user then
    return 'anderes-konto';
  end if;
  insert into public.plus as p (user_id, source, product, purchase_token, expires_at, state, updated_at)
  values (p_user, 'play', p_product, p_token, p_expires, p_state, now())
  on conflict (user_id) do update
    set source = 'play', product = excluded.product, purchase_token = excluded.purchase_token,
        expires_at = excluded.expires_at, state = excluded.state, updated_at = now()
    -- unbefristetes Plus (owner/gift) wird nicht durch ein Abo ersetzt
    where p.source = 'play' or p.expires_at is not null;
  return 'ok';
end;
$$;

-- Gespeicherter Kauf eines Kontos (zum erneuten Prüfen der Laufzeit), nur für den Server
create or replace function public.play_token_of(p_user uuid)
returns table (purchase_token text, product text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.purchase_token, p.product from public.plus p where p.user_id = p_user and p.source = 'play';
$$;

revoke execute on function public.set_play_plus(uuid, text, text, timestamptz, text) from public, anon, authenticated;
revoke execute on function public.play_token_of(uuid) from public, anon, authenticated;
grant execute on function public.set_play_plus(uuid, text, text, timestamptz, text) to service_role;
grant execute on function public.play_token_of(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Abgleich (Schreiben) nur mit Plus
-- ---------------------------------------------------------------------------
drop policy if exists "records_insert_own" on public.records;
drop policy if exists "records_update_own" on public.records;

create policy "records_insert_own" on public.records
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2' and (select public.has_plus()));

create policy "records_update_own" on public.records
  for update to authenticated
  using (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2')
  with check (user_id = (select auth.uid()) and (select auth.jwt() ->> 'aal') = 'aal2' and (select public.has_plus()));

drop policy if exists "photos_insert_own" on storage.objects;
drop policy if exists "photos_update_own" on storage.objects;

create policy "photos_insert_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select auth.jwt() ->> 'aal') = 'aal2'
              and (select public.has_plus()));

create policy "photos_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'photos'
         and (storage.foldername(name))[1] = (select auth.uid())::text
         and (select auth.jwt() ->> 'aal') = 'aal2')
  with check (bucket_id = 'photos'
              and (storage.foldername(name))[1] = (select auth.uid())::text
              and (select auth.jwt() ->> 'aal') = 'aal2'
              and (select public.has_plus()));
