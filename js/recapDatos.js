// Cifras del «Resumen del año», a partir de lo mismo que usa el Resumen.
import * as api from './api.js';
import { estadisticas, resumenAnual, rachaMasLarga } from './calculos.js';
import { tramosDe } from './revision.js';
import { abrirRecap } from './recap.js';
import { aviso, deIsoDia, isoDia, hoyIso, esDomingo } from './util.js';

/**
 * Año cuyo resumen se ofrece arriba del Resumen, según lo que se está mirando
 * (mes: 1 a 12). En «Mes», solo en diciembre y enero y al mirar ese diciembre o
 * ese enero. En «Año», el propio año si ya ha pasado (o en su diciembre).
 */
export function anioDestacado({ modo, anio, mes, hayDatos = false }, hoy = hoyIso()) {
  const anioHoy = Number(hoy.slice(0, 4)), mesHoy = Number(hoy.slice(5, 7));
  const temporada = mesHoy === 12 ? anioHoy : mesHoy === 1 ? anioHoy - 1 : null;
  if (modo === 'anio') return hayDatos && (anio < anioHoy || anio === temporada) ? anio : null;
  if (modo !== 'mes' || temporada == null) return null;
  const suDiciembre = anio === temporada && mes === 12;
  const suEnero = anio === temporada + 1 && mes === 1 && anio <= anioHoy;
  return suDiciembre || suEnero ? temporada : null;
}

const fechaDeMes = (dia) => deIsoDia(dia).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });

/** Turnos seguidos del mismo tipo (librar en medio no corta la tanda). */
function tandas(turnos) {
  const mejor = { manana: null, tarde: null };
  let actual = null;
  for (const [dia, tipo] of turnos) {
    if (actual?.tipo !== tipo) actual = { tipo, dias: 0, desde: dia };
    actual.dias++;
    actual.hasta = dia;
    if (!mejor[tipo] || actual.dias > mejor[tipo].dias) mejor[tipo] = { ...actual };
  }
  const texto = (t) => t && { dias: t.dias, desde: fechaDeMes(t.desde), hasta: fechaDeMes(t.hasta) };
  return { manana: texto(mejor.manana), tarde: texto(mejor.tarde) };
}

const reloj = (min) => `${Math.floor(min / 60) % 24}:${String(min % 60).padStart(2, '0')}`;
const SENALADOS = [['01-01', 'Año Nuevo'], ['01-06', 'Reyes'], ['12-24', 'Nochebuena'], ['12-25', 'Navidad'], ['12-31', 'Nochevieja']];

/** La entrada más temprana y la salida más tardía (una salida de madrugada cuenta como más tarde). */
function extremos(trabajo) {
  let entrada = null, salida = null;
  for (const f of trabajo) {
    const cero = deIsoDia(f.fecha);
    const minutos = (x) => Math.round((new Date(x) - cero) / 60000);
    const e = minutos(f.hora_inicio);
    if (!entrada || e < entrada.min) entrada = { min: e, dia: f.fecha };
    if (f.hora_fin) {
      const s = minutos(f.hora_fin);
      if (!salida || s > salida.min) salida = { min: s, dia: f.fecha };
    }
  }
  const texto = (x) => x && { hora: reloj(x.min), fecha: fechaDeMes(x.dia) };
  return { madrugon: texto(entrada), trasnoche: texto(salida) };
}

/** Días señalados: trabajado, libre, por llegar o de antes de empezar a fichar. */
function senalados(anio, dias, hoy = hoyIso()) {
  const primero = [...dias].sort()[0];
  return SENALADOS.map(([md, nombre]) => {
    const dia = `${anio}-${md}`;
    const estado = dias.has(dia) ? 'trabajado' : dia >= hoy ? 'pendiente' : !primero || dia < primero ? 'sinDatos' : 'libre';
    return { nombre, estado };
  });
}

