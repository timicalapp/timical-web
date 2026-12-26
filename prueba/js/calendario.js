// Calendarios por URL (suscripción .ics) y festivos de tu localidad.
//
// - Trabajo: los turnos → jornadas previstas (Services/JornadasPrevistas.swift).
// - Vacaciones: Vacaciones, Fin de semana, Festivo/Compensación y Cierre o
//   Permiso especial → días libres (Models/TipoEventoVacaciones.swift).
// - Festivos: un calendario de festivos por URL y/o los de tu localidad
//   desde Calendarios Nacionales (Services/FestivosLocalidad.swift).
import * as api from './api.js';
import { leerIcs } from './ics.js';
import { isoDia, hoyIso, sumarDias, inicioDia } from './util.js';
import { minutosTrabajo, reglas as reglasDescanso } from './descansos.js';
import { detectar as detectarCambios, registrar as registrarCambios, lista as listaCambios } from './cambiosHorario.js';

/** ¿Este evento cuenta como turno? (CalendarService.pasaFiltroTrabajo) */
export function pasaFiltro(evento, ajustes) {
  const ignorarTodoElDia = ajustes.ignorarTodoElDia ?? true;
  if (ignorarTodoElDia && evento.todoElDia) return false;
  const palabras = (ajustes.filtroTexto || '')
    .split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (!palabras.length) return true;
  const texto = [evento.titulo, evento.lugar, evento.notas].join(' ').toLowerCase();
  return palabras.some((p) => texto.includes(p));
}

/** Primer turno de cada día, como hacía la app. */
export function turnosPorDia(eventos, ajustes) {
  const porDia = new Map();
  for (const e of eventos) {
    if (!pasaFiltro(e, ajustes)) continue;
    const dia = isoDia(e.inicio);
    const minutos = Math.round((e.fin - e.inicio) / 60000);
    if (minutos <= 0 || porDia.has(dia)) continue;
    porDia.set(dia, { dia, inicio: e.inicio, fin: e.fin, minutos, titulo: e.titulo });
  }
  return porDia;
}

/** Tipo de día libre según el título del evento (o null). */
export function tipoDeTitulo(titulo) {
  const t = String(titulo || '').toLowerCase();
  if (t.includes('vacaciones')) return 'vacaciones';
  if (t.includes('fin de semana')) return 'finDeSemana';
  if (t.includes('festivo') || t.includes('compensaci')) return 'festivo';
  if (t.includes('cierre especial') || t.includes('permiso especial')) return 'cierreEspecial';
  return null;
}

/** Los días (AAAA-MM-DD) que ocupa un evento. */
export function diasDeEvento(e) {
  const dias = [];
  let dia = inicioDia(e.inicio);
  // Fin excluido: un evento de todo el día del 3 al 5 son el 3 y el 4.
  const ultimo = e.fin > e.inicio ? new Date(e.fin.getTime() - 1) : e.inicio;
  while (dia <= ultimo && dias.length < 400) {
    dias.push(isoDia(dia));
    dia = sumarDias(dia, 1);
  }
  return dias;
}

// ---------------------------------------------------------------------
// Nombres de festivos de uso común (FestivosLocalidad.nombreComun)
// ---------------------------------------------------------------------

const NOMBRES_COMUNES = {
  'natividad del señor': 'Navidad',
  'epifanía del señor': 'Día de Reyes',
  'epifania del señor': 'Día de Reyes',
  'asunción de la virgen': 'La Asunción',
  'inmaculada concepción': 'La Inmaculada',
  'fiesta nacional de españa': 'Día de la Hispanidad',
  'fiesta del trabajo': 'Día del Trabajo',
  'día de la constitución española': 'Día de la Constitución',
  'santiago apóstol': 'Santiago',
  'santiago apóstol / día nacional de galicia': 'Día de Galicia',
  'san josé': 'San José',
  'fiesta local': 'Fiesta local'
};
const TROZOS_COMUNES = [
  ['la Natividad del Señor', 'Navidad'], ['la Epifanía del Señor', 'Reyes'],
  ['Natividad del Señor', 'Navidad'], ['Epifanía del Señor', 'Reyes'],
  ['Asunción de la Virgen', 'la Asunción'], ['asunción de la Virgen', 'la Asunción'],
  ['Día de la Constitución Española', 'Día de la Constitución'],
  ['Inmaculada Concepción', 'la Inmaculada'], ['Santiago Apóstol', 'Santiago']
];

