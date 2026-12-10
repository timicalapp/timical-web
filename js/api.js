// Todo lo que habla con Supabase pasa por aquí.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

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
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

// ---------------------------------------------------------------------
// Ajustes (una fila por persona con un JSON)
// ---------------------------------------------------------------------

let cacheAjustes = null;

export async function leerAjustes({ forzar = false } = {}) {
  if (cacheAjustes && !forzar) return cacheAjustes;
  const fila = comprobar(await supabase.from('ajustes').select('datos').maybeSingle());
  cacheAjustes = fila?.datos ?? {};
  return cacheAjustes;
}

/** Mezcla los cambios con lo que ya había y lo guarda. */
export async function guardarAjustes(cambios) {
  const actuales = await leerAjustes();
  const datos = { ...actuales, ...cambios };
  comprobar(await supabase.from('ajustes').upsert({ datos, actualizado: new Date().toISOString() }));
  cacheAjustes = datos;
  return datos;
}

export function olvidarCache() {
  cacheAjustes = null;
}

// ---------------------------------------------------------------------
// Fichajes
// ---------------------------------------------------------------------

export async function fichar() {
  return comprobar(await supabase.rpc('fichar'));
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

export async function descargarCalendario() {
  return comprobar(await supabase.rpc('descargar_ics'));
}

// ---------------------------------------------------------------------
// Días libres, festivos y objetivos
// ---------------------------------------------------------------------

export async function diasLibresEntre(desde, hasta) {
  return todas(() => supabase.from('dias_libres').select('*')
    .gte('fecha', desde).lte('fecha', hasta).order('fecha'));
}

export async function anadirDiasLibres(filas) {
  comprobar(await supabase.from('dias_libres').upsert(filas));
}

export async function borrarDiaLibre(fecha, tipo) {
  comprobar(await supabase.from('dias_libres').delete().eq('fecha', fecha).eq('tipo', tipo));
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
  const fila = comprobar(await supabase.from('objetivos').select('*').eq('anio', anio).maybeSingle());
  return fila ?? {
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

export async function hayClaveAtajo() {
  const fila = comprobar(await supabase.from('tokens_atajo').select('creado').maybeSingle());
  return fila?.creado ?? null;
}

export async function crearClaveAtajo() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const clave = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const huella = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clave));
  const hex = [...new Uint8Array(huella)].map((b) => b.toString(16).padStart(2, '0')).join('');
  comprobar(await supabase.from('tokens_atajo').upsert({ token_hash: hex, creado: new Date().toISOString() }));
  return clave;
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
  'objetivos', 'registros_horas'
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
