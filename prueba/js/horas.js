// Horas oficiales por código de pago (Models/RegistroUKG.swift, CodigosHoras).
// Los ajustes van en ajustesApp con las mismas claves que la app, así viajan
// en la copia de seguridad en los dos sentidos.
import { minutosDeHoras } from './util.js';

export const CLAVE_PREFIJO = 'horas.codigos.prefijo';
export const CLAVE_REALES = 'horas.codigos.reales';
/** Diferencia (minutos) que se da por cuadrada: el portal redondea a 2 decimales. */
export const TOLERANCIA = 1;

export const prefijo = (ajustes) => String(ajustes.ajustesApp?.[CLAVE_PREFIJO] ?? '').trim();

export function elegidos(ajustes) {
  try { return JSON.parse(ajustes.ajustesApp?.[CLAVE_REALES] || '{}') ?? {}; } catch { return {}; }
}

/** Sin elegir: cuentan las horas trabajadas; no los días libres ni las ausencias. */
export function cuentaPorDefecto(codigo) {
  const t = codigo.toLowerCase();
  if (['off', 'away', 'complementary', 'absence', 'ausencia', 'libre'].some((x) => t.includes(x))) return false;
  return ['regular', 'wrkd', 'worked', 'premium', 'normal', 'trabaj'].some((x) => t.includes(x));
}

export function cuenta(ajustes, codigo, elegidosYa = elegidos(ajustes)) {
  return codigo in elegidosYa ? !!elegidosYa[codigo] : cuentaPorDefecto(codigo);
}

/** Primera palabra que comparten la mayoría de los códigos (para rellenar el prefijo solo). */
export function detectarPrefijo(codigos) {
  const unicos = [...new Set(codigos)];
  const veces = new Map();
  for (const c of unicos) {
    const p = c.split(' ')[0];
    if (p) veces.set(p, (veces.get(p) ?? 0) + 1);
  }
  const [mejor, n] = [...veces].sort((a, b) => b[1] - a[1])[0] ?? [];
  return mejor && n * 2 >= unicos.length && mejor.length >= 2 ? mejor : '';
}

/** El nombre tal cual, sin espacios de más (los guiones se respetan, como los guarda el atajo). */
export const normalizar = (t) => String(t).split(/\s+/).filter(Boolean).join(' ');
/** Para comparar: sin mayúsculas y con cualquier guion como «-». */
const claveCodigo = (t) => normalizar(t).replace(/[–—]/g, '-').toLowerCase();

/** Si coincide con un código que ya tienes (sin fijarse en mayúsculas ni guiones), usa ese nombre. */
export function canonico(texto, conocidos) {
  const n = normalizar(texto);
  return conocidos.find((c) => claveCodigo(c) === claveCodigo(n)) ?? n;
}

const numero = (t) => {
  let s = String(t ?? '').replace(/\s/g, '').replace(/h$/i, '');
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

/**
 * Lee el texto que pegas: el JSON del atajo de Safari o una línea por código
 * («Código: 110,13», «Código 110,13 h» o separado por tabulador, como al copiar
 * de una tabla). Con prefijo, también sirve el texto copiado de la página,
 * con el código en una línea y las horas en la siguiente.
 */
export function leerTexto(texto, pref = '') {
  const t = String(texto ?? '').trim();
  if (!t) return { codigos: [] };
  if (t.startsWith('{')) {
    let j;
    try { j = JSON.parse(t); } catch { throw new Error('El texto no es un JSON válido.'); }
    if (j.error) throw new Error(j.error);
    return {
      mes: Number(j.mes) || null,
      anio: Number(j.anio) || null,
      codigos: (j.codigos ?? []).map((c) => ({ codigo: normalizar(c.codigo ?? ''), horas: numero(c.horas) })).filter((c) => c.codigo && c.horas != null)
    };
  }
  const lineas = t.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const codigos = [];
  const vistos = new Set();
  const poner = (codigo, horas) => {
    const c = normalizar(codigo);
    if (!c || horas == null || vistos.has(claveCodigo(c))) return;
    vistos.add(claveCodigo(c));
    codigos.push({ codigo: c, horas });
  };
  const p = pref.toLowerCase();
  let mes = null, anio = null;
  for (let i = 0; i < lineas.length; i++) {
    // «noviembre 2026;Código;7,00» o «Código;7,00» (atajo de captura con Apple Intelligence)
    const col = lineas[i].split(/\s*;\s*/);
    if (col.length >= 2 && numero(col.at(-1)) != null && col.at(-2).trim()) {
      if (col.length >= 3 && mes == null) {
        const mm = col[0].toLowerCase().match(/(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\D*(\d{4})/);
        if (mm) { mes = MESES_TEXTO.indexOf(mm[1]) + 1; anio = Number(mm[2]); }
      }
      poner(col.at(-2), numero(col.at(-1)));
      continue;
    }
    const m = lineas[i].match(/^(.+?)\s*(?:[:=\t]|\s)\s*(-?\d+(?:[.,]\d+)?)\s*h?$/i);
    if (m && /[a-záéíóúñ]/i.test(m[1]) && !ETIQUETAS.test(m[1])) { poner(m[1], numero(m[2])); continue; }
    if (p && lineas[i].toLowerCase().startsWith(p)) {
      const sig = lineas.slice(i + 1, i + 4).find((l) => numero(l.replace(/^cantidad\s*/i, '')) != null);
      if (sig) poner(lineas[i], numero(sig.replace(/^cantidad\s*/i, '')));
    }
  }
  return { mes, anio, codigos };
}

const MESES_TEXTO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Líneas que no son códigos aunque lleven un número. */
const ETIQUETAS = /^(cantidad|total|totales|suma|horas)\b/i;

const minutosFichaje = (f) => minutosDeHoras(f.horas_trabajadas);

/** Un grupo por cada mes con horas oficiales o fichajes (el más reciente primero). */
export function grupos(registros, fichajes, ajustes) {
  const el = elegidos(ajustes);
  const porMes = new Map();
  const clave = (a, m) => a * 100 + m;
  for (const r of registros) {
    const k = clave(r.anio, r.mes);
    if (!porMes.has(k)) porMes.set(k, { registros: [], fichados: 0 });
    porMes.get(k).registros.push(r);
  }
  for (const f of fichajes) {
    if (f.tipo === 'Complementarias' || !f.hora_fin) continue;
    const k = clave(Number(f.fecha.slice(0, 4)), Number(f.fecha.slice(5, 7)));
    const min = minutosFichaje(f);
    if (!min) continue;
    if (!porMes.has(k)) porMes.set(k, { registros: [], fichados: 0 });
    porMes.get(k).fichados += min;
  }
  return [...porMes].sort((a, b) => b[0] - a[0]).map(([k, g]) => {
    const regs = g.registros.sort((a, b) => a.codigo.localeCompare(b.codigo));
    const real = regs.filter((r) => cuenta(ajustes, r.codigo, el)).reduce((s, r) => s + minutosDeHoras(r.horas_decimales), 0);
    return { anio: Math.floor(k / 100), mes: k % 100, registros: regs, fichados: g.fichados, real, diferencia: real - g.fichados };
  });
}