export function nombreComun(nombre) {
  const limpio = String(nombre || '').trim();
  const comun = NOMBRES_COMUNES[limpio.toLowerCase()];
  if (comun) return comun;
  let r = limpio;
  for (const [oficial, c] of TROZOS_COMUNES) r = r.replaceAll(oficial, c);
  return r.replaceAll('a la la ', 'a la ').replaceAll('al la ', 'a la ');
}

/** Todos los festivos de una persona: día → nombre (los suyos mandan). */
export function mapaFestivos(ajustes, personalizados) {
  const mapa = new Map();
  for (const f of ajustes.festivosLocalidad ?? []) mapa.set(f.fecha, f.nombre || 'Festivo');
  for (const f of ajustes.festivosCalendario ?? []) if (!mapa.has(f.fecha)) mapa.set(f.fecha, f.nombre || 'Festivo');
  for (const f of personalizados) {
    if (f.eliminado) mapa.delete(f.fecha);
    else mapa.set(f.fecha, f.titulo || mapa.get(f.fecha) || 'Festivo');
  }
  return mapa;
}

// ---------------------------------------------------------------------
// Sincronizar
// ---------------------------------------------------------------------

function rango() {
  const anio = new Date().getFullYear();
  return { desde: new Date(anio - 1, 0, 1), hasta: new Date(anio + 2, 0, 1) };
}

async function descargar(tipo) {
  try {
    return await api.descargarCalendario(tipo);
  } catch (error) {
    const texto = error.message || String(error);
    throw new Error(/código 40[134]/.test(texto)
      ? 'La URL ya no funciona (puede haber caducado). Pega la nueva.'
      : texto);
  }
}

/** Calendario del trabajo → jornadas previstas (y cambios de horario). */
async function sincronizarTrabajo(ajustes) {
  const texto = await descargar('trabajo');
  const { desde, hasta } = rango();
  const eventos = leerIcs(texto, { hasta }).filter((e) => e.inicio >= desde && e.inicio < hasta);
  const turnos = turnosPorDia(eventos, ajustes);
  const descansos = reglasDescanso(ajustes);
  const filas = [...turnos.values()].map((t) => ({
    fecha: t.dia,
    minutos_trabajo: minutosTrabajo(t.minutos, t.dia, descansos),
    minutos_evento: t.minutos,
    importado_en: null,
    inicio: t.inicio.toISOString(),
    fin: t.fin.toISOString()
  }));

  // Lo guardado de hoy en adelante, antes de tocarlo: para los cambios de
  // horario y para saber qué turnos se han quitado.
  const hoy = hoyIso();
  const guardadas = await api.jornadasEntre(hoy, isoDia(hasta));
  const hayFuturos = filas.some((f) => f.fecha >= hoy);

  // Cambios de horario: solo si es el mismo calendario con el mismo filtro
  // que la vez anterior (si no, no serían cambios de verdad). Se apuntan
  // ANTES de tocar los turnos: si la app se cierra a medias, la próxima vez
  // se vuelven a detectar en vez de perderse.
  const firma = `${ajustes.ignorarTodoElDia ?? true}|${(ajustes.filtroTexto || '').trim().toLowerCase()}`;
  let nuevosCambios = 0;
  if (ajustes.cambiosFirma === firma) {
    const nuevos = detectarCambios({ guardadas, nuevas: turnos, hoy, hayFuturos });
    nuevosCambios = nuevos.length;
    if (nuevos.length) {
      const actuales = listaCambios(await api.leerAjustes({ forzar: true }));
      await api.guardarAjustes({ cambiosHorario: registrarCambios(actuales, nuevos) });
    }
  }
  await api.guardarJornadas(filas);

  // Turnos quitados del calendario: solo de mañana en adelante y solo si
  // el calendario trae algún turno futuro (si viene vacío por un fallo, no
  // se toca nada). Los días pasados nunca se borran.
  let quitados = 0;
  if (hayFuturos) {
    const sobran = guardadas
      .filter((j) => j.fecha > hoy && !turnos.has(j.fecha) && !j.importado_en && j.inicio)
      .map((j) => j.fecha);
    if (sobran.length) {
      await api.borrarJornadas(sobran);
      quitados = sobran.length;
    }
  }

  return { turnos: filas.length, quitados, firma, nuevosCambios };
}

