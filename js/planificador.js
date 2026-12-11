// Planificador de vacaciones (Views/Vacaciones/PlanificadorModelos.swift).
//
// Los datos tienen la misma forma que en la app de iPhone (el JSON que va en
// la copia de seguridad), así se pasan de una a otra sin perder nada:
// { bolsas, tipos, marcas, periodos, tramos, ventanas, propuestas }.
import { isoDia, deIsoDia, sumarDias, NOMBRES_MES } from './util.js';
import { tipoDeTitulo } from './calendario.js';

// ---------------------------------------------------------------------
// Colores: la app los guarda en sRGB lineal (r, g, b de 0 a 1).
// ---------------------------------------------------------------------

const aLineal = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const deLineal = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

export function colorGuardado(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  return { r: aLineal(((n >> 16) & 255) / 255), g: aLineal(((n >> 8) & 255) / 255), b: aLineal((n & 255) / 255) };
}

export function colorCss(c, alfa = 1) {
  if (!c) return `rgba(142, 142, 147, ${alfa})`;
  const v = (x) => Math.round(Math.min(1, Math.max(0, deLineal(x))) * 255);
  return `rgba(${v(c.r)}, ${v(c.g)}, ${v(c.b)}, ${alfa})`;
}

export function colorHex(c) {
  const v = (x) => Math.round(Math.min(1, Math.max(0, deLineal(x))) * 255).toString(16).padStart(2, '0');
  return `#${v(c.r)}${v(c.g)}${v(c.b)}`;
}

// ---------------------------------------------------------------------
// Días de un tipo de semana: { trabajo: {} } | { libre: {} } | { bolsa: { _0: id } }
// ---------------------------------------------------------------------

export const TRABAJO = { trabajo: {} };
export const LIBRE = { libre: {} };
export const bolsaDia = (id) => ({ bolsa: { _0: id } });
export function usoDe(d) {
  if (d?.bolsa) return { tipo: 'bolsa', id: d.bolsa._0 };
  if (d?.libre) return { tipo: 'libre' };
  return { tipo: 'trabajo' };
}

export const ORIGENES = {
  mio: { nombre: 'Elegida por mí', corto: 'Mía', nota: 'Elegido por mí' },
  empresa: { nombre: 'Elegida por la empresa', corto: 'Empresa', nota: 'Elegido por la empresa' },
  cambio: { nombre: 'Cambiada por la empresa', corto: 'Cambiada', nota: 'Cambio de la empresa' }
};

export const NIVELES = {
  info: { nombre: 'Información', color: '#34C759', orden: 0 },
  limitada: { nombre: 'Disponibilidad limitada', color: '#FFCC00', orden: 1 },
  muyLimitada: { nombre: 'Disponibilidad muy limitada', color: '#FF3B30', orden: 2 }
};

export function predeterminados() {
  const azul = colorGuardado('#007AFF'), naranja = colorGuardado('#FF9500');
  const morado = colorGuardado('#AF52DE'), verde = colorGuardado('#34C759');
  const cinco = (d) => Array(5).fill(d);
  return {
    bolsas: [
      { id: 'vacaciones', nombre: 'Vacaciones', color: azul, cupo: 25, cuentaPorSemana: false },
      { id: 'festivos', nombre: 'Festivos', color: naranja, cupo: 7, cuentaPorSemana: false },
      { id: 'permiso', nombre: 'Permiso especial', color: morado, cupo: 3, cuentaPorSemana: false },
      { id: 'findes', nombre: 'Fines de semana libres', color: verde, cupo: 10, cuentaPorSemana: true, eliges: 6 }
    ],
    tipos: [
      { id: 'vacaciones', nombre: 'Vacaciones', color: azul, dias: [...cinco(bolsaDia('vacaciones')), LIBRE, LIBRE] },
      { id: 'festivos', nombre: 'Semana de festivos', color: naranja, dias: [...cinco(bolsaDia('festivos')), LIBRE, LIBRE] },
      { id: 'permiso', nombre: 'Semana de permiso especial', color: morado,
        dias: [bolsaDia('permiso'), bolsaDia('permiso'), bolsaDia('permiso'), bolsaDia('festivos'), bolsaDia('festivos'), LIBRE, LIBRE] },
      { id: 'finDeSemana', nombre: 'Fin de semana libre', color: verde, dias: [...cinco(TRABAJO), bolsaDia('findes'), bolsaDia('findes')] }
    ],
    marcas: {}, periodos: [], tramos: [], ventanas: [], propuestas: {}
  };
}

