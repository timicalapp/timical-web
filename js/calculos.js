// Las cuentas del Resumen (Services/EstadisticasPeriodo.swift y
// Services/CalculosAnuales.swift). Todo en minutos enteros.
import { minutosPermiso, enDia } from './ausencias.js';
import { minutosComp, minutosOrdinarios, previstoOrdinario } from './complementarias.js';
import { tramoPara } from './revision.js';
import { minutosDeHoras, deIsoDia, isoDia, hoyIso, sumarDias, esDomingo } from './util.js';

const abierto = (f) => f.hora_inicio && !f.hora_fin;
// Cuenta como festivo trabajado: el marcado como festivo y cualquier domingo,
// también los fichajes guardados antes sin la marca.
const cuentaFestivo = (f) => f.es_festivo || esDomingo(f.fecha);

/**
 * Estadísticas de un periodo (desde/hasta 'AAAA-MM-DD', incluidos).
 * - Solo se compara un día si tiene jornada prevista, todos sus fichajes
 *   están cerrados y tiene horas de Turno o Festivo.
 * - Las Complementarias van aparte.
 */
export function estadisticas({ desde, hasta, fichajes, jornadas, subdivisiones = [], ausencias = [] }) {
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

  // Los días con permiso entran aunque no haya fichajes.
  for (const dia of diasConAusencia(ausencias, desde, hasta)) {
    if (!porDia.has(dia) && previstos.has(dia)) porDia.set(dia, []);
  }

  const dias = [];
  for (const [dia, delDia] of porDia) {
    const normales = delDia.filter((f) => f.tipo !== 'Complementarias');
    const cerrados = normales.filter((f) => !abierto(f));
    const entradas = normales.map((f) => f.hora_inicio).filter(Boolean).map((x) => new Date(x));
    const salidas = cerrados.map((f) => f.hora_fin).filter(Boolean).map((x) => new Date(x));
    const d = {
      dia,
      minutosNormales: cerrados.reduce((s, f) => s + minutosOrdinarios(f), 0),
      minutosComplementarias: delDia.reduce((s, f) => s + minutosComp(f), 0),
      previstos: previstoOrdinario(previstos.has(dia) ? previstos.get(dia) : null, delDia),
      abierto: delDia.some(abierto),
      festivo: delDia.some(cuentaFestivo),
      primeraEntrada: entradas.length ? new Date(Math.min(...entradas)) : null,
      ultimaSalida: salidas.length ? new Date(Math.max(...salidas)) : null
    };
    d.tieneNormales = d.minutosNormales > 0 || d.primeraEntrada != null;
    const permiso = minutosPermiso({ ausencias, dia, previsto: d.previstos, fichado: d.minutosNormales, abierto: d.abierto });
    d.permiso = permiso.minutos;
    d.comparable = d.previstos != null && !d.abierto && (d.tieneNormales || permiso.hay);
    d.diferencia = d.minutosNormales + d.permiso - (d.previstos ?? 0);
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
    minutosPermisos: suma(dias, 'permiso'),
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

/**
 * Cierres especiales que cuentan como horas trabajadas: cada día vale la
 * jornada semanal de esa fecha entre 5. No se suma en un día que ya tiene
 * fichajes o un permiso que cuenta.
 */
function horasDeCierres(desde, hasta, tramos, fichajes, ausencias, diasLibres) {
  const ocupados = new Set([
    ...fichajes.filter((f) => f.tipo !== 'Complementarias').map((f) => f.fecha),
    ...diasConAusencia(ausencias.filter((a) => a.cuenta), desde, hasta)
  ]);
  const porDia = new Map();
  const sinJornada = new Set();
  for (const d of diasLibres) {
    if (d.tipo !== 'cierreEspecial' || d.fecha < desde || d.fecha > hasta || ocupados.has(d.fecha) || porDia.has(d.fecha)) continue;
    const horas = tramoPara(d.fecha, tramos)?.horasSemanales;
    if (horas > 0) porDia.set(d.fecha, Math.round(horas * 60 / 5));
    else sinJornada.add(d.fecha);
  }
  return { porDia, sinJornada: sinJornada.size };
}

/**
 * Las cuentas del año (CalculosAnuales.calcular). `tramosCierres` son los
 * tramos de jornada, y solo se pasan si los cierres especiales cuentan.
 */
export function resumenAnual({ anio, fichajes, jornadas, diasLibres, objetivos, ausencias = [], tramosCierres = null }) {
  const desde = `${anio}-01-01`;
  const hasta = `${anio}-12-31`;
  const delAnio = fichajes.filter((f) => f.fecha >= desde && f.fecha <= hasta);
  const normales = delAnio.filter((f) => f.tipo !== 'Complementarias');

  let minutosReales = normales.reduce((s, f) => s + minutosOrdinarios(f), 0);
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
  for (const dia of diasConAusencia(ausencias, desde, hasta)) {
    if (!porDia.has(dia)) porDia.set(dia, []);
  }
  let minutosPermisos = 0;
  for (const [dia, delDia] of porDia) {
    const norm = delDia.filter((f) => f.tipo !== 'Complementarias');
    const fichado = norm.reduce((s, f) => s + minutosOrdinarios(f), 0);
    const previsto = previstoOrdinario(previstos.get(dia) ?? null, delDia);
    const permiso = minutosPermiso({ ausencias, dia, previsto, fichado, abierto: delDia.some(abierto) });
    minutosPermisos += permiso.minutos;
    if (!previstos.has(dia) || delDia.some(abierto) || (!norm.length && !permiso.hay)) continue;
    const mes = Number(dia.slice(5, 7)) - 1;
    extraPorMes[mes] += fichado + permiso.minutos - previsto;
  }
  minutosReales += minutosPermisos;

  const hoy = hoyIso();
  const cierres = tramosCierres
    ? horasDeCierres(desde, hasta, tramosCierres, delAnio, ausencias, diasLibres)
    : { porDia: new Map(), sinJornada: 0 };
  let minutosCierres = 0, minutosCierresPrevistos = 0;
  for (const [dia, m] of cierres.porDia) {
    if (dia <= hoy) minutosCierres += m;
    else minutosCierresPrevistos += m;
  }
  minutosReales += minutosCierres;
  const conFichajes = new Set(delAnio.map((f) => f.fecha));
  const minutosPlanificados = [...previstos]
    .filter(([dia]) => dia >= hoy && !conFichajes.has(dia) && !cierres.porDia.has(dia))
    .reduce((s, [, m]) => s + m, minutosCierresPrevistos);

  const complementarias = delAnio.filter((f) => f.tipo === 'Complementarias' || minutosComp(f) > 0);

  return {
    anio,
    minutosObjetivo,
    minutosReales,
    minutosPermisos,
    minutosCierres,
    minutosCierresPrevistos,
    cierresSinJornada: cierres.sinJornada,
    minutosRestantes: Math.max(minutosObjetivo - minutosReales, 0),
    minutosExtra: extraPorMes.reduce((a, b) => a + b, 0),
    extraPorMes,
    minutosPlanificados,
    minutosComplementarias: complementarias.reduce((s, f) => s + minutosComp(f), 0),
    diasComplementarias: new Set(complementarias.map((f) => f.fecha)).size,
    objetivoFestivos: objetivos.objetivo_festivos,
    festivosTrabajados: new Set(delAnio.filter(cuentaFestivo).map((f) => f.fecha)).size,
    diasTrabajados: new Set(normales.map((f) => f.fecha)).size,
    vacaciones: resumenDiasLibres(diasLibres, 'vacaciones', objetivos.objetivo_dias_vacaciones, anio),
    finesDeSemana: resumenDiasLibres(diasLibres, 'finDeSemana', objetivos.objetivo_fines_de_semana, anio),
    compensacionFestivos: resumenDiasLibres(diasLibres, 'festivo', objetivos.objetivo_compensacion_festivos, anio),
    cierreEspecial: resumenDiasLibres(diasLibres, 'cierreEspecial', objetivos.objetivo_cierre_especial, anio)
  };
}

/** Los días (hasta hoy) del periodo que tienen algún permiso. */
function diasConAusencia(ausencias, desde, hasta) {
  const dias = new Set();
  const tope = hasta < hoyIso() ? hasta : hoyIso();
  for (const a of ausencias) {
    for (let d = a.desde > desde ? a.desde : desde; d <= a.hasta && d <= tope; d = isoDia(sumarDias(deIsoDia(d), 1))) {
      if (enDia([a], d).length) dias.add(d);
    }
  }
  return dias;
}

export const TIPOS_DIA_LIBRE = {
  vacaciones: 'Vacaciones',
  finDeSemana: 'Fin de semana libre',
  festivo: 'Compensación de festivos',
  cierreEspecial: 'Cierre especial'
};

/**
 * La racha más larga de días seguidos con fichajes que toca el periodo
 * (AvisosDescanso.rachaMasLarga). Cuentan todos los fichajes cerrados.
 */
export function rachaMasLarga(fichajes, desde, hasta) {
  const dias = [...new Set(fichajes.filter((f) => f.hora_inicio && f.hora_fin).map((f) => f.fecha))].sort();
  let mejor = null, inicio = null, anterior = null, n = 0;
  const cerrar = () => {
    if (!inicio) return;
    const r = { dias: n, inicio, fin: anterior };
    if (r.fin >= desde && r.inicio <= hasta && (!mejor || r.dias > mejor.dias || (r.dias === mejor.dias && r.inicio > mejor.inicio))) mejor = r;
  };
  for (const d of dias) {
    if (anterior && isoDia(sumarDias(deIsoDia(anterior), 1)) === d) { n++; } else { cerrar(); inicio = d; n = 1; }
    anterior = d;
  }
  cerrar();
  return mejor;
}

/**
 * Días y semanas de mañana y de tarde (TurnosMananaTarde.swift). Un día es de
 * tarde si el turno empieza a las 12:00 o después; la hora sale del turno del
 * calendario y, si no lo tiene, del primer fichaje. Una semana cuenta en el
 * periodo que tiene su jueves.
 */
export function turnosPeriodo({ desde, hasta, jornadas, fichajes }) {
  const hoy = hoyIso();
  const turno = new Map();
  const primera = new Map();
  for (const f of fichajes) {
    if (!f.hora_inicio) continue;
    const h = new Date(f.hora_inicio);
    if (!primera.has(f.fecha) || h < primera.get(f.fecha)) primera.set(f.fecha, h);
  }
  for (const [dia, h] of primera) turno.set(dia, h.getHours() < 12 ? 'manana' : 'tarde');
  for (const j of jornadas) {
    if (j.inicio && j.minutos_trabajo > 0) turno.set(j.fecha, new Date(j.inicio).getHours() < 12 ? 'manana' : 'tarde');
  }
  const r = { diasManana: 0, diasTarde: 0, previstosManana: 0, previstosTarde: 0, semanasManana: 0, semanasTarde: 0, semanasMixtas: 0, semanasPrevistas: 0 };
  for (const [dia, t] of turno) {
    if (dia < desde || dia > hasta) continue;
    if (t === 'manana') { r.diasManana++; if (dia > hoy) r.previstosManana++; } else { r.diasTarde++; if (dia > hoy) r.previstosTarde++; }
  }
  const d0 = deIsoDia(desde);
  let lunes = sumarDias(d0, -((d0.getDay() + 6) % 7));
  const fin = deIsoDia(hasta);
  while (lunes <= fin) {
    const jueves = isoDia(sumarDias(lunes, 3));
    if (jueves >= desde && jueves <= hasta) {
      let m = 0, t = 0;
      for (let i = 0; i < 7; i++) {
        const x = turno.get(isoDia(sumarDias(lunes, i)));
        if (x === 'manana') m++; else if (x === 'tarde') t++;
      }
      if (m + t > 0) {
        if (t > m) r.semanasTarde++; else if (m > t) r.semanasManana++; else r.semanasMixtas++;
        if (isoDia(lunes) > hoy) r.semanasPrevistas++;
      }
    }
    lunes = sumarDias(lunes, 7);
  }
  r.hayDatos = r.diasManana + r.diasTarde > 0;
  return r;
}

/** ¿Llegarás al objetivo? (PrevisionAnual.swift). Solo para el año en curso. */
export function previsionAnual(anual, hoy = new Date()) {
  if (hoy.getFullYear() !== anual.anio || !anual.minutosObjetivo) return null;
  const inicio = new Date(anual.anio, 0, 1), fin = new Date(anual.anio + 1, 0, 1);
  const diasAnio = Math.round((fin - inicio) / 86400000);
  const transcurridos = Math.round((new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()) - inicio) / 86400000) + 1;
  const semanasRestantes = Math.max(diasAnio - transcurridos, 0) / 7;
  return {
    semanasRestantes,
    porSemana: semanasRestantes >= 1 ? Math.round(anual.minutosRestantes / semanasRestantes) : null,
    alRitmo: transcurridos >= 28 ? Math.round(anual.minutosReales * diasAnio / transcurridos) : null,
    conPlanificado: anual.minutosPlanificados > 0 ? anual.minutosReales + anual.minutosPlanificados : null
  };
}