/** Calendario de vacaciones → días libres (origen 'calendario'). */
async function sincronizarVacaciones() {
  const texto = await descargar('vacaciones');
  const { desde, hasta } = rango();
  const eventos = leerIcs(texto, { hasta }).filter((e) => e.fin > desde && e.inicio < hasta);
  const filas = new Map();
  let sinTipo = 0;
  for (const e of eventos) {
    const tipo = tipoDeTitulo(e.titulo);
    if (!tipo) { sinTipo++; continue; }
    for (const fecha of diasDeEvento(e)) filas.set(`${fecha}|${tipo}`, { fecha, tipo, origen: 'calendario' });
  }
  await api.reemplazarLibresCalendario([...filas.values()]);
  return { dias: filas.size, sinTipo };
}

/** Calendario de festivos por URL → lista guardada en ajustes. */
async function sincronizarFestivosUrl() {
  const texto = await descargar('festivos');
  const { desde, hasta } = rango();
  const lista = new Map();
  for (const e of leerIcs(texto, { hasta })) {
    if (e.fin <= desde || e.inicio >= hasta) continue;
    for (const fecha of diasDeEvento(e)) if (!lista.has(fecha)) lista.set(fecha, nombreComun(e.titulo) || 'Festivo');
  }
  const festivosCalendario = [...lista].sort(([a], [b]) => a.localeCompare(b)).map(([fecha, nombre]) => ({ fecha, nombre }));
  return { festivosCalendario };
}

// Calendarios Nacionales (https://calendariosnacionales.com/es/api/)
export const festivosApi = {
  async comunidades() {
    const r = await api.descargarFestivosApi(`/${new Date().getFullYear()}/comunidades.json`);
    return r.communities;
  },
  async provincias(comunidad) {
    const r = await api.descargarFestivosApi(`/${new Date().getFullYear()}/regiones/${comunidad}/provincias.json`);
    return r.provinces;
  },
  async municipios(comunidad, provincia) {
    const r = await api.descargarFestivosApi(`/${new Date().getFullYear()}/regiones/${comunidad}/provincias/${provincia}/localidades.json`);
    return r.municipalities.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  },
  async festivos(sel, anio) {
    const r = await api.descargarFestivosApi(`/${anio}/localidades/${sel.comunidad}/${sel.provincia}/${sel.municipio}.json`);
    const g = r.holidays ?? {};
    const items = g.calendar ?? [...(g.national ?? []), ...(g.regional ?? []), ...(g.provincial ?? []), ...(g.local ?? [])];
    const vistos = new Set();
    const lista = [];
    for (const it of items) {
      if (vistos.has(it.date)) continue;
      vistos.add(it.date);
      lista.push({ fecha: it.date, nombre: nombreComun(it.name), ambito: it.scope ?? '' });
    }
    return lista;
  }
};

