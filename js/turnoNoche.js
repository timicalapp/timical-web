// Turnos que pasan de la medianoche. Todo lo que se ficha en un turno es del
// día en que empezó: 22:00–3:00, o 22:00–2:00 y 3:00–7:00 (con descanso).
// La misma regla está en supabase/schema.sql (timical_dia_turno), que es la
// que manda al fichar; aquí sirve para que la pantalla enseñe lo mismo.
import { isoDia, sumarDias, unirDiaHora } from './util.js';

const HORA = 3600000;
const MAXIMO_ABIERTO = 12 * HORA; // un tramo abierto de ayer, como mucho
const MAXIMO_DESCANSO = 3 * HORA; // del final de un tramo al siguiente
const MARGEN_TURNO = 2 * HORA; // un turno de hoy que está a punto de empezar

/** El día ('AAAA-MM-DD') al que pertenece lo que se fiche en este momento. */
export function diaTurno({ fichajes, jornadas, ahora = new Date() }) {
  const hoy = isoDia(ahora);
  const ayer = isoDia(sumarDias(ahora, -1));
  const t = ahora.getTime();
  const inicio = (f) => new Date(f.hora_inicio).getTime();
  if (fichajes.some((f) => f.fecha === hoy && f.hora_inicio && inicio(f) <= t)) return hoy;
  if (jornadas.some((j) => j.fecha === hoy && j.inicio && Math.abs(new Date(j.inicio).getTime() - t) <= MARGEN_TURNO)) return hoy;
  const ultimo = fichajes.filter((f) => f.fecha === ayer && f.hora_inicio && inicio(f) <= t).sort((a, b) => inicio(b) - inicio(a))[0];
  if (!ultimo) return hoy;
  if (!ultimo.hora_fin) return t - inicio(ultimo) <= MAXIMO_ABIERTO ? ayer : hoy;
  const pausa = t - new Date(ultimo.hora_fin).getTime();
  return pausa >= 0 && pausa <= MAXIMO_DESCANSO ? ayer : hoy;
}

/** ¿El tramo empieza ya en el día siguiente al del turno? (3:00–7:00 de un turno de las 22:00) */
export function empiezaDiaSiguiente(fichaje) {
  return !!fichaje.hora_inicio && isoDia(new Date(fichaje.hora_inicio)) > fichaje.fecha;
}

/** Entrada y salida de verdad a partir del día del turno y las horas. */
export function horasDeTramo(fecha, horaInicio, horaFin, diaSiguiente = false) {
  const mas = (d, n) => { const r = new Date(d); r.setDate(r.getDate() + n); return r; };
  let inicio = unirDiaHora(fecha, horaInicio);
  if (diaSiguiente) inicio = mas(inicio, 1);
  let fin = null;
  if (horaFin) {
    fin = unirDiaHora(isoDia(inicio), horaFin);
    if (fin <= inicio) fin = mas(fin, 1);
  }
  return { inicio, fin };
}

/**
 * Fichajes leídos de una tabla, donde solo viene el día del turno: el tramo de
 * madrugada que sigue a otro de la noche pasa al día siguiente.
 */
export function corregirMadrugadas(fichajes) {
  for (const f of fichajes) {
    if (f.inicio.getHours() >= 12) continue;
    const manana = sumarDias(f.inicio, 1);
    const sigue = fichajes.some((o) => o !== f && o.fecha === f.fecha && o.inicio.getHours() >= 12
      && manana - o.fin >= 0 && manana - o.fin <= MAXIMO_DESCANSO);
    if (sigue) { f.inicio = manana; f.fin = sumarDias(f.fin, 1); }
  }
  return fichajes;
}
