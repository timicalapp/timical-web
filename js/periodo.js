// Meses, trimestres y años (Services/Periodo.swift).
// Los periodos usan días 'AAAA-MM-DD': inicio incluido, fin EXCLUIDO.
import { isoDia, deIsoDia, sumarDias } from './util.js';

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** 0 = año fiscal por semanas (52/53); 1…12 = mes en que empiezan los trimestres. */
export const CALENDARIO_SEMANAS = 0;

// ---------------------------------------------------------------------
// Año fiscal por semanas: termina el último sábado de septiembre; cada
// trimestre tiene 13 semanas (14 el primero en los años de 53 semanas).
// ---------------------------------------------------------------------

function finAnioFiscal(anio) {
  const treinta = new Date(anio, 8, 30);
  return sumarDias(treinta, -((treinta.getDay() + 1) % 7));
}

function inicioAnioFiscal(anio) {
  return sumarDias(finAnioFiscal(anio - 1), 1);
}

function anioFiscalDe(fecha) {
  const anio = fecha.getFullYear();
  return fecha > finAnioFiscal(anio) ? anio + 1 : anio;
}

function trimestresFiscales(anio) {
  const inicio = inicioAnioFiscal(anio);
  const finExclusivo = sumarDias(finAnioFiscal(anio), 1);
  const semanas = Math.round((finExclusivo - inicio) / 86400000 / 7);
  const reparto = [semanas - 39, 13, 13, 13];
  const lista = [];
  let desde = inicio;
  for (const s of reparto) {
    const hasta = sumarDias(desde, s * 7);
    lista.push({ inicio: desde, fin: hasta });
    desde = hasta;
  }
  return lista;
}

function textoDiaMes(fecha, conAnio) {
  return `${fecha.getDate()} ${MESES_CORTOS[fecha.getMonth()]}${conAnio ? ` ${fecha.getFullYear()}` : ''}`;
}

function crear(tipo, inicio, fin, titulo, subtitulo, mesInicioFiscal) {
  return { tipo, inicio: isoDia(inicio), fin: isoDia(fin), titulo, subtitulo, mesInicioFiscal };
}

/** El periodo de ese tipo ('mes', 'trimestre', 'anio') que contiene la fecha. */
export function periodoQueContiene(fecha, tipo, mesInicioFiscal = CALENDARIO_SEMANAS) {
  const anio = fecha.getFullYear();
  const mes = fecha.getMonth() + 1;
  const fiscal = mesInicioFiscal >= 0 && mesInicioFiscal <= 12 ? mesInicioFiscal : 1;

  if (tipo === 'mes') {
    const inicio = new Date(anio, mes - 1, 1);
    const titulo = `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)} ${anio}`;
    return crear('mes', inicio, new Date(anio, mes, 1), titulo, null, fiscal);
  }

  if (tipo === 'anio') {
    return crear('anio', new Date(anio, 0, 1), new Date(anio + 1, 0, 1), String(anio), null, fiscal);
  }

  if (fiscal === CALENDARIO_SEMANAS) {
    const dia = new Date(anio, fecha.getMonth(), fecha.getDate());
    const af = anioFiscalDe(dia);
    const lista = trimestresFiscales(af);
    let i = lista.findIndex((t) => dia >= t.inicio && dia < t.fin);
    if (i < 0) i = 0;
    const t = lista[i];
    const ultimo = sumarDias(t.fin, -1);
    const semanas = Math.round((t.fin - t.inicio) / 86400000 / 7);
    const mismoAnio = t.inicio.getFullYear() === ultimo.getFullYear();
    const subtitulo = `${textoDiaMes(t.inicio, !mismoAnio)} – ${textoDiaMes(ultimo, true)} · ${semanas} semanas`;
    return crear('trimestre', t.inicio, t.fin, `Q${i + 1} FY${String(af % 100).padStart(2, '0')}`, subtitulo, fiscal);
  }

  const desplazamiento = (mes - fiscal + 12) % 12;
  const numero = Math.floor(desplazamiento / 3) + 1;
  const anioInicio = mes >= fiscal ? anio : anio - 1;
  const inicio = new Date(anioInicio, fiscal - 1 + (numero - 1) * 3, 1);
  const fin = new Date(inicio.getFullYear(), inicio.getMonth() + 3, 1);
  const ultimo = sumarDias(fin, -1);
  let titulo;
  if (fiscal === 1) {
    titulo = `T${numero} ${anioInicio}`;
  } else {
    const finAnio = new Date(anioInicio, fiscal - 1 + 11, 1);
    titulo = `T${numero} · Año fiscal ${finAnio.getFullYear()}`;
  }
  const subtitulo = inicio.getFullYear() === ultimo.getFullYear()
    ? `${MESES_CORTOS[inicio.getMonth()]}–${MESES_CORTOS[ultimo.getMonth()]} ${ultimo.getFullYear()}`
    : `${MESES_CORTOS[inicio.getMonth()]} ${inicio.getFullYear()} – ${MESES_CORTOS[ultimo.getMonth()]} ${ultimo.getFullYear()}`;
  return crear('trimestre', inicio, fin, titulo, subtitulo, fiscal);
}

/** El periodo anterior (-1) o siguiente (+1) del mismo tipo. */
export function desplazar(periodo, cantidad) {
  const inicio = deIsoDia(periodo.inicio);
  if (periodo.tipo === 'trimestre' && periodo.mesInicioFiscal === CALENDARIO_SEMANAS) {
    let actual = periodo;
    for (let i = 0; i < Math.abs(cantidad); i++) {
      const fecha = cantidad > 0 ? deIsoDia(actual.fin) : sumarDias(deIsoDia(actual.inicio), -1);
      actual = periodoQueContiene(fecha, 'trimestre', periodo.mesInicioFiscal);
    }
    return actual;
  }
  const meses = { mes: 1, trimestre: 3, anio: 12 }[periodo.tipo];
  const fecha = new Date(inicio.getFullYear(), inicio.getMonth() + cantidad * meses, 1);
  return periodoQueContiene(fecha, periodo.tipo, periodo.mesInicioFiscal);
}

/** Un periodo con fechas a elegir (hasta incluido). */
export function periodoPersonalizado(desde, hastaIncluido, titulo = null) {
  const inicio = deIsoDia(desde);
  const ultimo = deIsoDia(hastaIncluido);
  const rango = `${textoDiaMes(inicio, true)} – ${textoDiaMes(ultimo, true)}`;
  return {
    tipo: 'mes', inicio: desde, fin: isoDia(sumarDias(ultimo, 1)),
    titulo: titulo ?? rango, subtitulo: titulo ? rango : null, mesInicioFiscal: CALENDARIO_SEMANAS
  };
}

export function contiene(periodo, dia) {
  return dia >= periodo.inicio && dia < periodo.fin;
}