/** Festivos de la localidad: año actual y siguiente (si ya está publicado). */
async function actualizarLocalidad(ajustes) {
  const sel = ajustes.localidad;
  const anio = new Date().getFullYear();
  const actual = await festivosApi.festivos(sel, anio);
  const siguiente = await festivosApi.festivos(sel, anio + 1).catch(() => []);
  const mismo = ajustes.localidadGuardada === sel.municipio;
  const anteriores = mismo ? (ajustes.festivosLocalidad ?? []).filter((f) => f.fecha < `${anio}-01-01`) : [];
  const festivosLocalidad = [...anteriores, ...actual, ...siguiente].sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { festivosLocalidad, localidadGuardada: sel.municipio, localidadActualizada: new Date().toISOString() };
}

let enMarcha = null;

/** Espera a que acabe la actualización en curso, si la hay (para no escribir a la vez). */
export const sinActualizar = () => (enMarcha ?? Promise.resolve()).catch(() => {});

/**
 * Actualiza todos los calendarios configurados. Cada uno por separado: si
 * uno falla (URL caducada), los demás siguen. Devuelve el resultado y los
 * errores de cada uno, y los guarda en los ajustes.
 */
export function sincronizar({ forzarLocalidad = false } = {}) {
  if (!enMarcha) enMarcha = sincronizarTodo(forzarLocalidad).finally(() => { enMarcha = null; });
  return enMarcha;
}

async function sincronizarTodo(forzarLocalidad) {
  const ajustes = await api.leerAjustes({ forzar: true });
  const cambios = { ultimaSincronizacion: new Date().toISOString() };
  const resultado = {};
  const errores = {};

  if (ajustes.icsUrl) {
    try {
      resultado.trabajo = await sincronizarTrabajo(ajustes);
      cambios.calendarioError = null;
      cambios.calendarioTurnos = resultado.trabajo.turnos;
      cambios.cambiosFirma = resultado.trabajo.firma;
    } catch (e) {
      errores.trabajo = cambios.calendarioError = e.message;
    }
  }
  if (ajustes.icsUrlVacaciones) {
    try {
      resultado.vacaciones = await sincronizarVacaciones();
      cambios.vacacionesError = null;
      cambios.vacacionesDias = resultado.vacaciones.dias;
    } catch (e) {
      errores.vacaciones = cambios.vacacionesError = e.message;
    }
  }
  if (ajustes.icsUrlFestivos) {
    try {
      const r = await sincronizarFestivosUrl();
      Object.assign(cambios, r, { festivosError: null });
      resultado.festivos = r.festivosCalendario.length;
    } catch (e) {
      errores.festivos = cambios.festivosError = e.message;
    }
  } else if (ajustes.festivosCalendario?.length) {
    cambios.festivosCalendario = [];
  }
  if (ajustes.localidad) {
    const ultima = ajustes.localidadActualizada ? new Date(ajustes.localidadActualizada) : null;
    const otroMes = !ultima || ultima.getMonth() !== new Date().getMonth() || ultima.getFullYear() !== new Date().getFullYear();
    if (forzarLocalidad || otroMes || ajustes.localidadGuardada !== ajustes.localidad.municipio) {
      try {
        Object.assign(cambios, await actualizarLocalidad(ajustes), { localidadError: null });
      } catch (e) {
        errores.localidad = cambios.localidadError = e.message;
      }
    }
  }

  await api.guardarAjustes(cambios);
  return { resultado, errores };
}

/** Sincroniza al abrir o volver a la app, salvo que se acabe de hacer. */
export async function sincronizarSiToca(minutos = 2) {
  const ajustes = await api.leerAjustes();
  if (!ajustes.icsUrl && !ajustes.icsUrlVacaciones && !ajustes.icsUrlFestivos && !ajustes.localidad) return null;
  const ultima = ajustes.ultimaSincronizacion ? new Date(ajustes.ultimaSincronizacion) : null;
  if (ultima && Date.now() - ultima.getTime() < minutos * 60 * 1000) return null;
  return sincronizar();
}
