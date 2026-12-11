// Avisos de descanso y jornada (Services/AvisosDescanso.swift). Los límites
// van en ajustesApp con las claves de la app, así viajan en la copia.
import { minutosDeHoras, deIsoDia, isoDia, sumarDias, textoHoras } from './util.js';

const diaCorto = (d) => deIsoDia(d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');

export const LIMITES = [
  { id: 'entreJornadas', activo: 'descanso.entreJornadas.activo', valor: 'descanso.entreJornadas.minutos', defecto: 12 * 60, enMinutos: true,
    titulo: 'Descanso mínimo entre jornadas', aviso: 'Poco descanso entre jornadas', icono: 'cama' },
  { id: 'jornadaMaxima', activo: 'descanso.jornadaMaxima.activo', valor: 'descanso.jornadaMaxima.minutos', defecto: 9 * 60, enMinutos: true,
    titulo: 'Máximo trabajado al día', aviso: 'Jornada demasiado larga', icono: 'reloj' },
  { id: 'tramoMaximo', activo: 'descanso.tramoMaximo.activo', valor: 'descanso.tramoMaximo.minutos', defecto: 6 * 60, enMinutos: true,
    titulo: 'Máximo seguido sin pausa', aviso: 'Demasiado tiempo seguido sin pausa', icono: 'cubiertos' },
  { id: 'diasSeguidos', activo: 'descanso.diasSeguidos.activo', valor: 'descanso.diasSeguidos.maximo', defecto: 6, enMinutos: false,
    titulo: 'Máximo de días seguidos', aviso: 'Demasiados días seguidos sin descanso', icono: 'calendario' }
];

const siONo = (v) => v === true || v === 'true' || v === 1 || v === '1';

/** { entreJornadas, jornadaMaxima, tramoMaximo, diasSeguidos }: número o null (desactivado). */
export function limites(ajustes) {
  const app = ajustes?.ajustesApp ?? {};
  const r = {};
  for (const l of LIMITES) {
    const activo = app[l.activo] == null ? true : siONo(app[l.activo]);
    const valor = Number(app[l.valor]);
    r[l.id] = activo ? (valor > 0 ? valor : l.defecto) : null;
  }
  return r;
}

const hora = (iso) => { const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const duracion = (m) => textoHoras(m);

function rachas(fichajes) {
  const dias = [...new Set(fichajes.filter((f) => f.hora_inicio).map((f) => f.fecha))].sort();
  const r = [];
  let inicio = null, anterior = null, n = 0;
  for (const d of dias) {
    if (anterior && isoDia(sumarDias(deIsoDia(anterior), 1)) === d) n++;
    else { if (inicio) r.push({ inicio, fin: anterior, dias: n }); inicio = d; n = 1; }
    anterior = d;
  }
  if (inicio) r.push({ inicio, fin: anterior, dias: n });
  return r;
}

/**
 * Los avisos de todos los fichajes cerrados, del más reciente al más antiguo.
 * Cuentan todas las horas, Complementarias incluidas: también son trabajo.
 */
export function calcular(fichajes, l) {
  const cerrados = fichajes.filter((f) => f.hora_inicio && f.hora_fin);
  const porDia = new Map();
  for (const f of cerrados) {
    if (!porDia.has(f.fecha)) porDia.set(f.fecha, []);
    porDia.get(f.fecha).push(f);
  }
  const avisos = [];
  if (l.entreJornadas != null) {
    let ant = null;
    for (const dia of [...porDia.keys()].sort()) {
      const del = porDia.get(dia);
      const entrada = del.map((f) => f.hora_inicio).sort()[0];
      const salida = del.map((f) => f.hora_fin).sort().at(-1);
      if (ant) {
        const descanso = Math.round((new Date(entrada) - new Date(ant.salida)) / 60000);
        if (descanso >= 0 && descanso < l.entreJornadas) {
          avisos.push({ tipo: 'entreJornadas', fecha: dia,
            detalle: `${duracion(descanso)} de descanso: saliste el ${diaCorto(ant.dia)} a las ${hora(ant.salida)} y entraste a las ${hora(entrada)}. Límite: ${duracion(l.entreJornadas)}.` });
        }
      }
      ant = { dia, salida };
    }
  }
  if (l.jornadaMaxima != null) {
    for (const [dia, del] of porDia) {
      const m = del.reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);
      if (m > l.jornadaMaxima) avisos.push({ tipo: 'jornadaMaxima', fecha: dia, detalle: `Trabajaste ${duracion(m)}. Límite: ${duracion(l.jornadaMaxima)}.` });
    }
  }
  if (l.tramoMaximo != null) {
    for (const f of cerrados) {
      const m = minutosDeHoras(f.horas_trabajadas);
      if (m > l.tramoMaximo) avisos.push({ tipo: 'tramoMaximo', fecha: f.fecha, detalle: `${duracion(m)} seguidas, de ${hora(f.hora_inicio)} a ${hora(f.hora_fin)}. Límite: ${duracion(l.tramoMaximo)}.` });
    }
  }
  if (l.diasSeguidos != null) {
    for (const r of rachas(fichajes)) {
      if (r.dias > l.diasSeguidos) avisos.push({ tipo: 'diasSeguidos', fecha: r.fin, detalle: `${r.dias} días seguidos trabajando sin un día libre: ${diaCorto(r.inicio)} – ${diaCorto(r.fin)}. Límite: ${l.diasSeguidos} días.` });
    }
  }
  return avisos.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function textoLimites(l) {
  const p = [];
  if (l.entreJornadas != null) p.push(`descanso mínimo ${duracion(l.entreJornadas)}`);
  if (l.jornadaMaxima != null) p.push(`máximo al día ${duracion(l.jornadaMaxima)}`);
  if (l.tramoMaximo != null) p.push(`máximo seguido ${duracion(l.tramoMaximo)}`);
  if (l.diasSeguidos != null) p.push(`máximo ${l.diasSeguidos} días seguidos`);
  return p.length ? `Límites: ${p.join(', ')}.` : 'Comprobaciones desactivadas.';
}
