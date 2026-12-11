-- =====================================================================
-- TimiCal Web · Base de datos (Supabase)
--
-- Cómo usarlo: Supabase > SQL Editor > New query > pega TODO este
-- archivo > Run. Se puede volver a ejecutar sin perder datos: solo
-- crea lo que falte y actualiza las funciones.
--
-- Cada tabla lleva user_id y una regla (RLS) que hace que cada persona
-- solo pueda leer y escribir sus propias filas.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists http with schema extensions;

-- ---------------------------------------------------------------------
-- Tablas (mismos datos que los modelos de la app de iPhone)
-- ---------------------------------------------------------------------

-- Fichajes (Models/Fichaje.swift)
create table if not exists public.fichajes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  tipo text not null default 'Turno' check (tipo in ('Turno', 'Festivo', 'Complementarias')),
  hora_inicio timestamptz,
  hora_fin timestamptz,
  horas_trabajadas double precision not null default 0,
  periodo text,
  es_festivo boolean not null default false,
  notas text,
  importado_en timestamptz,
  creado timestamptz not null default now()
);
create index if not exists fichajes_usuario_fecha on public.fichajes (user_id, fecha);

-- Lo que tocaba trabajar cada día (Models/JornadaPrevista.swift)
create table if not exists public.jornadas_previstas (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  minutos_trabajo integer not null,
  minutos_evento integer,
  importado_en timestamptz,
  inicio timestamptz,
  fin timestamptz,
  primary key (user_id, fecha)
);

-- Días libres añadidos a mano (Models/DiaLibreManual.swift)
create table if not exists public.dias_libres (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  tipo text not null check (tipo in ('vacaciones', 'finDeSemana', 'festivo', 'cierreEspecial')),
  primary key (user_id, fecha, tipo)
);

-- De dónde viene cada día libre: 'manual' (añadido en la app) o
-- 'calendario' (leído del calendario de vacaciones por URL).
alter table public.dias_libres add column if not exists origen text not null default 'manual';

-- Festivos añadidos o quitados a mano (Models/DiaFestivoPersonalizado.swift)
create table if not exists public.festivos_personalizados (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  fecha date not null,
  titulo text not null default '',
  eliminado boolean not null default false
);
create index if not exists festivos_usuario_fecha on public.festivos_personalizados (user_id, fecha);

-- Objetivos anuales (Models/Objetivos.swift)
create table if not exists public.objetivos (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  anio integer not null,
  horas_anuales double precision not null default 1328,
  objetivo_festivos integer not null default 7,
  objetivo_dias_vacaciones integer not null default 25,
  objetivo_fines_de_semana integer not null default 10,
  objetivo_compensacion_festivos integer not null default 7,
  objetivo_cierre_especial integer not null default 3,
  primary key (user_id, anio)
);

-- Horas oficiales por código de pago (Models/RegistroUKG.swift)
create table if not exists public.registros_horas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  anio integer not null,
  mes integer not null,
  codigo text not null,
  horas_decimales double precision not null,
  importado_en timestamptz
);

-- Ajustes de cada persona (URL del calendario, filtro, formato, y lo que
-- venga de la copia de la app que la web aún no usa, para no perderlo).
create table if not exists public.ajustes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  datos jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);

-- Revisiones de turnos guardadas (misma forma que en la app de iPhone).
create table if not exists public.revisiones_turnos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  hecha timestamptz not null default now(),
  clave text,
  datos jsonb not null
);
create index if not exists revisiones_usuario_hecha on public.revisiones_turnos (user_id, hecha desc);

-- Clave para fichar desde Atajos. Se comprueba por su huella (hash); la clave
-- se guarda también para que su dueño pueda volver a verla (solo él, por RLS).
create table if not exists public.tokens_atajo (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token_hash text not null unique,
  creado timestamptz not null default now()
);

-- Clave del calendario de suscripción (exportar a tu app de Calendario).
create table if not exists public.tokens_calendario (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token_hash text not null unique,
  creado timestamptz not null default now()
);

alter table public.tokens_atajo add column if not exists clave text;
alter table public.tokens_calendario add column if not exists clave text;