/** Completa lo que falte (datos de versiones anteriores). */
export function normalizar(datos) {
  const base = predeterminados();
  if (!datos || !Array.isArray(datos.bolsas)) return base;
  return {
    bolsas: datos.bolsas, tipos: datos.tipos ?? base.tipos, marcas: datos.marcas ?? {},
    periodos: datos.periodos ?? [], tramos: datos.tramos ?? [], ventanas: datos.ventanas ?? [],
    propuestas: datos.propuestas ?? {}
  };
}

/** Año que se planifica: a partir de octubre, el siguiente. */
export function anioInicial(hoy = new Date()) {
  return hoy.getMonth() >= 9 ? hoy.getFullYear() + 1 : hoy.getFullYear();
}

// ---------------------------------------------------------------------
// Bolsas (contadores)
// ---------------------------------------------------------------------

export const limite = (b) => Math.min(b.eliges ?? b.cupo, b.cupo);
export const poneEmpresa = (b) => (b.eliges == null ? 0 : Math.max(0, b.cupo - limite(b)));

const TITULOS_SERIE = { vacaciones: 'Vacaciones', festivos: 'Festivo', permiso: 'Permiso Especial', findes: 'Fin de semana' };
export function tituloEnCalendario(b) {
  if (b.tituloEvento && b.tituloEvento.trim()) return b.tituloEvento;
  return TITULOS_SERIE[b.id] ?? b.nombre;
}

export function consumo(tipo, bolsa) {
  const n = tipo.dias.filter((d) => usoDe(d).tipo === 'bolsa' && usoDe(d).id === bolsa.id).length;
  return bolsa.cuentaPorSemana ? (n > 0 ? 1 : 0) : n;
}

// ---------------------------------------------------------------------
// Semanas del año
// ---------------------------------------------------------------------

/** Todas las semanas (lunes a domingo) que tocan algún día del año. */
export function semanasDelAnio(anio) {
  const uno = new Date(anio, 0, 1);
  let lunes = sumarDias(uno, -((uno.getDay() + 6) % 7));
  const fin = new Date(anio, 11, 31);
  const r = [];
  while (lunes <= fin) {
    const dias = Array.from({ length: 7 }, (_, i) => isoDia(sumarDias(lunes, i)));
    r.push({ clave: dias[0], dias, jueves: dias[3], domingo: dias[6] });
    lunes = sumarDias(lunes, 7);
  }
  return r;
}

/** Una semana entre dos años cuenta en el año de su jueves. */
export const cuentaEn = (semana, anio) => semana.jueves.startsWith(`${anio}-`);

export function mesesDelAnio(anio) {
  const grupos = new Map();
  for (const s of semanasDelAnio(anio)) {
    const y = Number(s.jueves.slice(0, 4));
    const m = y < anio ? 1 : y > anio ? 12 : Number(s.jueves.slice(5, 7));
    if (!grupos.has(m)) grupos.set(m, []);
    grupos.get(m).push(s);
  }
  return [...grupos.keys()].sort((a, b) => a - b).map((m) => ({ numero: m, nombre: NOMBRES_MES[m - 1], semanas: grupos.get(m) }));
}

