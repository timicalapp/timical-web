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

-- Clave para fichar desde Atajos. Solo se guarda su huella (hash), nunca
-- la clave en sí.
create table if not exists public.tokens_atajo (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token_hash text not null unique,
  creado timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Seguridad: cada persona solo ve lo suyo
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'fichajes', 'jornadas_previstas', 'dias_libres', 'festivos_personalizados',
    'objetivos', 'registros_horas', 'ajustes', 'tokens_atajo', 'revisiones_turnos'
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
           jsonb_array_elements(coalesce(a.datos -> 'festivosLocalidad', '[]'::jsonb)) e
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
-- Descargar el calendario de suscripción (.ics) del trabajo.
-- El navegador no puede descargarlo directamente (CORS), así que lo hace
-- la base de datos. Solo descarga la URL guardada en tus ajustes.
-- ---------------------------------------------------------------------
create or replace function public.descargar_ics()
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  url text;
  respuesta extensions.http_response;
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  select trim(datos ->> 'icsUrl') into url from public.ajustes where user_id = auth.uid();
  if url is null or url = '' then
    raise exception 'No hay URL de calendario en Ajustes';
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
revoke all on function public.descargar_ics() from public, anon;
grant execute on function public.descargar_ics() to authenticated;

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
