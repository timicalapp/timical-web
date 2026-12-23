// Importar fichajes desde un CSV (Services/ImportadorFichajesCSV.swift): la
// tabla Fichajes de Numbers exportada como CSV, o cualquier tabla con las
// columnas FECHA, ENTRADA y SALIDA (y opcionalmente TIPO y PREVISTA).
import { isoDia } from './util.js';
import { corregirMadrugadas } from './turnoNoche.js';

const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12, jan: 1, apr: 4, aug: 8, dec: 12 };

export function detectarDelimitador(texto) {
  const muestra = texto.split('\n').filter(Boolean).slice(0, 5).join('\n');
  let mejor = ',', n = 0;
  for (const c of [',', ';', '\t']) {
    const k = muestra.split(c).length - 1;
    if (k > n) { mejor = c; n = k; }
  }
  return mejor;
}

export function separarFilas(texto, d) {
  const filas = [];
  let fila = [], campo = '', comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (comillas) {
      if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; } else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === d) { fila.push(campo); campo = ''; }
    else if (c === '\n') { fila.push(campo); campo = ''; filas.push(fila); fila = []; }
    else campo += c;
  }
  if (campo || fila.length) { fila.push(campo); filas.push(fila); }
  return filas;
}

function fecha(texto) {
  const p = String(texto).trim().toLowerCase().split(/[ /\-.,]+/).filter(Boolean);
  if (p.length < 3) return null;
  let d, m, a;
  if (p[0].length === 4 && /^\d+$/.test(p[0])) { a = +p[0]; m = +p[1]; d = +p[2]; }
  else {
    d = +p[0];
    m = /^\d+$/.test(p[1]) ? +p[1] : MESES[p[1].slice(0, 3)];
    a = /^\d+$/.test(p[2]) ? +p[2] : NaN;
    if (a < 100) a += 2000;
  }
  if (!d || !m || !a || m > 12 || d > 31) return null;
  return new Date(a, m - 1, d);
}

function hora(texto) {
  const t = String(texto).trim().toLowerCase();
  const p = t.split(':');
  if (p.length < 2) return null;
  let h = parseInt(p[0].replace(/\D/g, ''), 10);
  const m = parseInt(p[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || m < 0 || m > 59) return null;
  const pm = t.includes('pm') || t.includes('p. m'), am = t.includes('am') || t.includes('a. m');
  if (pm && h < 12) h += 12;
  if (am && h === 12) h = 0;
  return h >= 0 && h <= 23 ? { h, m } : null;
}

export function duracion(texto) {
  const t = String(texto ?? '').trim().toLowerCase();
  if (!t) return null;
  const i = t.indexOf('h');
  if (i >= 0) {
    const h = parseInt(t.slice(0, i), 10);
    const resto = t.slice(i + 1).replace('min', '').replace('m', '').trim();
    if (Number.isNaN(h)) return null;
    if (!resto) return h * 60;
    const m = parseInt(resto, 10);
    return Number.isNaN(m) ? null : h * 60 + m;
  }
  if (t.includes(':')) {
    const [h, m] = t.split(':').map((x) => parseInt(x, 10));
    return Number.isNaN(h) || Number.isNaN(m) ? null : h * 60 + m;
  }
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 60) : null;
}

function tipoFichaje(t) {
  const x = String(t).toLowerCase();
  if (x.includes('festiv')) return 'Festivo';
  if (x.includes('extra') || x.includes('complement')) return 'Complementarias';
  return 'Turno';
}

/** { fichajes: [{ fecha, tipo, inicio: Date, fin: Date }], previstas: Map fecha → minutos, ... } */
export function leer(contenido) {
  let texto = String(contenido).replace(/\r\n?/g, '\n');
  if (texto.charCodeAt(0) === 0xfeff) texto = texto.slice(1);
  const filas = separarFilas(texto, detectarDelimitador(texto));
  const r = { fichajes: [], previstas: new Map(), tieneColumnaPrevista: false, filasIgnoradas: 0, encontroCabecera: false };
  const esCabecera = (f) => { const c = f.map((x) => x.trim().toLowerCase()); return c.includes('fecha') && c.includes('entrada') && c.includes('salida'); };
  const ic = filas.findIndex(esCabecera);
  if (ic < 0) return r;
  r.encontroCabecera = true;
  const cab = filas[ic].map((x) => x.trim().toLowerCase());
  const cF = cab.indexOf('fecha'), cE = cab.indexOf('entrada'), cS = cab.indexOf('salida'), cT = cab.indexOf('tipo'), cP = cab.indexOf('prevista');
  r.tieneColumnaPrevista = cP >= 0;
  for (const fila of filas.slice(ic + 1)) {
    if (!fila.some((x) => x.trim())) continue;
    const dia = fila.length > Math.max(cF, cE, cS) ? fecha(fila[cF]) : null;
    const e = dia ? hora(fila[cE]) : null, s = dia ? hora(fila[cS]) : null;
    if (!dia || !e || !s) { r.filasIgnoradas++; continue; }
    const inicio = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), e.h, e.m);
    const fin = new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), s.h, s.m);
    if (fin < inicio) fin.setDate(fin.getDate() + 1); // turno de noche
    const tipo = cT >= 0 && cT < fila.length ? tipoFichaje(fila[cT]) : 'Turno';
    const f = isoDia(dia);
    r.fichajes.push({ fecha: f, tipo, inicio, fin });
    if (cP >= 0 && cP < fila.length && tipo !== 'Complementarias' && !r.previstas.has(f)) {
      const m = duracion(fila[cP]);
      if (m > 0) r.previstas.set(f, m);
    }
  }
  corregirMadrugadas(r.fichajes); // segundo tramo de un turno de noche
  return r;
}

/** Etiqueta según la hora (Services/EtiquetaTurno.swift): Mañana, Tarde o Noche; «Turno» si el día tiene un solo tramo y no es de noche. */
export function etiqueta(inicio, fin, tramosDelDia) {
  const i = new Date(inicio), f = fin ? new Date(fin) : null;
  const momento = f && f > i ? new Date(i.getTime() + (f - i) / 2) : i;
  const h = momento.getHours() + momento.getMinutes() / 60;
  const franja = h >= 21 || h < 6 ? 'Noche' : h < 14 ? 'Mañana' : 'Tarde';
  return tramosDelDia <= 1 && franja !== 'Noche' ? 'Turno' : franja;
}

/** Clave de un tramo: su minuto de entrada y de salida. */
export const claveTramo = (inicio, fin) => `${Math.floor(new Date(inicio).getTime() / 60000)}-${Math.floor(new Date(fin).getTime() / 60000)}`;
