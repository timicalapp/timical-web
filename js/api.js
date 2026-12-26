// Todo lo que habla con Supabase pasa por aquí.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { esFalloDeRed } from './cola.js';

export const configurado = !SUPABASE_URL.startsWith('PON_AQUI') && !SUPABASE_KEY.startsWith('PON_AQUI');

export const supabase = configurado
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;

function comprobar({ data, error }) {
  if (error) throw error;
  return data;
}

// Supabase devuelve como mucho 1000 filas por consulta: se piden por páginas.
async function todas(consulta) {
  const pagina = 1000;
  let desde = 0;
  const filas = [];
  for (;;) {
    const lote = comprobar(await consulta().range(desde, desde + pagina - 1));
    filas.push(...lote);
    if (lote.length < pagina) return filas;
    desde += pagina;
  }
}

// ---------------------------------------------------------------------
// Sesión
// ---------------------------------------------------------------------

export async function usuarioActual() {
  // Sin conexión, Supabase intenta renovar la sesión durante medio minuto: se
  // usa la guardada, para poder abrir la app y fichar.
  if (navigator.onLine === false) return usuarioGuardado();
  let reloj;
  const espera = new Promise((r) => { reloj = setTimeout(() => r('tarda'), 5000); });
  const r = await Promise.race([supabase.auth.getSession(), espera]);
  clearTimeout(reloj);
  if (r === 'tarda') return usuarioGuardado();
  if (r.data.session) return r.data.session.user;
  return r.error && esFalloDeRed(r.error) ? usuarioGuardado() : null;
}

