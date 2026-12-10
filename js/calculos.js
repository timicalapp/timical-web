// Las cuentas del Resumen (Services/EstadisticasPeriodo.swift y
// Services/CalculosAnuales.swift). Todo en minutos enteros.
import { minutosDeHoras, deIsoDia, isoDia, hoyIso } from './util.js';

const abierto = (f) => f.hora_inicio && !f.hora_fin;
const minutos = (f) => minutosDeHoras(f.horas_trabajadas);

/**
 * Estadísticas de un periodo (desde/hasta 'AAAA-MM-DD', incluidos).
 * - Solo se compara un día si tiene jornada prevista, todos sus fichajes
 *   están cerrados y tiene horas de Turno o Festivo.
 * - Las Complementarias van aparte.
 */
export function estadisticas({ desde, hasta, fichajes, jornadas, subdivisiones = [] }) {
  const previstos = new Map();
  for (const j of jornadas) {
    if (j.fecha >= desde && j.fecha <= hasta) previstos.set(j.fecha, j.minutos_trabajo);
  }

  const porDia = new Map();
  for (const f of fichajes) {
    if (f.fecha < desde || f.fecha > hasta) continue;
    if (!porDia.has(f.fecha)) porDia.set(f.fecha, []);
    porDia.get(f.fecha).push(f);
  }

  const dias = [];
  for (const [dia, delDia] of porDia) {
    const normales = delDia.filter((f) => f.tipo !== 'Complementarias');
    const complementarias = delDia.filter((f) => f.tipo === 'Complementarias');
    const cerrados = normales.filter((f) => !abierto(f));
    const entradas = normales.map((f) => f.hora_inicio).filter(Boolean).map((x) => new Date(x));
    const salidas = cerrados.map((f) => f.hora_fin).filter(Boolean).map((x) => new Date(x));
    const d = {
      dia,
      minutosNormales: cerrados.reduce((s, f) => s + minutos(f), 0),
      minutosComplementarias: complementarias.filter((f) => !abierto(f)).reduce((s, f) => s + minutos(f), 0),
      previstos: previstos.has(dia) ? previstos.get(dia) : null,
      abierto: delDia.some(abierto),
      festivo: delDia.some((f) => f.es_festivo),
      primeraEntrada: entradas.length ? new Date(Math.min(...entradas)) : null,
      ultimaSalida: salidas.length ? new Date(Math.max(...salidas)) : null
    };
    d.tieneNormales = d.minutosNormales > 0 || d.primeraEntrada != null;
    d.comparable = d.previstos != null && !d.abierto && d.tieneNormales;
    d.diferencia = d.minutosNormales - (d.previstos ?? 0);
    dias.push(d);
  }

  const trabajados = dias.filter((d) => d.tieneNormales);
  const comparables = dias.filter((d) => d.comparable);
  const suma = (lista, campo) => lista.reduce((s, d) => s + (typeof campo === 'function' ? campo(d) : d[campo]), 0);

  const entradas = trabajados.filter((d) => d.primeraEntrada)
    .map((d) => d.primeraEntrada.getHours() * 60 + d.primeraEntrada.getMinutes());
  const salidas = trabajados.filter((d) => d.ultimaSalida)
    .map((d) => Math.round((d.ultimaSalida - deIsoDia(d.dia)) / 60000));

  const porDiaSemana = Array.from({ length: 7 }, (_, i) => ({ indice: i, dias: 0, minutos: 0 }));
  for (const d of trabajados) {
    if (d.minutosNormales <= 0) continue;
    const i = (deIsoDia(d.dia).getDay() + 6) % 7;
    porDiaSemana[i].dias++;
    porDiaSemana[i].minutos += d.minutosNormales;
  }

  const masLargo = trabajados.reduce((m, d) => (!m || d.minutosNormales > m.minutosNormales ? d : m), null);

  return {
    minutosFichados: suma(trabajados, 'minutosNormales'),
    minutosFichadosComparados: suma(comparables, 'minutosNormales'),
    minutosPrevistos: suma(comparables, (d) => d.previstos ?? 0),
    minutosDiferencia: suma(comparables, 'diferencia'),
    diasTrabajados: trabajados.length,
    diasComparados: comparables.length,
    diasSinPrevista: trabajados.filter((d) => d.previstos == null && !d.abierto).length,
    fichajesAbiertos: fichajes.filter((f) => f.fecha >= desde && f.fecha <= hasta && abierto(f)).length,
    festivosTrabajados: dias.filter((d) => d.festivo).length,
    minutosComplementarias: suma(dias, 'minutosComplementarias'),
    diasComplementarias: dias.filter((d) => d.minutosComplementarias > 0).length,
    mediaEntrada: entradas.length ? Math.round(entradas.reduce((a, b) => a + b, 0) / entradas.length) : null,
    mediaSalida: salidas.length ? Math.round(salidas.reduce((a, b) => a + b, 0) / salidas.length) : null,
    mediaPorDia: trabajados.length ? Math.round(suma(trabajados, 'minutosNormales') / trabajados.length) : null,
    diaMasLargo: masLargo ? { dia: masLargo.dia, minutos: masLargo.minutosNormales } : null,
    porDiaSemana,
    comparativa: subdivisiones.map((p) => {
      const suyos = dias.filter((d) => d.dia >= p.desde && d.dia <= p.hasta);
      const comp = suyos.filter((d) => d.comparable);
      return {
        titulo: p.titulo,
        minutosFichados: suma(suyos.filter((d) => d.tieneNormales), 'minutosNormales'),
        minutosPrevistos: suma(comp, (d) => d.previstos ?? 0),
        minutosDiferencia: suma(comp, 'diferencia')
      };
    })
  };
}