-- ---------------------------------------------------------------------
-- Seguridad: cada persona solo ve lo suyo
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'fichajes', 'jornadas_previstas', 'dias_libres', 'festivos_personalizados',
    'objetivos', 'registros_horas', 'ajustes', 'tokens_atajo', 'revisiones_turnos',
    'tokens_calendario'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('drop policy if exists "solo lo mio" on public.%I', t);
    execute format(
      'create policy "solo lo mio" on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t
    );
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Fichar (Services/FichajeEngine.swift + Services/EtiquetaTurno.swift)
-- Una sola lógica para la web y para Atajos. Hora de Madrid.
-- ---------------------------------------------------------------------

-- Mañana, Tarde o Noche según la hora central del tramo (o la de entrada).
drop function if exists public.timical_franja(timestamptz, timestamptz);
create or replace function public.timical_franja(p_inicio timestamptz, p_fin timestamptz, p_zona text default 'Europe/Madrid')
returns text
language sql
stable
as $$
  with m as (
    select (case
      when p_fin is not null and p_fin > p_inicio then p_inicio + (p_fin - p_inicio) / 2
      else p_inicio
    end) at time zone p_zona as momento
  ), h as (
    select extract(hour from momento) + extract(minute from momento) / 60.0 as hora from m
  )
  select case
    when hora >= 21 or hora < 6 then 'Noche'
    when hora < 14 then 'Mañana'
    else 'Tarde'
  end from h;
$$;

-- ¿Es festivo ese día para esa persona? Primero lo puesto a mano; luego
-- la lista de festivos de su localidad guardada en ajustes.
create or replace function public.timical_es_festivo(p_user uuid, p_dia date)
returns boolean
language sql
stable
as $$
  select case
    when exists (
      select 1 from public.festivos_personalizados
      where user_id = p_user and fecha = p_dia and eliminado
    ) then false
    when exists (
      select 1 from public.festivos_personalizados
      where user_id = p_user and fecha = p_dia and not eliminado
    ) then true
    else exists (
      select 1
      from public.ajustes a,
           jsonb_array_elements(
             coalesce(a.datos -> 'festivosLocalidad', '[]'::jsonb)
             || coalesce(a.datos -> 'festivosCalendario', '[]'::jsonb)
           ) e
      where a.user_id = p_user and e ->> 'fecha' = p_dia::text
    )
  end;
$$;

