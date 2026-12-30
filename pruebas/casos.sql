\set ON_ERROR_STOP 1
set timezone='Europe/Madrid';
create table resultados(caso text, ok boolean, detalle text);
-- Ejecuta una serie de toques (horas locales) y devuelve los fichajes resultantes
create function prueba(caso text, toques text[], esperado text, plan text default null) returns void language plpgsql as $$
declare u uuid:='00000000-0000-0000-0000-000000000001'; t text; r text; b date;
begin
  delete from fichajes; delete from jornadas_previstas;
  if plan is not null then
    insert into jornadas_previstas(user_id,fecha,minutos_trabajo,minutos_evento,inicio,fin)
    select u, (split_part(p,'>',1)::timestamptz)::date, 480, 540, split_part(p,'>',1)::timestamptz, split_part(p,'>',2)::timestamptz
    from unnest(string_to_array(plan,'|')) p;
  end if;
  foreach t in array toques loop perform timical_fichar(u, t::timestamptz, null); end loop;
  select string_agg(to_char(fecha,'DD')||' '||to_char(hora_inicio,'DD HH24:MI')||'-'||coalesce(to_char(hora_fin,'DD HH24:MI'),'…')||' '||round(horas_trabajadas::numeric,2), ' | ' order by hora_inicio) into r from fichajes;
  insert into resultados values(caso, r=esperado, r);
end $$;
select prueba('22 a 3', array['2026-12-14 22:00','2026-12-15 03:00'], '14 14 22:00-15 03:00 5.00');
select prueba('22 a 7 con descanso', array['2026-12-14 22:00','2026-12-15 02:00','2026-12-15 03:00','2026-12-15 07:00'], '14 14 22:00-15 02:00 4.00 | 14 15 03:00-15 07:00 4.00','2026-12-14 22:00>2026-12-15 07:00');
select prueba('descanso antes de medianoche', array['2026-12-14 20:00','2026-12-14 23:30','2026-12-15 00:30','2026-12-15 05:00'], '14 14 20:00-14 23:30 3.50 | 14 15 00:30-15 05:00 4.50');
select prueba('dos noches seguidas', array['2026-12-14 22:00','2026-12-15 02:00','2026-12-15 03:00','2026-12-15 07:00','2026-12-15 22:00','2026-12-16 03:00'], '14 14 22:00-15 02:00 4.00 | 14 15 03:00-15 07:00 4.00 | 15 15 22:00-16 03:00 5.00');
select prueba('22 a 7 sin fichar descanso', array['2026-12-14 22:00','2026-12-15 07:00'], '14 14 22:00-15 07:00 9.00');
select prueba('turno de dia normal', array['2026-12-14 07:00','2026-12-14 11:00','2026-12-14 12:00','2026-12-14 16:00'], '14 14 07:00-14 11:00 4.00 | 14 14 12:00-14 16:00 4.00');
select prueba('cierre y apertura', array['2026-12-14 14:00','2026-12-14 23:00','2026-12-15 07:00'], '14 14 14:00-14 23:00 9.00 | 15 15 07:00-… 0.00');
select prueba('salida de tarde olvidada', array['2026-12-14 14:00','2026-12-15 07:00'], '14 14 14:00-… 0.00 | 15 15 07:00-… 0.00');
select prueba('2.o tramo olvidado, con turno hoy', array['2026-12-14 20:30','2026-12-15 06:55'], '14 14 20:30-… 0.00 | 15 15 06:55-… 0.00','2026-12-15 07:00>2026-12-15 16:00');
select prueba('nochevieja', array['2026-12-14 22:00'], '14 14 22:00-… 0.00');
select prueba('cambio de hora 25 oct', array['2026-10-24 22:00','2026-10-25 07:00'], '24 24 22:00-25 07:00 10.00');
-- momento futuro se recorta a ahora; por eso se usan fechas pasadas
delete from fichajes;
grant usage on schema public to authenticated;
-- Widget: sin activar no lee nada; activado devuelve lo justo.
insert into tokens_atajo(user_id, token_hash) values ('00000000-0000-0000-0000-000000000001', encode(extensions.digest('clave-de-prueba-del-widget', 'sha256'), 'hex'))
  on conflict (user_id) do update set token_hash = excluded.token_hash;