/**
 * Días libres de un tipo frente a su objetivo. Cada fin de semana libre
 * cuenta una vez aunque sean dos días.
 */
export function resumenDiasLibres(diasLibres, tipo, objetivo, anio) {
  const dias = [...new Set(
    diasLibres.filter((d) => d.tipo === tipo && d.fecha.startsWith(`${anio}-`)).map((d) => d.fecha)
  )];
  let unidades = dias;
  if (tipo === 'finDeSemana') {
    const ultimoPorSemana = new Map();
    for (const dia of dias) {
      const f = deIsoDia(dia);
      const lunes = isoDia(new Date(f.getFullYear(), f.getMonth(), f.getDate() - ((f.getDay() + 6) % 7)));
      if (!ultimoPorSemana.has(lunes) || dia > ultimoPorSemana.get(lunes)) ultimoPorSemana.set(lunes, dia);
    }
    unidades = [...ultimoPorSemana.values()];
  }
  const hoy = hoyIso();
  const disfrutados = unidades.filter((d) => d <= hoy).length;
  return {
    objetivo,
    disfrutados,
    planificados: unidades.length - disfrutados,
    restantes: Math.max(objetivo - disfrutados, 0)
  };
}

/** Las cuentas del año (CalculosAnuales.calcular). */
export function resumenAnual({ anio, fichajes, jornadas, diasLibres, objetivos }) {
  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;
  const delAnio = fichajes.filter((f) => f.fecha >= desde && f.fecha <= hasta);
  const normales = delAnio.filter((f) => f.tipo !== 'Complementarias');

  const minutosReales = normales.reduce((s, f) => s + minutos(f), 0);
  const minutosObjetivo = minutosDeHoras(objetivos.horas_anuales);

  // Overtime por mes, con signo, solo en días evaluables.
  const previstos = new Map(jornadas.filter((j) => j.fecha >= desde && j.fecha <= hasta)
    .map((j) => [j.fecha, j.minutos_trabajo]));
  const porDia = new Map();
  for (const f of delAnio) {
    if (!porDia.has(f.fecha)) porDia.set(f.fecha, []);
    porDia.get(f.fecha).push(f);
  }
  const extraPorMes = Array(12).fill(0);
  for (const [dia, delDia] of porDia) {
    if (!previstos.has(dia) || delDia.some(abierto)) continue;
    const norm = delDia.filter((f) => f.tipo !== 'Complementarias');
    if (!norm.length) continue;
    const mes = Number(dia.slice(5, 7)) - 1;
    extraPorMes[mes] += norm.reduce((s, f) => s + minutos(f), 0) - previstos.get(dia);
  }

  const hoy = hoyIso();
  const conFichajes = new Set(delAnio.map((f) => f.fecha));
  const minutosPlanificados = [...previstos]
    .filter(([dia]) => dia >= hoy && !conFichajes.has(dia))
    .reduce((s, [, m]) => s + m, 0);

  const complementarias = delAnio.filter((f) => f.tipo === 'Complementarias');

  return {
    anio,
    minutosObjetivo,
    minutosReales,
    minutosRestantes: Math.max(minutosObjetivo - minutosReales, 0),
    minutosExtra: extraPorMes.reduce((a, b) => a + b, 0),
    extraPorMes,
    minutosPlanificados,
    minutosComplementarias: complementarias.reduce((s, f) => s + minutos(f), 0),
    diasComplementarias: new Set(complementarias.map((f) => f.fecha)).size,
    objetivoFestivos: objetivos.objetivo_festivos,
    festivosTrabajados: new Set(delAnio.filter((f) => f.es_festivo).map((f) => f.fecha)).size,
    diasTrabajados: new Set(normales.map((f) => f.fecha)).size,
    vacaciones: resumenDiasLibres(diasLibres, 'vacaciones', objetivos.objetivo_dias_vacaciones, anio),
    finesDeSemana: resumenDiasLibres(diasLibres, 'finDeSemana', objetivos.objetivo_fines_de_semana, anio),
    compensacionFestivos: resumenDiasLibres(diasLibres, 'festivo', objetivos.objetivo_compensacion_festivos, anio),
    cierreEspecial: resumenDiasLibres(diasLibres, 'cierreEspecial', objetivos.objetivo_cierre_especial, anio)
  };
}

export const TIPOS_DIA_LIBRE = {
  vacaciones: 'Vacaciones',
  finDeSemana: 'Fin de semana libre',
  festivo: 'Compensación de festivos',
  cierreEspecial: 'Cierre especial'
};