function usuarioGuardado() {
  try {
    const id = new URL(SUPABASE_URL).hostname.split('.')[0];
    return JSON.parse(localStorage.getItem(`sb-${id}-auth-token`) || 'null')?.user ?? null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------
// Ajustes (una fila por persona con un JSON)
// ---------------------------------------------------------------------

let cacheAjustes = null;
/** Guarda los ajustes leídos y avisa a quien los enseña (el globo de la barra). */
function fijarAjustes(datos) {
  cacheAjustes = datos ?? {};
  document.dispatchEvent(new CustomEvent('ajustes', { detail: cacheAjustes }));
  return cacheAjustes;
}
const faltaFuncion = (error) => error?.code === 'PGRST202' || /Could not find the function/i.test(error?.message || '');

export async function leerAjustes({ forzar = false } = {}) {
  if (cacheAjustes && !forzar) return cacheAjustes;
  const fila = comprobar(await supabase.from('ajustes').select('datos').maybeSingle());
  return fijarAjustes(fila?.datos);
}

/**
 * Guarda solo lo que cambia. La base de datos lo mezcla con lo que haya en ese
 * momento, así dos dispositivos abiertos a la vez no se pisan los ajustes.
 */
export async function guardarAjustes(cambios) {
  const { ajustesApp, ...resto } = cambios;
  let quitar = [];
  // ajustesApp entero (al restaurar una copia): sustituye al que hubiera.
  if (ajustesApp) quitar = Object.keys((await leerAjustes({ forzar: true })).ajustesApp ?? {}).filter((k) => !(k in ajustesApp));
  return fusionar(resto, ajustesApp ?? null, quitar);
}

/** Cambia claves sueltas de ajustesApp (los ajustes de la app); null = borrarla. */
export async function guardarAjustesApp(cambios) {
  const entradas = Object.entries(cambios);
  return fusionar({}, Object.fromEntries(entradas.filter(([, v]) => v != null)), entradas.filter(([, v]) => v == null).map(([k]) => k));
}

async function fusionar(cambios, app, quitar) {
  const { data, error } = await supabase.rpc('fusionar_ajustes', { p_cambios: cambios, p_app: app, p_app_quitar: app ? quitar : null });
  if (!error) return fijarAjustes(data);
  if (!faltaFuncion(error)) throw error;
  // Base de datos sin actualizar todavía: como antes, pero sobre lo último guardado.
  const actuales = await leerAjustes({ forzar: true });
  const datos = { ...actuales, ...cambios };
  if (app) {
    datos.ajustesApp = { ...(actuales.ajustesApp ?? {}), ...app };
    for (const k of quitar) delete datos.ajustesApp[k];
  }
  comprobar(await supabase.from('ajustes').upsert({ datos, actualizado: new Date().toISOString() }));
  return fijarAjustes(datos);
}

export function olvidarCache() {
  cacheAjustes = null;
}

// ---------------------------------------------------------------------
// Fichajes
// ---------------------------------------------------------------------

/**
 * Ficha la entrada o la salida. id: el de este toque (repetirlo no ficha dos
 * veces). momento: solo si se hizo sin conexión. esperado: 'entrada' o 'salida'.
 */
export async function fichar({ id, momento = null, esperado = null }) {
  const { data, error } = await supabase
    .rpc('fichar_web', { p_id: id, p_momento: momento, p_esperado: esperado })
    .abortSignal(AbortSignal.timeout(12000));
  if (!error) return data;
  if (!faltaFuncion(error)) throw error;
  if (momento) throw new Error('Falta actualizar la base de datos para enviar este fichaje.');
  return comprobar(await supabase.rpc('fichar'));
}

/** Deshace el último toque: borra la entrada o vuelve a abrir el tramo. */
export async function deshacerFichar(r) {
  if (r.accion === 'entrada') {
    comprobar(await supabase.from('fichajes').delete().eq('id', r.id).is('hora_fin', null));
  } else {
    const cambio = { hora_fin: null, horas_trabajadas: 0 };
    if ('periodo_anterior' in r) cambio.periodo = r.periodo_anterior;
    comprobar(await supabase.from('fichajes').update(cambio).eq('id', r.id).eq('hora_fin', r.hora));
  }
}

/** ¿Hay algún fichaje anterior a ese día? */
export async function hayFichajesAntes(fecha) {
  return comprobar(await supabase.from('fichajes').select('id').lt('fecha', fecha).limit(1)).length > 0;
}

export async function fichajesEntre(desde, hasta) {
  return todas(() => supabase.from('fichajes').select('*')
    .gte('fecha', desde).lte('fecha', hasta)
    .order('fecha').order('hora_inicio', { nullsFirst: true }));
}

export async function guardarFichaje(fichaje) {
  const { id, ...resto } = fichaje;
  if (id) {
    return comprobar(await supabase.from('fichajes').update(resto).eq('id', id).select().single());
  }
  return comprobar(await supabase.from('fichajes').insert(resto).select().single());
}

export async function borrarFichaje(id) {
  comprobar(await supabase.from('fichajes').delete().eq('id', id));
}

// ---------------------------------------------------------------------
// Jornadas previstas
// ---------------------------------------------------------------------

export async function jornadasEntre(desde, hasta) {
  return todas(() => supabase.from('jornadas_previstas').select('*')
    .gte('fecha', desde).lte('fecha', hasta).order('fecha'));
}

export async function guardarJornadas(filas) {
  for (let i = 0; i < filas.length; i += 500) {
    comprobar(await supabase.from('jornadas_previstas').upsert(filas.slice(i, i + 500)));
  }
}

export async function borrarJornadas(fechas) {
  for (let i = 0; i < fechas.length; i += 200) {
    comprobar(await supabase.from('jornadas_previstas').delete().in('fecha', fechas.slice(i, i + 200)));
  }
}

/** Descarga un calendario por URL: 'trabajo', 'vacaciones' o 'festivos'. */
export async function descargarCalendario(tipo = 'trabajo') {
  return comprobar(await supabase.rpc('descargar_ics', { p_tipo: tipo }));
}

/** Pide una ruta de la API de Calendarios Nacionales (a través de la base de datos). */
export async function descargarFestivosApi(ruta) {
  const texto = comprobar(await supabase.rpc('descargar_festivos', { p_ruta: ruta }));
  return JSON.parse(texto);
}

// ---------------------------------------------------------------------
// Días libres, festivos y objetivos
// ---------------------------------------------------------------------

export async function diasLibresEntre(desde, hasta) {
  return todas(() => supabase.from('dias_libres').select('*')
    .gte('fecha', desde).lte('fecha', hasta).order('fecha'));
}

/** Permisos y ausencias que tocan el periodo. */
export async function ausenciasEntre(desde, hasta) {
  try {
    return await todas(() => supabase.from('ausencias').select('*')
      .lte('desde', hasta).gte('hasta', desde).order('desde'));
  } catch (error) {
    // Mientras la base de datos no tenga la tabla, la app sigue funcionando.
    if (error.code === '42P01' || error.code === 'PGRST205') return [];
    throw error;
  }
}

export async function guardarAusencia(fila) {
  const tabla = supabase.from('ausencias');
  comprobar(await (fila.id ? tabla.update(fila).eq('id', fila.id) : tabla.insert(fila)));
}

export async function borrarAusencia(id) {
  comprobar(await supabase.from('ausencias').delete().eq('id', id));
}

export async function anadirDiasLibres(filas) {
  comprobar(await supabase.from('dias_libres').upsert(filas));
}

export async function borrarDiaLibre(fecha, tipo) {
  comprobar(await supabase.from('dias_libres').delete().eq('fecha', fecha).eq('tipo', tipo));
}

/**
 * Sustituye los días libres que vienen del calendario de vacaciones. Los
 * añadidos a mano no se tocan (si coinciden, se quedan como manuales).
 */
export async function reemplazarLibresCalendario(filas) {
  const usuario = await usuarioActual();
  comprobar(await supabase.from('dias_libres').delete().eq('user_id', usuario.id).eq('origen', 'calendario'));
  for (let i = 0; i < filas.length; i += 500) {
    comprobar(await supabase.from('dias_libres')
      .upsert(filas.slice(i, i + 500), { onConflict: 'user_id,fecha,tipo', ignoreDuplicates: true }));
  }
}

/** Guarda días importados de un PDF; los que ya estén no se repiten. */
export async function anadirDiasImportados(filas) {
  for (let i = 0; i < filas.length; i += 500) {
    comprobar(await supabase.from('dias_libres')
      .upsert(filas.slice(i, i + 500), { onConflict: 'user_id,fecha,tipo', ignoreDuplicates: true }));
  }
}

/** Borra los días importados de PDF: de una importación concreta o de unos años. */
export async function borrarDiasImportados({ origen = null, anios = [] } = {}) {
  const usuario = await usuarioActual();
  if (origen) {
    comprobar(await supabase.from('dias_libres').delete().eq('user_id', usuario.id).eq('origen', origen));
    return;
  }
  for (const anio of anios) {
    comprobar(await supabase.from('dias_libres').delete().eq('user_id', usuario.id)
      .like('origen', 'pdf:%').gte('fecha', `${anio}-01-01`).lte('fecha', `${anio}-12-31`));
  }
}

export async function festivosEntre(desde, hasta) {
  return todas(() => supabase.from('festivos_personalizados').select('*')
    .gte('fecha', desde).lte('fecha', hasta).order('fecha'));
}

export async function guardarFestivo(fila) {
  return comprobar(await supabase.from('festivos_personalizados').insert(fila).select().single());
}

export async function borrarFestivo(id) {
  comprobar(await supabase.from('festivos_personalizados').delete().eq('id', id));
}

export async function objetivosDe(anio) {
  const filas = comprobar(await supabase.from('objetivos').select('*')) ?? [];
  // Un año sin guardar hereda los del último año anterior que sí lo esté.
  const fila = filas.filter((f) => f.anio <= anio).sort((a, b) => b.anio - a.anio)[0];
  return fila ? { ...fila, anio } : {
    anio,
    horas_anuales: 1328,
    objetivo_festivos: 7,
    objetivo_dias_vacaciones: 25,
    objetivo_fines_de_semana: 10,
    objetivo_compensacion_festivos: 7,
    objetivo_cierre_especial: 3
  };
}

export async function guardarObjetivos(fila) {
  const { user_id, ...resto } = fila;
  comprobar(await supabase.from('objetivos').upsert(resto));
}

// ---------------------------------------------------------------------
// Clave para Atajos
// ---------------------------------------------------------------------

/** { creado, clave } de tu clave de Atajos, o null. clave es null si se creó antes de guardarse. */
export async function claveAtajo() {
  return comprobar(await supabase.from('tokens_atajo').select('creado, clave').maybeSingle()) ?? null;
}

export async function hayClaveAtajo() {
  return (await claveAtajo())?.creado ?? null;
}

export async function crearClaveAtajo() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const clave = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  const hex = [...new Uint8Array(huella)].map((b) => b.toString(16).padStart(2, '0')).join('');
  comprobar(await supabase.from('tokens_atajo').upsert({ token_hash: hex, clave, creado: new Date().toISOString() }));
  return clave;
}

export async function claveCalendario() {
  return comprobar(await supabase.from('tokens_calendario').select('creado, clave').maybeSingle()) ?? null;
}

export async function hayClaveCalendario() {
  return (await claveCalendario())?.creado ?? null;
}

/** Crea la clave del calendario de suscripción y devuelve su dirección. */
export async function crearClaveCalendario() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const clave = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  const hex = [...new Uint8Array(huella)].map((b) => b.toString(16).padStart(2, '0')).join('');
  comprobar(await supabase.from('tokens_calendario').upsert({ token_hash: hex, clave, creado: new Date().toISOString() }));
  return clave;
}