-- La lógica de verdad. No se puede llamar directamente desde fuera.
create or replace function public.timical_fichar_usuario(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  ahora timestamptz := date_trunc('minute', now());
  zona text;
  hoy date;
  abierto public.fichajes%rowtype;
  minutos integer;
  franja text;
  nuevo_periodo text;
  festivo boolean;
  minutos_evento integer;
  tramos integer;
  nuevo_id uuid;
begin
  if p_user is null then
    raise exception 'Sin sesión';
  end if;

  -- Zona horaria de la persona (la guarda la web; por defecto, Madrid).
  select coalesce(nullif(datos ->> 'zona', ''), 'Europe/Madrid') into zona
  from public.ajustes where user_id = p_user;
  zona := coalesce(zona, 'Europe/Madrid');
  if not exists (select 1 from pg_timezone_names where name = zona) then
    zona := 'Europe/Madrid';
  end if;
  hoy := (now() at time zone zona)::date;

  select * into abierto
  from public.fichajes
  where user_id = p_user and fecha = hoy
    and hora_inicio is not null and hora_fin is null
  order by hora_inicio desc
  limit 1
  for update;

  if found then
    -- Salida: se cierra el tramo abierto.
    minutos := greatest(round(extract(epoch from (ahora - date_trunc('minute', abierto.hora_inicio))) / 60)::integer, 0);
    franja := public.timical_franja(abierto.hora_inicio, ahora, zona);
    nuevo_periodo := abierto.periodo;
    if abierto.periodo = 'Turno' then
      if franja = 'Noche' then nuevo_periodo := 'Noche'; end if;
    elsif coalesce(abierto.periodo, '') <> 'Extra' then
      nuevo_periodo := franja;
    end if;

    update public.fichajes
    set hora_fin = ahora, horas_trabajadas = minutos / 60.0, periodo = nuevo_periodo
    where id = abierto.id;

    return jsonb_build_object(
      'accion', 'salida',
      'id', abierto.id,
      'hora', ahora,
      'minutos', minutos,
      'periodo', nuevo_periodo,
      'mensaje', format('Salida %s · %s:%s h',
        to_char(ahora at time zone zona, 'HH24:MI'),
        minutos / 60, lpad((minutos % 60)::text, 2, '0'))
    );
  end if;

  -- Entrada: festivo y número de tramos (más de 6 h de evento = 2 tramos).
  festivo := public.timical_es_festivo(p_user, hoy);
  select j.minutos_evento into minutos_evento
  from public.jornadas_previstas j
  where j.user_id = p_user and j.fecha = hoy;
  tramos := case when coalesce(minutos_evento, 0) > 360 then 2 else 1 end;

  franja := public.timical_franja(ahora, null, zona);
  nuevo_periodo := case when tramos <= 1 and franja <> 'Noche' then 'Turno' else franja end;

  insert into public.fichajes (user_id, fecha, tipo, hora_inicio, periodo, es_festivo)
  values (p_user, hoy, case when festivo then 'Festivo' else 'Turno' end, ahora, nuevo_periodo, festivo)
  returning id into nuevo_id;

  return jsonb_build_object(
    'accion', 'entrada',
    'id', nuevo_id,
    'hora', ahora,
    'periodo', nuevo_periodo,
    'festivo', festivo,
    'mensaje', format('Entrada %s · %s%s',
      to_char(ahora at time zone zona, 'HH24:MI'),
      nuevo_periodo, case when festivo then ' (festivo)' else '' end)
  );
end;
$$;

revoke all on function public.timical_fichar_usuario(uuid) from public, anon, authenticated;

-- Desde la web (con la sesión iniciada).
create or replace function public.fichar()
returns jsonb
language sql
security definer
set search_path = public
as $$
  select public.timical_fichar_usuario(auth.uid());
$$;
revoke all on function public.fichar() from public, anon;
grant execute on function public.fichar() to authenticated;

-- Desde Atajos (sin sesión): con la clave personal creada en Ajustes.
create or replace function public.fichar_con_token(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  usuario uuid;
begin
  if p_token is null or length(p_token) < 20 then
    raise exception 'Clave no válida';
  end if;
  select user_id into usuario
  from public.tokens_atajo
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if usuario is null then
    raise exception 'Clave no válida';
  end if;
  return public.timical_fichar_usuario(usuario);
end;
$$;
revoke all on function public.fichar_con_token(text) from public;
grant execute on function public.fichar_con_token(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Horas oficiales desde Atajos (el atajo de Safari que lee los totales del
-- portal). Usa la misma clave que fichar. p_datos es el texto que devuelve
-- el atajo: JSON {"mes":10,"anio":2026,"codigos":[{"codigo":"…","horas":110.13}],"error":null}
-- o una línea por código («Código: 110,13»). Sustituye los códigos del mes.
-- ---------------------------------------------------------------------
create or replace function public.timical_importar_horas(usuario uuid, p_datos text, p_mes integer, p_anio integer)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  texto text := btrim(coalesce(p_datos, ''));
  j jsonb;
  v_mes integer := p_mes;
  v_anio integer := p_anio;
  item jsonb;
  linea text;
  partes text[];
  columnas text[];
  n_col integer;
  codigo text;
  horas double precision;
  lista jsonb := '[]'::jsonb;
  ahora timestamptz := now();
  n integer;
  nombres text[] := array['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
begin
  if left(texto, 1) = '{' then
    begin
      j := texto::jsonb;
    exception when others then
      raise exception 'El texto no es un JSON válido';
    end;
    if nullif(j ->> 'error', '') is not null then
      raise exception '%', j ->> 'error';
    end if;
    v_mes := coalesce(v_mes, nullif(j ->> 'mes', '')::integer);
    v_anio := coalesce(v_anio, nullif(j ->> 'anio', '')::integer);
    for item in select * from jsonb_array_elements(coalesce(j -> 'codigos', '[]'::jsonb)) loop
      codigo := btrim(item ->> 'codigo');
      horas := nullif(replace(item ->> 'horas', ',', '.'), '')::double precision;
      if codigo <> '' and horas is not null then
        lista := lista || jsonb_build_object('codigo', codigo, 'horas', horas);
      end if;
    end loop;
  else
    foreach linea in array regexp_split_to_array(texto, E'\\r?\\n') loop
      -- «noviembre 2026;Código;7,00» o «Código;7,00» (lo que devuelve el atajo
      -- que lee una captura con Apple Intelligence)
      columnas := regexp_split_to_array(btrim(linea), '\s*;\s*');
      n_col := coalesce(array_length(columnas, 1), 0);
      if n_col >= 2 and columnas[n_col] ~ '^-?[0-9]+([.,][0-9]+)?$' and btrim(columnas[n_col - 1]) <> '' then
        if n_col >= 3 and v_mes is null then
          partes := regexp_match(lower(columnas[1]), '(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\D*([0-9]{4})');
          if partes is not null then
            v_mes := array_position(nombres, partes[1]);
            v_anio := partes[2]::integer;
          end if;
        end if;
        lista := lista || jsonb_build_object('codigo', btrim(columnas[n_col - 1]), 'horas', replace(columnas[n_col], ',', '.')::double precision);
        continue;
      end if;
      partes := regexp_match(btrim(linea), '^(.+?)\s*[:=\t]\s*(-?[0-9]+(?:[.,][0-9]+)?)\s*h?$');
      if partes is not null then
        lista := lista || jsonb_build_object('codigo', btrim(partes[1]), 'horas', replace(partes[2], ',', '.')::double precision);
      end if;
    end loop;
  end if;

  if jsonb_array_length(lista) = 0 then
    raise exception 'No hay códigos de pago en los datos';
  end if;
  if v_mes is null or v_anio is null then
    v_mes := extract(month from (now() at time zone 'Europe/Madrid') - interval '1 month')::integer;
    v_anio := extract(year from (now() at time zone 'Europe/Madrid') - interval '1 month')::integer;
  end if;
  if v_mes < 1 or v_mes > 12 or v_anio < 2000 or v_anio > 2100 then
    raise exception 'Mes o año no válidos';
  end if;

  delete from public.registros_horas r
  where r.user_id = usuario and r.anio = v_anio and r.mes = v_mes;
  insert into public.registros_horas (user_id, anio, mes, codigo, horas_decimales, importado_en)
  select usuario, v_anio, v_mes, x ->> 'codigo', (x ->> 'horas')::double precision, ahora
  from jsonb_array_elements(lista) x;
  get diagnostics n = row_count;

  return jsonb_build_object(
    'ok', true,
    'mes', v_mes, 'anio', v_anio, 'codigos', n,
    'mensaje', initcap(nombres[v_mes]) || ' ' || v_anio || ': ' || n || case when n = 1 then ' código guardado' else ' códigos guardados' end
  );
end;
$$;
revoke all on function public.timical_importar_horas(uuid, text, integer, integer) from public, anon, authenticated;

create or replace function public.importar_horas_con_token(p_token text, p_datos text, p_mes integer default null, p_anio integer default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  usuario uuid;
begin
  if p_token is null or length(p_token) < 20 then
    raise exception 'Clave no válida';
  end if;
  select user_id into usuario
  from public.tokens_atajo
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if usuario is null then
    raise exception 'Clave no válida';
  end if;
  return public.timical_importar_horas(usuario, p_datos, p_mes, p_anio);
end;
$$;
revoke all on function public.importar_horas_con_token(text, text, integer, integer) from public;
grant execute on function public.importar_horas_con_token(text, text, integer, integer) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Descargar el calendario de suscripción (.ics) del trabajo.
-- El navegador no puede descargarlo directamente (CORS), así que lo hace
-- la base de datos. Solo descarga la URL guardada en tus ajustes.
-- ---------------------------------------------------------------------
drop function if exists public.descargar_ics();
create or replace function public.descargar_ics(p_tipo text default 'trabajo')
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  clave text;
  url text;
  respuesta extensions.http_response;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  clave := case p_tipo
    when 'trabajo' then 'icsUrl'
    when 'vacaciones' then 'icsUrlVacaciones'
    when 'festivos' then 'icsUrlFestivos'
  end;
  if clave is null then
    raise exception 'Calendario desconocido';
  end if;
  select trim(datos ->> clave) into url from public.ajustes where user_id = auth.uid();
  if url is null or url = '' then
    raise exception 'No hay URL para este calendario en Ajustes';
  end if;
  url := regexp_replace(url, '^webcals?://', 'https://', 'i');
  if url !~* '^https?://' then
    raise exception 'La URL del calendario no es válida';
  end if;

  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '20');
  respuesta := extensions.http_get(url);
  if respuesta.status <> 200 then
    raise exception 'El calendario respondió con el código %', respuesta.status;
  end if;
  return respuesta.content;
end;
$$;
revoke all on function public.descargar_ics(text) from public, anon;
grant execute on function public.descargar_ics(text) to authenticated;

-- Festivos de una localidad (API pública de Calendarios Nacionales).
-- Solo se puede pedir a ese servicio y con rutas de su API.
create or replace function public.descargar_festivos(p_ruta text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  respuesta extensions.http_response;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  if p_ruta !~ '^/[0-9]{4}/[a-z0-9/_-]+\.json$' then
    raise exception 'Ruta no válida';
  end if;
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '20');
  respuesta := extensions.http_get('https://calendariosnacionales.com/es/v1' || p_ruta);
  if respuesta.status <> 200 then
    raise exception 'El servicio de festivos respondió con el código %', respuesta.status;
  end if;
  return respuesta.content;
end;
$$;
revoke all on function public.descargar_festivos(text) from public, anon;
grant execute on function public.descargar_festivos(text) to authenticated;

-- ---------------------------------------------------------------------
-- Para que Supabase no pause el proyecto si pasas unos días sin usarlo
-- (lo llama cada día una tarea de GitHub).
-- ---------------------------------------------------------------------
create or replace function public.mantener_activo()
returns text
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1 from public.ajustes limit 1;
  return 'ok';
end;
$$;
revoke all on function public.mantener_activo() from public;
grant execute on function public.mantener_activo() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Calendario de suscripción: tus turnos, días libres, festivos y (si
-- quieres) fichajes, para verlos en la app Calendario. Se lee con la
-- clave personal creada en Ajustes > Calendarios; la app de Calendario
-- lo vuelve a pedir sola cada cierto tiempo.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'text/calendar') then
    create domain "text/calendar" as text;
  end if;
end $$;

create or replace function public.timical_ics_texto(t text)
returns text
language sql
immutable
as $$
  select replace(replace(replace(replace(coalesce(t, ''), '\', '\\'), ';', '\;'), ',', '\,'), E'\n', '\n');
$$;

create or replace function public.calendario_ics(p_token text)
returns "text/calendar"
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  usuario uuid;
  ajustes_usuario jsonb;
  opciones jsonb;
  zona text;
  desde date := (now() - interval '13 months')::date;
  hasta date := (now() + interval '15 months')::date;
  sello text := to_char(now() at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"');
  lineas text[] := array[
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TimiCal//Web//ES', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', 'X-WR-CALNAME:TimiCal', 'X-PUBLISHED-TTL:PT1H',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H'
  ];
  r record;
  utc text := 'YYYYMMDD"T"HH24MISS"Z"';
begin
  if p_token is null or length(p_token) < 20 then
    raise exception 'Clave no válida';
  end if;
  select user_id into usuario from public.tokens_calendario
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  if usuario is null then
    raise exception 'Clave no válida';
  end if;

  select datos into ajustes_usuario from public.ajustes where user_id = usuario;
  ajustes_usuario := coalesce(ajustes_usuario, '{}'::jsonb);
  opciones := coalesce(ajustes_usuario -> 'exportar', '{}'::jsonb);
  zona := coalesce(nullif(ajustes_usuario ->> 'zona', ''), 'Europe/Madrid');

  -- Turnos del calendario del trabajo
  if coalesce((opciones ->> 'turnos')::boolean, true) then
    for r in
      select fecha, inicio, fin, minutos_trabajo from public.jornadas_previstas
      where user_id = usuario and fecha between desde and hasta and inicio is not null and fin is not null
    loop
      lineas := lineas || array[
        'BEGIN:VEVENT',
        'UID:turno-' || r.fecha || '@timical',
        'DTSTAMP:' || sello,
        'DTSTART:' || to_char(r.inicio at time zone 'UTC', utc),
        'DTEND:' || to_char(r.fin at time zone 'UTC', utc),
        'SUMMARY:Turno',
        'DESCRIPTION:' || timical_ics_texto((r.minutos_trabajo / 60) || ' h ' || lpad((r.minutos_trabajo % 60)::text, 2, '0') || ' min de trabajo'),
        'TRANSP:OPAQUE',
        'END:VEVENT'
      ];
    end loop;
  end if;

  -- Días libres (a mano y del calendario de vacaciones)
  if coalesce((opciones ->> 'libres')::boolean, true) then
    for r in
      select fecha, tipo from public.dias_libres
      where user_id = usuario and fecha between desde and hasta
    loop
      lineas := lineas || array[
        'BEGIN:VEVENT',
        'UID:libre-' || r.tipo || '-' || r.fecha || '@timical',
        'DTSTAMP:' || sello,
        'DTSTART;VALUE=DATE:' || to_char(r.fecha, 'YYYYMMDD'),
        'DTEND;VALUE=DATE:' || to_char(r.fecha + 1, 'YYYYMMDD'),
        'SUMMARY:' || case r.tipo
          when 'vacaciones' then 'Vacaciones'
          when 'finDeSemana' then 'Fin de semana libre'
          when 'festivo' then 'Compensación de festivos'
          else 'Cierre especial' end,
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      ];
    end loop;
  end if;

  -- Festivos (localidad, calendario de festivos y los puestos a mano)
  if coalesce((opciones ->> 'festivos')::boolean, true) then
    for r in
      with todos as (
        select (e ->> 'fecha')::date as fecha, e ->> 'nombre' as nombre, 2 as prioridad
        from jsonb_array_elements(
          coalesce(ajustes_usuario -> 'festivosLocalidad', '[]'::jsonb)
          || coalesce(ajustes_usuario -> 'festivosCalendario', '[]'::jsonb)) e
        union all
        select fecha, nullif(titulo, ''), 1 from public.festivos_personalizados
        where user_id = usuario and not eliminado
      ), quitados as (
        select fecha from public.festivos_personalizados where user_id = usuario and eliminado
      )
      select distinct on (fecha) fecha, coalesce(nombre, 'Festivo') as nombre from todos
      where fecha between desde and hasta and fecha not in (select fecha from quitados)
      order by fecha, prioridad
    loop
      lineas := lineas || array[
        'BEGIN:VEVENT',
        'UID:festivo-' || r.fecha || '@timical',
        'DTSTAMP:' || sello,
        'DTSTART;VALUE=DATE:' || to_char(r.fecha, 'YYYYMMDD'),
        'DTEND;VALUE=DATE:' || to_char(r.fecha + 1, 'YYYYMMDD'),
        'SUMMARY:' || timical_ics_texto(r.nombre),
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      ];
    end loop;
  end if;

  -- Fichajes (desactivado si no se elige)
  if coalesce((opciones ->> 'fichajes')::boolean, false) then
    for r in
      select id, hora_inicio, hora_fin, tipo, periodo from public.fichajes
      where user_id = usuario and fecha between desde and hasta and hora_inicio is not null and hora_fin is not null
    loop
      lineas := lineas || array[
        'BEGIN:VEVENT',
        'UID:fichaje-' || r.id || '@timical',
        'DTSTAMP:' || sello,
        'DTSTART:' || to_char(r.hora_inicio at time zone 'UTC', utc),
        'DTEND:' || to_char(r.hora_fin at time zone 'UTC', utc),
        'SUMMARY:' || timical_ics_texto('Fichado · ' || coalesce(r.periodo, r.tipo)),
        'TRANSP:TRANSPARENT',
        'END:VEVENT'
      ];
    end loop;
  end if;

  lineas := lineas || array['END:VCALENDAR'];
  return array_to_string(lineas, E'\r\n') || E'\r\n';
end;
$$;
revoke all on function public.calendario_ics(text) from public;
grant execute on function public.calendario_ics(text) to anon, authenticated;

-- Que la API vea al momento las tablas y funciones nuevas.
notify pgrst, 'reload schema';