delete from ajustes;
do $$ begin perform widget_con_token('clave-de-prueba-del-widget'); raise exception 'mal: lee sin activar';
exception when others then if sqlerrm not like 'Activa antes%' then raise; end if; raise notice 'bien: %', sqlerrm; end $$;
insert into ajustes(user_id, datos) values ('00000000-0000-0000-0000-000000000001', '{"widget": true, "cambiosHorario": [{"visto": false}, {"visto": true}]}');
delete from fichajes; delete from jornadas_previstas;
insert into fichajes(user_id, fecha, hora_inicio) values ('00000000-0000-0000-0000-000000000001', (now() at time zone 'Europe/Madrid')::date, now() - interval '1 hour');
insert into jornadas_previstas(user_id, fecha, minutos_trabajo, inicio, fin) values ('00000000-0000-0000-0000-000000000001', (now() at time zone 'Europe/Madrid')::date, 360, now() - interval '1 hour', now() + interval '5 hours');
select 'widget' as caso, (r ? 'entrada') and r->'turno'->>'fin' is not null and r->>'cambios' = '1' and r->'semana'->>'previsto' = '360' as ok
  from (select widget_con_token('clave-de-prueba-del-widget') r) x;
delete from fichajes; delete from jornadas_previstas; delete from ajustes; delete from tokens_atajo;
set role authenticated; set t.uid='00000000-0000-0000-0000-000000000001';
select fichar_web('10000000-0000-0000-0000-000000000001', now()-interval '90 min','entrada')->>'accion' a1;
select fichar_web('10000000-0000-0000-0000-000000000001', now()-interval '90 min','entrada')->>'accion' a2_repetido;
reset role; insert into resultados select 'repetido no duplica', count(*)=1, count(*)::text from fichajes; set role authenticated;
do $$ begin perform fichar_web(gen_random_uuid(), null,'entrada'); raise exception 'mal'; exception when others then raise notice 'bien: %', sqlerrm; end $$;
do $$ begin perform fichar_web(gen_random_uuid(), now()-interval '3 hours',null); raise exception 'mal'; exception when others then raise notice 'bien: %', sqlerrm; end $$;
select fichar_web(gen_random_uuid(), null,'salida')->>'mensaje' m;
do $$ begin perform fichar_web(gen_random_uuid(), null,'salida'); raise exception 'mal'; exception when others then raise notice 'bien: %', sqlerrm; end $$;
do $$ begin perform timical_fichar('00000000-0000-0000-0000-000000000002',null,null); raise exception 'mal'; exception when others then raise notice 'bien: %', sqlerrm; end $$;
select fusionar_ajustes('{"formato":"decimal","planificador":{"a":1}}');
select fusionar_ajustes('{"apariencia":{"tema":"oscuro"}}');
select fusionar_ajustes('{}','{"color.turno":"#111111","x":"1"}');
select fusionar_ajustes('{"localidad":null}','{"y":"2"}',array['x']);
set t.uid='00000000-0000-0000-0000-000000000002'; select count(*) ve_ajenos from ajustes;
reset role; select * from resultados;
set role anon;
do $$ begin perform fichar_web(gen_random_uuid()); raise exception 'mal'; exception when others then raise notice 'bien: %', sqlerrm; end $$;

reset role;
-- Los domingos cuentan como festivo; un lunes sin nada, no.
do $$ begin
  if not timical_es_festivo('00000000-0000-0000-0000-000000000001', date '2026-12-27')
     or timical_es_festivo('00000000-0000-0000-0000-000000000001', date '2026-12-28')
  then raise exception 'mal: domingo festivo'; end if;
  raise notice 'bien: el domingo cuenta como festivo';
end $$;
