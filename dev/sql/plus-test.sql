do $$
declare
  o uuid := '00000000-0000-4000-8000-00000000000a';
  f uuid := '00000000-0000-4000-8000-00000000000f';
  g uuid := '00000000-0000-4000-8000-00000000000b';
  r text := '';
  n int; j json; v text;
  ok boolean;
begin
  insert into auth.users (id, email) values (f, 'f@example.invalid'), (g, 'g@example.invalid');

  -- 1 Besitzer
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'aal', 'aal2')::text, true);
  r := r || case when public.has_plus() then E'1a ok Besitzer hat Plus\n' else E'1a FEHLER\n' end;
  insert into public.records (kind, id, data, updated_at) values ('set', 'o1', '{}', 1);
  r := r || E'1b ok Besitzer schreibt\n';
  j := public.my_plus();
  r := r || '1c my_plus Besitzer: ' || j::text || E'\n';
  insert into storage.objects (bucket_id, name) values ('photos', o || '/foto1.jpg');
  r := r || E'1d ok Besitzer lädt Foto hoch\n';

  -- 2 Ohne Plus
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'aal', 'aal2')::text, true);
  begin
    insert into public.records (kind, id, data, updated_at) values ('set', 'f1', '{}', 1);
    r := r || E'2a FEHLER ohne Plus geschrieben\n';
  exception when insufficient_privilege then r := r || E'2a ok ohne Plus kein Schreiben\n';
  end;
  begin
    insert into storage.objects (bucket_id, name) values ('photos', f || '/x.jpg');
    r := r || E'2b FEHLER Foto ohne Plus\n';
  exception when insufficient_privilege then r := r || E'2b ok ohne Plus kein Foto-Upload\n';
  end;
  select count(*) into n from public.records;
  r := r || '2c ohne Plus lesen erlaubt, sieht ' || n || E' (eigene) Zeilen\n';
  r := r || '2d my_plus: ' || public.my_plus()::text || E'\n';

  -- 3 Kontingent
  for i in 1..5 loop j := public.use_quota('websuche'); end loop;
  r := r || '3a fünfte Suche: ' || j::text || E'\n';
  j := public.use_quota('websuche');
  r := r || '3b sechste Suche: ' || j::text || E'\n';
  begin
    j := public.use_quota('etwas');
    r := r || E'3c FEHLER unbekannte Aktion\n';
  exception when others then r := r || E'3c ok unbekannte Aktion abgelehnt\n';
  end;

  -- 4 Nutzer darf Plus nicht selbst setzen und die Tabellen nicht lesen
  begin
    perform public.set_play_plus(f, 'x', 'plus_monat', now() + interval '1 year', 'ACTIVE');
    r := r || E'4a FEHLER set_play_plus erlaubt\n';
  exception when insufficient_privilege then r := r || E'4a ok set_play_plus verweigert\n';
  end;
  begin
    select count(*) into n from public.plus;
    r := r || E'4b FEHLER plus lesbar\n';
  exception when insufficient_privilege then r := r || E'4b ok Tabelle plus nicht direkt lesbar\n';
  end;
  begin
    update public.usage set count = 0;
    r := r || E'4c FEHLER usage änderbar\n';
  exception when insufficient_privilege then r := r || E'4c ok Kontingent nicht zurücksetzbar\n';
  end;
  begin
    perform public.play_token_of(f);
    r := r || E'4d FEHLER play_token_of erlaubt\n';
  exception when insufficient_privilege then r := r || E'4d ok play_token_of verweigert\n';
  end;

  -- 5 Kauf über den Server
  execute 'set local role service_role';
  v := public.set_play_plus(f, 'tok1', 'plus_monat', now() + interval '30 days', 'SUBSCRIPTION_STATE_ACTIVE');
  r := r || '5a Kauf eintragen: ' || v || E'\n';
  v := public.set_play_plus(g, 'tok1', 'plus_monat', now() + interval '30 days', 'SUBSCRIPTION_STATE_ACTIVE');
  r := r || '5b gleicher Kauf für anderes Konto: ' || v || E'\n';
  v := public.set_play_plus(o, 'tok9', 'plus_monat', now() + interval '30 days', 'SUBSCRIPTION_STATE_ACTIVE');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', o, 'aal', 'aal2')::text, true);
  r := r || '5c Besitzer bleibt unbefristet: ' || (public.my_plus() ->> 'source') || ' bis ' || coalesce(public.my_plus() ->> 'until', 'unbefristet') || E'\n';
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'aal', 'aal2')::text, true);
  insert into public.records (kind, id, data, updated_at) values ('set', 'f1', '{}', 1);
  r := r || E'5d ok mit Plus schreiben\n';
  j := public.use_quota('websuche');
  r := r || '5e Suche mit Plus: ' || j::text || E'\n';

  -- 6 Abo abgelaufen
  execute 'set local role service_role';
  perform public.set_play_plus(f, 'tok1', 'plus_monat', now() - interval '1 day', 'SUBSCRIPTION_STATE_EXPIRED');
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'aal', 'aal2')::text, true);
  begin
    update public.records set data = '{"a":1}', updated_at = 5 where id = 'f1';
    get diagnostics n = row_count;
    r := r || case when n = 0 then E'6a ok abgelaufen: Ändern ohne Wirkung\n' else E'6a FEHLER abgelaufen geändert\n' end;
  exception when insufficient_privilege then r := r || E'6a ok abgelaufen: Ändern verweigert\n';
  end;
  delete from public.records where id = 'f1';
  get diagnostics n = row_count;
  r := r || case when n = 1 then E'6b ok abgelaufen: Löschen erlaubt\n' else E'6b FEHLER\n' end;

  -- 7 Konto löschen
  execute 'reset role';
  insert into public.records (user_id, kind, id, data, updated_at) values (f, 'set', 'f2', '{}', 1);
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'aal', 'aal1')::text, true);
  begin
    perform public.delete_my_account();
    r := r || E'7a FEHLER Löschen mit aal1\n';
  exception when insufficient_privilege then r := r || E'7a ok Löschen nur mit Code\n';
  end;
  perform set_config('request.jwt.claims', json_build_object('sub', f, 'aal', 'aal2')::text, true);
  perform public.delete_my_account();
  execute 'reset role';
  select count(*) into n from auth.users where id = f;
  r := r || case when n = 0 then E'7b ok Konto weg\n' else E'7b FEHLER\n' end;
  select (select count(*) from public.records where user_id = f) + (select count(*) from public.plus where user_id = f) + (select count(*) from public.usage where user_id = f) into n;
  r := r || case when n = 0 then E'7c ok Datensätze, Plus und Kontingent weg\n' else E'7c FEHLER ' || n || E' Reste\n' end;
  select count(*) into n from auth.users where id in (o, g);
  r := r || case when n = 2 then E'7d ok andere Konten bleiben\n' else E'7d FEHLER\n' end;

  -- 8 anon darf nichts
  execute 'set local role anon';
  begin
    perform public.my_plus();
    r := r || E'8 FEHLER anon\n';
  exception when insufficient_privilege then r := r || E'8 ok anon darf my_plus nicht\n';
  end;
  raise notice E'\n%', r;
end;
$$;