export async function borrarClaveCalendario() {
  const usuario = await usuarioActual();
  comprobar(await supabase.from('tokens_calendario').delete().eq('user_id', usuario.id));
}

export async function borrarClaveAtajo() {
  const usuario = await usuarioActual();
  comprobar(await supabase.from('tokens_atajo').delete().eq('user_id', usuario.id));
}

// ---------------------------------------------------------------------
// Copias de seguridad: leer y borrar todo
// ---------------------------------------------------------------------

export const TABLAS = [
  'fichajes', 'jornadas_previstas', 'dias_libres', 'festivos_personalizados',
  'objetivos', 'registros_horas', 'revisiones_turnos'
];

export async function leerTabla(tabla) {
  return todas(() => supabase.from(tabla).select('*'));
}

export async function insertarFilas(tabla, filas, { upsert = false } = {}) {
  for (let i = 0; i < filas.length; i += 500) {
    const lote = filas.slice(i, i + 500);
    comprobar(await (upsert ? supabase.from(tabla).upsert(lote) : supabase.from(tabla).insert(lote)));
  }
}

export async function vaciarTabla(tabla) {
  const usuario = await usuarioActual();
  comprobar(await supabase.from(tabla).delete().eq('user_id', usuario.id));
}

// ---------------------------------------------------------------------
// Revisiones de turnos
// ---------------------------------------------------------------------