export function datosRecap({ anio, fichajes, jornadas, diasLibres, objetivos, ausencias = [], tramosCierres = null }) {
  const desde = `${anio}-01-01`;
  const fin = `${anio}-12-31`;
  const hasta = hoyIso() < fin ? hoyIso() : fin;
  const hechos = fichajes.filter((f) => f.fecha >= desde && f.fecha <= hasta);
  const trabajo = hechos.filter((f) => f.tipo !== 'Complementarias' && f.hora_inicio);
  const meses = Array.from({ length: 12 }, (_, i) => ({ titulo: String(i), desde: isoDia(new Date(anio, i, 1)), hasta: isoDia(new Date(anio, i + 1, 0)) }));
  const e = estadisticas({ desde, hasta, fichajes: hechos, jornadas, subdivisiones: meses, ausencias });
  const anual = resumenAnual({ anio, fichajes, jornadas, diasLibres, objetivos, ausencias, tramosCierres });

  // Mañana o tarde: la hora del turno del calendario y, si no hay, la del primer fichaje.
  const primera = new Map();
  for (const f of trabajo) {
    const h = new Date(f.hora_inicio);
    if (!primera.has(f.fecha) || h < primera.get(f.fecha)) primera.set(f.fecha, h);
  }
  for (const j of jornadas) {
    if (primera.has(j.fecha) && j.inicio && j.minutos_trabajo > 0) primera.set(j.fecha, new Date(j.inicio));
  }
  const turnos = [...primera].sort(([a], [b]) => a.localeCompare(b)).map(([dia, h]) => [dia, h.getHours() < 12 ? 'manana' : 'tarde']);
  const seguidas = tandas(turnos);
  const racha = rachaMasLarga(hechos, desde, hasta);
  const dias = new Set(trabajo.map((f) => f.fecha));

  return {
    anio,
    minutos: anual.minutosReales,
    objetivo: anual.minutosObjetivo,
    dias: dias.size,
    meses: e.comparativa.map((c) => c.minutosFichados),
    largo: e.diaMasLargo && {
      minutos: e.diaMasLargo.minutos,
      fecha: deIsoDia(e.diaMasLargo.dia).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
    },
    racha: racha && { dias: racha.dias, desde: fechaDeMes(racha.inicio), hasta: fechaDeMes(racha.fin) },
    domingos: [...dias].filter(esDomingo).length,
    festivos: new Set(trabajo.filter((f) => f.es_festivo && !esDomingo(f.fecha)).map((f) => f.fecha)).size,
    complementarias: anual.minutosComplementarias,
    ...extremos(trabajo),
    senalados: senalados(anio, dias),
    tardes: turnos.filter(([, t]) => t === 'tarde').length,
    mananas: turnos.filter(([, t]) => t === 'manana').length,
    tandaTarde: seguidas.tarde,
    tandaManana: seguidas.manana,
    vacaciones: anual.vacaciones.disfrutados,
    findes: anual.finesDeSemana.disfrutados,
    cierres: anual.cierreEspecial.disfrutados,
    compensacion: anual.compensacionFestivos.disfrutados
  };
}

/** Lee el año y abre las pantallas. */
export async function verRecap(anio) {
  const desde = `${anio}-01-01`, hasta = `${anio}-12-31`;
  const [ajustes, fichajes, jornadas, diasLibres, objetivos, ausencias] = await Promise.all([
    api.leerAjustes(), api.fichajesEntre(desde, hasta), api.jornadasEntre(desde, hasta),
    api.diasLibresEntre(desde, hasta), api.objetivosDe(anio), api.ausenciasEntre(desde, hasta)
  ]);
  const datos = datosRecap({ anio, fichajes, jornadas, diasLibres, objetivos, ausencias,
    tramosCierres: ajustes.cierresCuentan ? tramosDe(ajustes) : null });
  if (!datos.dias) return aviso(`No hay fichajes de ${anio}.`, 'error');
  abrirRecap(datos);
}
