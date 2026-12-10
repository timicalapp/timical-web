// Sincroniza el calendario de suscripción del trabajo con las jornadas
// previstas (Services/JornadasPrevistas.swift).
import * as api from './api.js';
import { leerIcs } from './ics.js';
import { isoDia, hoyIso } from './util.js';

/** Minutos a trabajar según la duración del evento, ya sin el descanso. */
export function minutosTrabajo(duracion) {
  if (duracion <= 360) return duracion;
  if (duracion <= 480) return duracion - 30;
  return duracion - 60;
}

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

let sincronizando = null;

/**
 * Descarga el calendario y guarda/actualiza las jornadas previstas.
 * - Los días pasados nunca se borran (la empresa quita los eventos antiguos).
 * - Un turno futuro que ya no está se borra, pero solo si el calendario trae
 *   algún turno futuro (si viene vacío por un fallo, no se toca nada).
 */
export function sincronizar() {
  if (!sincronizando) {
    sincronizando = hacerSincronizacion().finally(() => { sincronizando = null; });
  }
  return sincronizando;
}

async function hacerSincronizacion() {
  const ajustes = await api.leerAjustes();
  if (!ajustes.icsUrl) return { sinUrl: true };

  let texto;
  try {
    texto = await api.descargarCalendario();
  } catch (error) {
    await api.guardarAjustes({
      calendarioError: error.message || String(error),
      calendarioErrorFecha: new Date().toISOString()
    });
    throw new Error(`No se pudo descargar el calendario: ${error.message || error}. Si la URL ha caducado, pega la nueva en Ajustes.`);
  }

  const ahora = new Date();
  const anio = ahora.getFullYear();
  const desde = new Date(anio - 1, 0, 1);
  const hasta = new Date(anio + 2, 0, 1);
  const eventos = leerIcs(texto, { hasta }).filter((e) => e.inicio >= desde && e.inicio < hasta);
  const turnos = turnosPorDia(eventos, ajustes);

  const filas = [...turnos.values()].map((t) => ({
    fecha: t.dia,
    minutos_trabajo: minutosTrabajo(t.minutos),
    minutos_evento: t.minutos,
    importado_en: null,
    inicio: t.inicio.toISOString(),
    fin: t.fin.toISOString()
  }));
  await api.guardarJornadas(filas);

  // Turnos quitados del calendario (solo de mañana en adelante).
  const hoy = hoyIso();
  const hayFuturos = filas.some((f) => f.fecha >= hoy);
  let quitados = 0;
  if (hayFuturos) {
    const guardadas = await api.jornadasEntre(hoy, isoDia(hasta));
    const sobran = guardadas
      .filter((j) => j.fecha > hoy && !turnos.has(j.fecha) && !j.importado_en && j.inicio)
      .map((j) => j.fecha);
    if (sobran.length) {
      await api.borrarJornadas(sobran);
      quitados = sobran.length;
    }
  }

  await api.guardarAjustes({
    ultimaSincronizacion: ahora.toISOString(),
    calendarioError: null,
    calendarioEventos: eventos.length,
    calendarioTurnos: filas.length
  });
  return { eventos: eventos.length, turnos: filas.length, quitados };
}

/** Sincroniza si hace más de unas horas de la última vez. */
export async function sincronizarSiToca(horas = 6) {
  const ajustes = await api.leerAjustes();
  if (!ajustes.icsUrl) return null;
  const ultima = ajustes.ultimaSincronizacion ? new Date(ajustes.ultimaSincronizacion) : null;
  if (ultima && Date.now() - ultima.getTime() < horas * 3600 * 1000) return null;
  return sincronizar();
}