function avisarSiFaltaTabla(error) {
  if (error && /revisiones_turnos/.test(error.message || '') && /does not exist|schema cache|not find/i.test(error.message || '')) {
    throw new Error('Falta actualizar la base de datos: vuelve a ejecutar supabase/schema.sql en el SQL Editor de Supabase.');
  }
  if (error) throw error;
}

/** Las revisiones guardadas (forma de la app), de más reciente a más antigua. */
export async function revisiones() {
  const { data, error } = await supabase.from('revisiones_turnos')
    .select('id, hecha, clave, datos').order('hecha', { ascending: false }).limit(60);
  avisarSiFaltaTabla(error);
  return data.map((f) => ({ ...f.datos, _fila: f.id }));
}

export async function revision(idFila) {
  const { data, error } = await supabase.from('revisiones_turnos').select('id, datos').eq('id', idFila).maybeSingle();
  avisarSiFaltaTabla(error);
  return data ? { ...data.datos, _fila: data.id } : null;
}

/** Guarda una revisión y deja como mucho 30, como la app. */
export async function guardarRevision(datos) {
  const { data, error } = await supabase.from('revisiones_turnos')
    .insert({ hecha: datos.hecha, clave: datos.clave ?? null, datos }).select('id').single();
  avisarSiFaltaTabla(error);
  const { data: todas } = await supabase.from('revisiones_turnos').select('id').order('hecha', { ascending: false });
  const sobran = (todas ?? []).slice(30).map((f) => f.id);
  if (sobran.length) await supabase.from('revisiones_turnos').delete().in('id', sobran);
  return data.id;
}

