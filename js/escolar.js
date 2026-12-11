// Días sin cole (Views/Vacaciones/PlanificadorCalendarios.swift), desde
// Calendarios Nacionales con la comunidad de tu localidad (Ajustes → Calendarios).
// Se guardan en ajustes.planEscolar = { etapa, mostrar, dias: { fecha: nombre }, anios, actualizado }.
import * as api from './api.js';
import { nombreComun } from './calendario.js';
import { isoDia, deIsoDia, sumarDias } from './util.js';

export const ETAPAS = [
  ['infantil-primaria', 'Infantil y Primaria'],
  ['eso-bachillerato', 'ESO y Bachillerato'],
  ['fp', 'Formación Profesional']
];

export const predeterminado = () => ({ etapa: 'infantil-primaria', mostrar: true, dias: {}, anios: [], actualizado: null });

function diasEntre(desde, hasta) {
  const r = [];
  let d = deIsoDia(desde);
  const fin = deIsoDia(hasta);
  while (d <= fin && r.length < 400) { r.push(isoDia(d)); d = sumarDias(d, 1); }
  return r;
}

const limpiar = (n) => nombreComun(String(n).split(' (')[0]);

/** Días sin clase de un curso (curso 2026 = 2026-2027). */
export async function sinClase(comunidad, curso, etapa) {
  const r = await api.descargarFestivosApi(`/${curso}/escolar/${comunidad}.json`);
  const dias = [];
  for (const p of r.nonTeachingDays ?? []) {
    for (const d of diasEntre(p.startDate, p.endDate)) dias.push([d, limpiar(p.name)]);
  }
  const e = (r.stages ?? []).find((x) => x.slug === etapa) ?? r.stages?.[0];
  if (e) {
    const antes = isoDia(sumarDias(deIsoDia(e.startDate), -1));
    for (const d of diasEntre(`${curso}-09-01`, antes)) dias.push([d, 'Antes de empezar el curso']);
    const despues = isoDia(sumarDias(deIsoDia(e.endDate), 1));
    for (const d of diasEntre(despues, `${curso + 1}-08-31`)) dias.push([d, 'Verano sin clases']);
  }
  return dias;
}

/** Descarga los dos cursos que tocan el año y guarda solo los días de ese año. */
export async function actualizar(ajustes, anio) {
  const comunidad = ajustes.localidad?.comunidad;
  if (!comunidad) throw new Error('Elige tu localidad en Ajustes → Calendarios.');
  const e = { ...predeterminado(), ...(ajustes.planEscolar ?? {}) };
  const anterior = await sinClase(comunidad, anio - 1, e.etapa).catch(() => []);
  const nuevo = await sinClase(comunidad, anio, e.etapa).catch(() => []);
  if (!anterior.length && !nuevo.length) throw new Error(`Aún no está publicado el calendario escolar de ${anio}.`);
  const prefijo = `${anio}-`;
  const dias = Object.fromEntries(Object.entries(e.dias).filter(([f]) => !f.startsWith(prefijo)));
  for (const [f, n] of [...anterior, ...nuevo]) if (f.startsWith(prefijo) && !dias[f]) dias[f] = n;
  e.dias = dias;
  e.anios = [...new Set([...e.anios.filter((a) => a !== anio), anio])].sort();
  e.actualizado = new Date().toISOString();
  await api.guardarAjustes({ planEscolar: e });
  return e;
}

/** Mapa fecha → nombre para mostrarlo (vacío si está apagado). */
export function mapa(ajustes) {
  const e = ajustes.planEscolar;
  if (!e?.mostrar) return new Map();
  return new Map(Object.entries(e.dias ?? {}));
}
