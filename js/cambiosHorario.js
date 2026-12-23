// Cambios de horario (Services/CambiosHorario.swift): al actualizar el
// calendario del trabajo se comparan los turnos de hoy en adelante con los
// que ya estaban guardados. Se guardan en ajustes.cambiosHorario con el mismo
// formato que la app (fechas ISO), y viajan en la copia de seguridad.
import { deIsoDia } from './util.js';
import { deBase64Json } from './copia.js';

/** La lista guardada (o la que vino en una copia de la app antes de la 0.8.4). */
export function lista(ajustes) {
  if (Array.isArray(ajustes?.cambiosHorario)) return ajustes.cambiosHorario;
  const v = deBase64Json(ajustes?.copiaExtra?.cambiosHorario);
  return Array.isArray(v) ? v : [];
}

/** Los que aún no se han abierto: los que cuenta el globo de «Resumen». */
export const sinVer = (ajustes) => lista(ajustes).filter((c) => !c.visto);

const MAXIMO = 300;
const iso = (d) => (d instanceof Date ? d : new Date(d)).toISOString().replace(/\.\d{3}Z$/, 'Z');
const minuto = (x) => (x ? Math.round(new Date(x).getTime() / 60000) : null);
export const mismoMinuto = (a, b) => minuto(a) === minuto(b);
const idNuevo = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`).toUpperCase();

export function tipo(c) {
  if (!c.antesInicio) return 'nuevo';
  if (!c.despuesInicio) return 'quitado';
  return 'cambiado';
}

/** El día (AAAA-MM-DD) de un cambio (en la app es la medianoche del día, en ISO). */
export function diaDe(c) {
  const d = new Date(c.dia);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Compara lo guardado con lo que trae el calendario.
 * guardadas: jornadas de hoy en adelante; nuevas: Map dia → { inicio, fin }.
 */
export function detectar({ guardadas, nuevas, hoy, hayFuturos }) {
  const ahora = iso(new Date());
  const porDia = new Map(guardadas.map((j) => [j.fecha, j]));
  const ultimoConocido = guardadas.filter((j) => !j.importado_en && j.inicio).map((j) => j.fecha).sort().at(-1) ?? null;
  const cambios = [];
  const crear = (dia, a, d) => ({
    id: idNuevo(), dia: iso(deIsoDia(dia)), detectado: ahora,
    antesInicio: a?.inicio ? iso(a.inicio) : null, antesFin: a?.fin ? iso(a.fin) : null,
    despuesInicio: d?.inicio ? iso(d.inicio) : null, despuesFin: d?.fin ? iso(d.fin) : null, visto: false
  });
  for (const [dia, t] of nuevas) {
    if (dia < hoy) continue;
    const ant = porDia.get(dia);
    if (ant) {
      if (ant.inicio && ant.fin && !(mismoMinuto(ant.inicio, t.inicio) && mismoMinuto(ant.fin, t.fin))) cambios.push(crear(dia, ant, t));
    } else if (ultimoConocido && dia <= ultimoConocido) {
      cambios.push(crear(dia, null, t));
    }
  }
  if (hayFuturos) {
    for (const j of guardadas) {
      if (j.fecha > hoy && !nuevas.has(j.fecha) && !j.importado_en && j.inicio && j.fin) cambios.push(crear(j.fecha, j, null));
    }
  }
  return cambios;
}

/** Añade los nuevos a la lista (un cambio sin ver del mismo día se actualiza; si vuelve a como estaba, se quita). */
export function registrar(lista, nuevos) {
  const r = [...(lista ?? [])];
  for (const n of nuevos) {
    const i = r.findIndex((c) => !c.visto && c.dia === n.dia);
    if (i >= 0) {
      Object.assign(r[i], { despuesInicio: n.despuesInicio, despuesFin: n.despuesFin, detectado: n.detectado });
      if (mismoMinuto(r[i].antesInicio, r[i].despuesInicio) && mismoMinuto(r[i].antesFin, r[i].despuesFin)) r.splice(i, 1);
    } else {
      r.push(n);
    }
  }
  return recortar(r);
}

export function recortar(lista) {
  let r = [...lista].sort((a, b) => b.detectado.localeCompare(a.detectado));
  if (r.length > MAXIMO) {
    let sobran = r.length - MAXIMO;
    for (let i = r.length - 1; i >= 0 && sobran > 0; i--) if (r[i].visto) { r.splice(i, 1); sobran--; }
    r = r.slice(0, MAXIMO);
  }
  return r;
}

const hora = (x) => { const d = new Date(x); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
export const tramo = (a, b) => (a ? `${hora(a)}–${hora(b)}` : '');

export function texto(c) {
  const t = tipo(c);
  if (t === 'nuevo') return `Turno nuevo: ${tramo(c.despuesInicio, c.despuesFin)}`;
  if (t === 'quitado') return `Turno quitado (era ${tramo(c.antesInicio, c.antesFin)})`;
  return `${tramo(c.antesInicio, c.antesFin)} → ${tramo(c.despuesInicio, c.despuesFin)}`;
}