export function rango(semana) {
  const f = (d) => deIsoDia(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  return `${f(semana.dias[0])} – ${f(semana.dias[6])}`;
}

// ---------------------------------------------------------------------
// El planificador de un año
// ---------------------------------------------------------------------

export class Planificador {
  constructor(datos, anio) {
    this.d = normalizar(datos);
    this.anio = anio;
    this.semanas = semanasDelAnio(anio);
  }

  tipo(semana) {
    const m = this.d.marcas[semana.clave];
    return m ? this.d.tipos.find((t) => t.id === m.tipo) ?? null : null;
  }
  marca(semana) { return this.tipo(semana) ? this.d.marcas[semana.clave] : null; }

  marcar(semana, tipo, origen = null) {
    if (!tipo) { delete this.d.marcas[semana.clave]; return; }
    const anterior = this.d.marcas[semana.clave];
    const m = { tipo: tipo.id, origen: origen ?? anterior?.origen ?? 'mio' };
    if (anterior?.excepcion) m.excepcion = true;
    this.d.marcas[semana.clave] = m;
  }
  cambiarOrigen(semana, origen) {
    const m = this.d.marcas[semana.clave];
    if (m) m.origen = origen;
  }
  alternarExcepcion(semana) {
    const m = this.d.marcas[semana.clave];
    if (!m) return;
    if (m.excepcion) delete m.excepcion; else m.excepcion = true;
  }
  borrarAnio() {
    for (const s of this.semanas) if (cuentaEn(s, this.anio)) delete this.d.marcas[s.clave];
  }

  // Contadores
  usado(bolsa, origenes = ['mio', 'empresa', 'cambio']) {
    let total = 0;
    for (const s of this.semanas) {
      if (!cuentaEn(s, this.anio)) continue;
      const t = this.tipo(s), m = this.d.marcas[s.clave];
      if (t && m && origenes.includes(m.origen)) total += consumo(t, bolsa);
    }
    return total;
  }
  usadoMio(b) { return this.usado(b, ['mio', 'cambio']); }
  usadoEmpresa(b) { return this.usado(b, ['empresa']); }
  restante(b) { return b.eliges != null ? limite(b) - this.usadoMio(b) : b.cupo - this.usado(b); }

  /** "marcadas/posibles" de un tipo de semana. */
  contador(t) {
    const gastadas = this.d.bolsas.filter((b) => consumo(t, b) > 0);
    if (!gastadas.length) return null;
    const soloMias = gastadas.some((b) => b.eliges != null);
    const marcadas = this.semanas.filter((s) => cuentaEn(s, this.anio)
      && this.d.marcas[s.clave]?.tipo === t.id && (!soloMias || this.d.marcas[s.clave]?.origen !== 'empresa')).length;
    let mas = null;
    for (const b of gastadas) {
      const n = Math.floor(this.restante(b) / consumo(t, b));
      mas = mas == null ? n : Math.min(mas, n);
    }
    return `${marcadas}/${Math.max(0, marcadas + (mas ?? 0))}`;
  }

  /** Color de cada día de la semana (o null). */
  colores(semana) {
    const t = this.tipo(semana);
    if (!t) return Array(7).fill(null);
    return Array.from({ length: 7 }, (_, i) => {
      const u = usoDe(t.dias[i]);
      if (u.tipo === 'trabajo') return null;
      if (u.tipo === 'libre') return colorCss(t.color, 0.14);
      const b = this.d.bolsas.find((x) => x.id === u.id);
      return colorCss(b?.color ?? t.color, 0.34);
    });
  }

  // Normas
  periodosDe(semana) { return this.d.periodos.filter((p) => p.desde <= semana.domingo && p.hasta >= semana.clave); }
  nivel(semana) {
    return this.periodosDe(semana).map((p) => p.nivel).sort((a, b) => NIVELES[b].orden - NIVELES[a].orden)[0] ?? null;
  }
  restriccion(semana) { const n = this.nivel(semana); return n && n !== 'info' ? n : null; }
  tramosDe(semana) { return this.d.tramos.filter((t) => t.desde <= semana.jueves && semana.jueves <= t.hasta); }
  ventana(tipoId) { return this.d.ventanas.find((v) => v.tipo === tipoId) ?? null; }
  fueraDeVentana(t, semana) {
    const v = this.ventana(t.id);
    if (!v) return false;
    const y = Number(semana.clave.slice(0, 4)), m = Number(semana.clave.slice(5, 7));
    if (y !== this.anio) return true;
    return m < v.mesDesde || m > v.mesHasta;
  }
  semanasEn(tramo, excluyendo = null) {
    const b = this.d.bolsas.find((x) => x.id === tramo.bolsa);
    if (!b) return 0;
    return this.semanas.filter((s) => {
      if (s.clave === excluyendo?.clave || !(tramo.desde <= s.jueves && s.jueves <= tramo.hasta)) return false;
      const m = this.d.marcas[s.clave], t = this.tipo(s);
      return m && m.origen !== 'empresa' && t && consumo(t, b) > 0;
    }).length;
  }
  superaMaximo(t, semana) {
    for (const tramo of this.tramosDe(semana)) {
      const b = this.d.bolsas.find((x) => x.id === tramo.bolsa);
      if (tramo.maximo == null || !b || consumo(t, b) === 0) continue;
      if (this.semanasEn(tramo, semana) + 1 > tramo.maximo) return true;
    }
    return false;
  }
  avisos(semana) {
    const t = this.tipo(semana);
    if (!t) return [];
    const r = [];
    const n = this.restriccion(semana);
    if (n) r.push(NIVELES[n].nombre);
    if (this.fueraDeVentana(t, semana)) r.push(`Fuera de los meses de ${t.nombre.toLowerCase()}`);
    if (this.d.marcas[semana.clave]?.origen !== 'empresa') {
      for (const tramo of this.tramosDe(semana)) {
        const b = this.d.bolsas.find((x) => x.id === tramo.bolsa);
        if (tramo.maximo == null || !b || consumo(t, b) === 0) continue;
        if (this.semanasEn(tramo) > tramo.maximo) r.push(`Más de ${tramo.maximo} en ${tramo.nombre}`);
      }
    }
    return r;
  }
  semanasConAviso() {
    return this.semanas.filter((s) => cuentaEn(s, this.anio) && !this.d.marcas[s.clave]?.excepcion && this.avisos(s).length).length;
  }
  tramosDelAnio() {
    return this.d.tramos.filter((t) => t.desde <= `${this.anio}-12-31` && t.hasta >= `${this.anio}-01-01`)
      .sort((a, b) => a.desde.localeCompare(b.desde));
  }

  // Propuesta a la empresa
  get propuesta() { return this.d.propuestas[String(this.anio)] ?? { estado: 'borrador', pedidas: {} }; }
  marcarEnviada() {
    const pedidas = {};
    for (const s of this.semanas) {
      const m = this.d.marcas[s.clave];
      if (cuentaEn(s, this.anio) && m?.origen === 'mio' && this.tipo(s)) pedidas[s.clave] = m.tipo;
    }
    this.d.propuestas[String(this.anio)] = { estado: 'enviada', enviada: isoDia(new Date()), pedidas };
  }
  marcarRespondida() {
    this.d.propuestas[String(this.anio)] = { ...this.propuesta, estado: 'respondida', respondida: isoDia(new Date()) };
  }
  volverABorrador() { this.d.propuestas[String(this.anio)] = { estado: 'borrador', pedidas: {} }; }
  comparacion() {
    const p = this.propuesta;
    const c = { pedidas: 0, concedidas: 0, noConcedidas: 0, cambiadas: 0, puestasEmpresa: 0 };
    for (const [clave, tipoId] of Object.entries(p.pedidas ?? {})) {
      c.pedidas++;
      if (this.d.marcas[clave]?.tipo === tipoId) c.concedidas++; else c.noConcedidas++;
    }
    for (const s of this.semanas) {
      if (!cuentaEn(s, this.anio) || !this.tipo(s)) continue;
      const o = this.d.marcas[s.clave].origen;
      if (o === 'cambio') c.cambiadas++;
      if (o === 'empresa') c.puestasEmpresa++;
    }
    return c;
  }
  pedidaNoConcedida(semana) {
    const p = this.propuesta;
    const t = p.pedidas?.[semana.clave];
    return p.estado === 'respondida' && t && this.d.marcas[semana.clave]?.tipo !== t;
  }

  /** Días que gastan de algún contador → días libres de la web. */
  diasLibres() {
    const r = [];
    for (const s of this.semanas) {
      const t = this.tipo(s);
      if (!cuentaEn(s, this.anio) || !t) continue;
      t.dias.forEach((d, i) => {
        const u = usoDe(d);
        if (u.tipo !== 'bolsa') return;
        const b = this.d.bolsas.find((x) => x.id === u.id);
        const tipo = b && tipoDeLibre(b);
        if (tipo) r.push({ fecha: s.dias[i], tipo });
      });
    }
    return r;
  }

  plantilla() {
    const { bolsas, tipos, periodos, tramos, ventanas } = this.d;
    return { nombre: `Plantilla ${this.anio}`, bolsas, tipos, periodos, tramos, ventanas };
  }
  importarPlantilla(p) {
    for (const k of ['bolsas', 'tipos', 'periodos', 'tramos', 'ventanas']) if (Array.isArray(p[k])) this.d[k] = p[k];
  }
}

/** Contador → tipo de día libre de la web (Vacaciones, Festivo…). */
export function tipoDeLibre(b) {
  const porId = { vacaciones: 'vacaciones', festivos: 'festivo', permiso: 'cierreEspecial', findes: 'finDeSemana' };
  return porId[b.id] ?? tipoDeTitulo(tituloEnCalendario(b)) ?? tipoDeTitulo(b.nombre);
}