export async function borrarRevision(idFila) {
  comprobar(await supabase.from('revisiones_turnos').delete().eq('id', idFila));
}

// ---------------------------------------------------------------------
// Horas oficiales (por código de pago)
// ---------------------------------------------------------------------

export async function registrosHoras() {
  return comprobar(await supabase.from('registros_horas').select('*').order('anio').order('mes').order('codigo'));
}

export async function guardarRegistroHoras(fila) {
  const { id, ...datos } = fila;
  if (id) return comprobar(await supabase.from('registros_horas').update(datos).eq('id', id).select().single());
  return comprobar(await supabase.from('registros_horas').insert(datos).select().single());
}

export async function borrarRegistrosHoras(ids) {
  if (!ids.length) return;
  comprobar(await supabase.from('registros_horas').delete().in('id', ids));
}

/** Guarda los códigos de un mes; con sustituir, borra antes los que tuviera. */
export async function importarHorasMes(anio, mes, codigos, { sustituir = true } = {}) {
  const ahora = new Date().toISOString();
  if (sustituir) {
    comprobar(await supabase.from('registros_horas').delete().eq('anio', anio).eq('mes', mes));
  } else {
    const nombres = codigos.map((c) => c.codigo);
    if (nombres.length) comprobar(await supabase.from('registros_horas').delete().eq('anio', anio).eq('mes', mes).in('codigo', nombres));
  }
  const filas = codigos.map((c) => ({ anio, mes, codigo: c.codigo, horas_decimales: c.horas, importado_en: ahora }));
  if (filas.length) comprobar(await supabase.from('registros_horas').insert(filas));
}

export async function deshacerUltimaImportacionHoras() {
  const [ultima] = comprobar(await supabase.from('registros_horas').select('importado_en').not('importado_en', 'is', null).order('importado_en', { ascending: false }).limit(1));
  if (!ultima) return 0;
  const borradas = comprobar(await supabase.from('registros_horas').delete().eq('importado_en', ultima.importado_en).select('id'));
  return borradas.length;
}

// ---------------------------------------------------------------------
// Gestionar datos (Views/Ajustes/GestionDatosView.swift)
// ---------------------------------------------------------------------

/** Todos los fichajes, solo con lo necesario para contar, borrar e importar sin duplicar. */
export async function fichajesResumidos() {
  return todas(() => supabase.from('fichajes').select('id, fecha, tipo, hora_inicio, hora_fin, importado_en').order('fecha'));
}

export async function borrarFichajes(ids) {
  for (let i = 0; i < ids.length; i += 200) {
    comprobar(await supabase.from('fichajes').delete().in('id', ids.slice(i, i + 200)));
  }
}

export async function insertarFichajes(filas) {
  for (let i = 0; i < filas.length; i += 500) {
    comprobar(await supabase.from('fichajes').insert(filas.slice(i, i + 500)));
  }
}

/** Pone la misma etiqueta (periodo) a varios fichajes. */
export async function etiquetarFichajes(ids, periodo) {
  for (let i = 0; i < ids.length; i += 200) {
    comprobar(await supabase.from('fichajes').update({ periodo }).in('id', ids.slice(i, i + 200)));
  }
}

/** ¿Hay algún fichaje? (sin descargarlos todos) */
export async function hayFichajes() {
  const filas = comprobar(await supabase.from('fichajes').select('id').limit(1));
  return filas.length > 0;
}
