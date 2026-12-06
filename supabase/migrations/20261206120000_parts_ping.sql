-- Baustein-Sammlung: Teilelisten und Lebenszeichen
--
--  * Neue Datensatzart 'parts' (Teileliste eines Sets, z. B. von Rebrickable).
--  * ping(): harmlose Funktion ohne Datenzugriff. Ein regelmäßiger Aufruf verhindert, dass das
--    kostenlose Supabase-Projekt nach 7 Tagen ohne Nutzung pausiert wird.

alter table public.records drop constraint if exists records_kind_check;
alter table public.records
  add constraint records_kind_check check (kind in ('set', 'instruction', 'manufacturer', 'settings', 'parts'));

create or replace function public.ping()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now();
$$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
