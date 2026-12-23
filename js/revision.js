// Revisar turnos (Services/RevisionTurnos.swift y TurnosMananaTarde.swift).
//
// Las revisiones se guardan con la misma forma que en la app de iPhone
// (fechas ISO), así una copia de seguridad sirve en las dos y los avisos
// marcados como revisados valen en ambas.
import { isoDia, deIsoDia, sumarDias, hoyIso } from './util.js';
import { minutosTrabajo } from './descansos.js';
import { contiene } from './periodo.js';

export const CATEGORIAS = [
  { id: 0, titulo: 'Descanso corto entre turnos', icono: '🛏', color: '#ff3b30' },
  { id: 1, titulo: 'Turnos demasiado cortos', icono: '🍴', color: '#ff9500' },
  { id: 2, titulo: 'Turno en tu día libre fijo', icono: '📌', color: '#af52de' },
  { id: 3, titulo: 'Turno en un día libre', icono: '🏖', color: '#ff2d55' },
  { id: 4, titulo: 'Semanas con menos días libres', icono: '📅', color: '#5856d6' },
  { id: 5, titulo: 'Semanas que no cuadran con tu jornada', icono: '⏰', color: '#007aff' }
];
export const esDeSemana = (categoria) => categoria === 4 || categoria === 5;

export const TITULOS_LIBRE = {
  vacaciones: 'Vacaciones',
  finDeSemana: 'Fin de semana libre',
  festivo: 'Compensación de festivos',
  cierreEspecial: 'Cierre especial'
};

const NOMBRES_DIA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const REFERENCIA_APPLE = Date.UTC(2001, 0, 1); // timeIntervalSinceReferenceDate

// ---------------------------------------------------------------------
// Fechas como las guarda la app
// ---------------------------------------------------------------------

/** Día 'AAAA-MM-DD' o fecha → ISO sin milésimas ("2026-12-09T23:00:00Z"). */
export function isoApp(valor) {
  const f = typeof valor === 'string' && valor.length === 10 ? deIsoDia(valor) : new Date(valor);
  return f.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** ISO de la app → día local 'AAAA-MM-DD'. */
export function diaDe(iso) {
  return isoDia(new Date(iso));
}

function segundosApple(dia) {
  return Math.trunc((deIsoDia(dia).getTime() - REFERENCIA_APPLE) / 1000);
}

export function claveFechas(inicio, fin) {
  return `${segundosApple(inicio)}-${segundosApple(fin)}`;
}

export function idAviso(aviso) {
  return `${aviso.categoria}|${segundosApple(diaDe(aviso.dia))}|${aviso.texto}`;
}

// ---------------------------------------------------------------------
// Textos (TextoTurno)
// ---------------------------------------------------------------------

function capitalizarPalabras(t) {
  return t.replace(/(^|\s)(\p{L})/gu, (m, s, l) => s + l.toUpperCase());
}

/** "Mié 9 Dic" (con el año si no es el actual). */
export function textoDia(dia) {
  const f = typeof dia === 'string' && dia.length === 10 ? deIsoDia(dia) : new Date(dia);
  const mismoAnio = f.getFullYear() === new Date().getFullYear();
  const semana = f.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
  const mes = f.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  return capitalizarPalabras(`${semana} ${f.getDate()} ${mes}${mismoAnio ? '' : ` ${f.getFullYear()}`}`);
}

/** "9:05" */
export function textoHora(fecha) {
  if (!fecha) return '—';
  const f = new Date(fecha);
  return `${f.getHours()}:${String(f.getMinutes()).padStart(2, '0')}`;
}

export function textoTramo(inicio, fin) {
  return `${textoHora(inicio)}–${textoHora(fin)}`;
}

/** "d MMM, H:mm" */
export function textoMomento(fecha) {
  const f = new Date(fecha);
  const mes = f.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
  return `${f.getDate()} ${mes}, ${textoHora(f)}`;
}

/** "10 h", "4 h 30 min", "45 min" */
export function textoHorasAviso(minutos) {
  const h = Math.trunc(minutos / 60), m = minutos % 60;
  if (m === 0) return `${h} h`;
  if (h === 0) return `${m} min`;
  return `${h} h ${m} min`;
}

// ---------------------------------------------------------------------
// Jornada (JornadaLaboral.swift)
// ---------------------------------------------------------------------

/** Tramos guardados (forma de la app) → { desde: día, horasSemanales, diasFijos, diasLibresSemana }. */
export function tramosDe(ajustes) {
  return (ajustes.jornadaTramos ?? [])
    .map((t) => ({ ...t, dia: diaDe(t.desde) }))
    .sort((a, b) => a.dia.localeCompare(b.dia));
}

export function tramoPara(dia, tramos) {
  let elegido = null;
  for (const t of tramos) if (t.dia <= dia) elegido = t;
  return elegido;
}

export function nombreDia(weekday) {
  return NOMBRES_DIA[(weekday - 1 + 7) % 7];
}

/** Lunes primero, domingo al final; 1 = domingo … 7 = sábado (como la app). */
export const DIAS_SEMANA = [2, 3, 4, 5, 6, 7, 1];

export function nombresDias(dias) {
  const lista = DIAS_SEMANA.filter((d) => dias.includes(d)).map(nombreDia);
  return lista.length ? lista.join(' y ') : 'ninguno';
}

const weekday = (dia) => deIsoDia(dia).getDay() + 1;

// ---------------------------------------------------------------------
// Semanas de un periodo: las que tienen el jueves dentro
// ---------------------------------------------------------------------

function lunesDe(dia) {
  const f = deIsoDia(dia);
  return isoDia(sumarDias(f, -((f.getDay() + 6) % 7)));
}

function semanasDelPeriodo(periodo) {
  const lista = [];
  let lunes = lunesDe(periodo.inicio);
  while (lunes < periodo.fin) {
    const jueves = isoDia(sumarDias(deIsoDia(lunes), 3));
    if (contiene(periodo, jueves)) lista.push(lunes);
    lunes = isoDia(sumarDias(deIsoDia(lunes), 7));
  }
  return lista;
}

const masDias = (dia, n) => isoDia(sumarDias(deIsoDia(dia), n));

// ---------------------------------------------------------------------
// Mañanas y tardes (TurnosPeriodo)
// ---------------------------------------------------------------------

export function turnosMananaTarde(periodo, jornadas, fichajes, hoy = hoyIso()) {
  const lunesSemanas = semanasDelPeriodo(periodo);
  const desde = lunesSemanas.length && lunesSemanas[0] < periodo.inicio ? lunesSemanas[0] : periodo.inicio;
  const finSemanas = lunesSemanas.length ? masDias(lunesSemanas[lunesSemanas.length - 1], 7) : periodo.fin;
  const hasta = finSemanas > periodo.fin ? finSemanas : periodo.fin;

  const turnos = new Map(); // día → true (mañana) / false (tarde)
  const primera = new Map();
  for (const f of fichajes) {
    if (!f.hora_inicio || f.fecha < desde || f.fecha >= hasta) continue;
    const e = new Date(f.hora_inicio);
    if (!primera.has(f.fecha) || e < primera.get(f.fecha)) primera.set(f.fecha, e);
  }
  for (const [dia, e] of primera) turnos.set(dia, e.getHours() < 12);
  for (const j of jornadas) {
    if (!j.inicio || j.fecha < desde || j.fecha >= hasta) continue;
    turnos.set(j.fecha, new Date(j.inicio).getHours() < 12);
  }

  let diasManana = 0, diasTarde = 0;
  for (const [dia, manana] of turnos) {
    if (!contiene(periodo, dia)) continue;
    if (manana) diasManana++; else diasTarde++;
  }

  const semanas = [];
  for (const lunes of lunesSemanas) {
    let m = 0, t = 0;
    for (let i = 0; i < 7; i++) {
      const v = turnos.get(masDias(lunes, i));
      if (v === true) m++; else if (v === false) t++;
    }
    if (m + t === 0) continue;
    semanas.push({ lunes, diasManana: m, diasTarde: t, tipo: t > m ? 'tarde' : (m > t ? 'manana' : 'mixta'), prevista: lunes > hoy });
  }
  return { diasManana, diasTarde, semanas };
}

// ---------------------------------------------------------------------
// La revisión
// ---------------------------------------------------------------------

/**
 * @param p.periodo      { inicio, fin (excluido), titulo, subtitulo }
 * @param p.clave        'desdeHoy' o claveFechas(...)
 * @param p.jornadas     filas de jornadas_previstas
 * @param p.fichajes     filas de fichajes
 * @param p.festivos     Map día → nombre
 * @param p.diasLibres   Map día → tipo
 * @param p.tramos       tramosDe(ajustes)
 * @param p.descansos    reglas(ajustes) de descansos.js
 * @param p.descansoMinimoHoras, p.turnoMinimoHoras
 * @param p.anterior     la última revisión con la misma clave (forma de la app) o null
 * @param p.revisados    Set de ids de avisos revisados
 */
export function revisar(p) {
  const { periodo, jornadas, fichajes, festivos, diasLibres, tramos, anterior, revisados } = p;
  const ahora = p.ahora ?? new Date();
  const hoy = isoDia(ahora);
  const descansos = p.descansos ?? [];
  const minimoDescanso = Math.round((p.descansoMinimoHoras ?? 12) * 60);
  const minimoTurno = Math.round((p.turnoMinimoHoras ?? 5) * 60);

  const mananasTardes = turnosMananaTarde(periodo, jornadas, fichajes, hoy);
  const lunesSemanas = semanasDelPeriodo(periodo);
  const primerLunes = lunesSemanas[0] ?? periodo.inicio;
  const desde = masDias(primerLunes < periodo.inicio ? primerLunes : periodo.inicio, -1);
  const finSemanas = lunesSemanas.length ? masDias(lunesSemanas[lunesSemanas.length - 1], 7) : periodo.fin;
  const hasta = masDias(finSemanas > periodo.fin ? finSemanas : periodo.fin, 1);

  // Turnos con hora (los guardados del calendario).
  const porDia = new Map();
  for (const j of jornadas) {
    if (!j.inicio || !j.fin || j.fecha < desde || j.fecha >= hasta) continue;
    const inicio = new Date(j.inicio), fin = new Date(j.fin);
    porDia.set(j.fecha, {
      dia: j.fecha, inicio, fin,
      minutosEvento: Math.max(0, Math.round((fin - inicio) / 60000)),
      get minutosTrabajo() { return minutosTrabajo(this.minutosEvento, this.dia, descansos); }
    });
  }
  const todos = [...porDia.values()].sort((a, b) => a.inicio - b.inicio);
  const delPeriodo = todos.filter((t) => contiene(periodo, t.dia));
  const ultimoConocido = todos.length ? todos[todos.length - 1].dia : null;

  const avisos = [];
  const aviso = (dia, categoria, texto) => avisos.push({ dia: isoApp(dia), categoria, texto });

  // 1. Descanso entre turnos.
  for (let i = 1; i < todos.length; i++) {
    const ant = todos[i - 1], sig = todos[i];
    if (!contiene(periodo, sig.dia)) continue;
    const minutos = Math.round((sig.inicio - ant.fin) / 60000);
    if (minutos < 0 || minutos >= minimoDescanso) continue;
    aviso(sig.dia, 0, `Sales el ${textoDia(ant.dia).toLowerCase()} a las ${textoHora(ant.fin)} y entras el ${textoDia(sig.dia).toLowerCase()} a las ${textoHora(sig.inicio)}: ${textoHorasAviso(minutos)} de descanso (mínimo ${textoHorasAviso(minimoDescanso)}).`);
  }

  // 2. Duración mínima, día libre fijo y turno en día libre.
  for (const t of delPeriodo) {
    const tramo = tramoPara(t.dia, tramos);
    const rango = textoTramo(t.inicio, t.fin);
    if (t.minutosEvento < minimoTurno) {
      aviso(t.dia, 1, `${textoDia(t.dia)}: turno de ${textoHorasAviso(t.minutosEvento)} (${rango}), menos de ${textoHorasAviso(minimoTurno)}. Sin ticket restaurant.`);
    }
    const ds = weekday(t.dia);
    if (tramo && (tramo.diasFijos ?? []).includes(ds)) {
      aviso(t.dia, 2, `${textoDia(t.dia)}: tienes turno (${rango}) y el ${nombreDia(ds)} es tu día libre fijo.`);
    }
    const libre = diasLibres.get(t.dia);
    if (libre) {
      aviso(t.dia, 3, `${textoDia(t.dia)}: tienes turno (${rango}) y es día de ${TITULOS_LIBRE[libre].toLowerCase()}.`);
    }
  }

  // 3. Semana a semana.
  const semanas = [];
  for (const lunes of lunesSemanas) {
    const dias = Array.from({ length: 7 }, (_, i) => masDias(lunes, i));
    const turnosSemana = dias.map((d) => porDia.get(d)).filter(Boolean);
    const libres = dias.filter((d) => diasLibres.has(d)).length;
    const minutos = turnosSemana.reduce((s, t) => s + t.minutosTrabajo, 0);
    const tramo = tramoPara(dias[3], tramos);
    const minutosJornada = tramo ? Math.round(tramo.horasSemanales * 60) : null;
    const completa = ultimoConocido ? ultimoConocido >= dias[6] : false;
    const comparable = completa && libres === 0 && turnosSemana.length > 0 && !!tramo;
    semanas.push(limpio({
      lunes: isoApp(lunes), minutosTrabajo: minutos, diasTrabajo: turnosSemana.length,
      diasLibresCalendario: libres, minutosJornada, comparable, completa
    }));

    if (!completa || !turnosSemana.length) continue;
    if (tramo && 7 - turnosSemana.length < tramo.diasLibresSemana) {
      aviso(lunes, 4, `Semana del ${textoDia(lunes).toLowerCase()}: trabajas ${turnosSemana.length} días y solo libras ${7 - turnosSemana.length} (te corresponden ${tramo.diasLibresSemana}).`);
    }
    if (comparable && minutos !== minutosJornada) {
      const dif = minutos - minutosJornada;
      aviso(lunes, 5, `Semana del ${textoDia(lunes).toLowerCase()}: ${textoHorasAviso(minutos)} de trabajo y tu jornada es de ${textoHorasAviso(minutosJornada)} (${dif > 0 ? '+' : '−'}${textoHorasAviso(Math.abs(dif))}).`);
    }
  }

  // 4. Datos del periodo.
  const minutosPlanificados = delPeriodo.reduce((s, t) => s + t.minutosTrabajo, 0);
  const diasConTicket = delPeriodo.filter((t) => t.minutosEvento >= minimoTurno).length;
  const festivosTrabajados = [];
  let festivosEnFestivo = 0, domingosTrabajados = 0;
  for (const t of delPeriodo) {
    const esFestivo = festivos.has(t.dia);
    const esDomingo = weekday(t.dia) === 1;
    if (esFestivo || esDomingo) {
      festivosTrabajados.push(isoApp(t.dia));
      if (esFestivo) festivosEnFestivo++; else domingosTrabajados++;
    }
  }
  const festivosDelPeriodo = [...festivos.keys()].filter((d) => contiene(periodo, d)).sort()
    .map((d) => ({ dia: isoApp(d), nombre: festivos.get(d) || 'Festivo' }));

  // Semanas seguidas del mismo turno.
  const rachas = [];
  let actual = null;
  let semanaAnterior = null;
  for (const s of mananasTardes.semanas) {
    const tipo = s.tipo === 'manana' ? true : (s.tipo === 'tarde' ? false : null);
    const seguida = semanaAnterior && masDias(semanaAnterior, 7) === s.lunes;
    if (tipo !== null && actual && actual.manana === tipo && seguida) {
      actual.semanas++;
    } else {
      if (actual) rachas.push({ manana: actual.manana, desde: isoApp(actual.desde), semanas: actual.semanas });
      actual = tipo !== null ? { manana: tipo, desde: s.lunes, semanas: 1 } : null;
    }
    semanaAnterior = s.lunes;
  }
  if (actual) rachas.push({ manana: actual.manana, desde: isoApp(actual.desde), semanas: actual.semanas });

  // Días seguidos trabajando.
  let maxDiasSeguidos = 0, seguidos = 0, diaAnterior = null;
  for (const t of delPeriodo) {
    seguidos = diaAnterior && masDias(diaAnterior, 1) === t.dia ? seguidos + 1 : 1;
    maxDiasSeguidos = Math.max(maxDiasSeguidos, seguidos);
    diaAnterior = t.dia;
  }

  // Cambios desde la revisión anterior (solo los días que entran en las dos).
  const cambios = [];
  if (anterior) {
    const comunDesde = diaDe(anterior.inicio) > periodo.inicio ? diaDe(anterior.inicio) : periodo.inicio;
    const comunHasta = diaDe(anterior.fin) < periodo.fin ? diaDe(anterior.fin) : periodo.fin;
    const antes = new Map();
    for (const t of anterior.turnos ?? []) {
      const d = diaDe(t.dia);
      if (d >= comunDesde && d < comunHasta) antes.set(d, t);
    }
    const ahoraMap = new Map();
    for (const t of delPeriodo) if (t.dia >= comunDesde && t.dia < comunHasta) ahoraMap.set(t.dia, t);
    const mismoMinuto = (x, y) => (x == null && y == null)
      || (x != null && y != null && Math.floor(new Date(x).getTime() / 60000) === Math.floor(new Date(y).getTime() / 60000));
    for (const dia of [...new Set([...antes.keys(), ...ahoraMap.keys()])].sort()) {
      const a = antes.get(dia), b = ahoraMap.get(dia);
      if (mismoMinuto(a?.inicio, b?.inicio) && mismoMinuto(a?.fin, b?.fin)) continue;
      if (!b && dia < hoy) continue;
      cambios.push(limpio({
        id: crypto.randomUUID().toUpperCase(), dia: isoApp(dia), detectado: anterior.hecha,
        antesInicio: a ? isoApp(a.inicio) : null, antesFin: a ? isoApp(a.fin) : null,
        despuesInicio: b ? isoApp(b.inicio) : null, despuesFin: b ? isoApp(b.fin) : null, visto: true
      }));
    }
  }

  const libresConNombre = [...diasLibres].filter(([d]) => d >= desde && d < hasta)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([d, tipo]) => ({ dia: isoApp(d), nombre: TITULOS_LIBRE[tipo] }));

  const turnoApp = (t) => ({ dia: isoApp(t.dia), inicio: isoApp(t.inicio), fin: isoApp(t.fin) });
  const pendientes = avisos.filter((a) => !revisados.has(idAviso(a))).length;

  return limpio({
    id: crypto.randomUUID().toUpperCase(),
    hecha: isoApp(ahora),
    titulo: periodo.titulo,
    inicio: isoApp(periodo.inicio),
    fin: isoApp(periodo.fin),
    turnos: delPeriodo.map(turnoApp),
    avisos: pendientes,
    subtitulo: periodo.subtitulo,
    clave: p.clave,
    detalle: limpio({
      avisos, anterior: anterior?.hecha ?? null, cambios, semanas,
      minutosPlanificados, diasConTicket,
      festivosTrabajados, festivosEnFestivo, domingosTrabajados, festivosDelPeriodo,
      diasManana: mananasTardes.diasManana, diasTarde: mananasTardes.diasTarde,
      semanasManana: mananasTardes.semanas.filter((s) => s.tipo === 'manana').length,
      semanasTarde: mananasTardes.semanas.filter((s) => s.tipo === 'tarde').length,
      semanasMixtas: mananasTardes.semanas.filter((s) => s.tipo === 'mixta').length,
      rachas, maxDiasSeguidos, tieneJornada: tramos.length > 0,
      turnosContexto: todos.map(turnoApp), diasLibres: libresConNombre
    })
  });
}

function limpio(objeto) {
  return Object.fromEntries(Object.entries(objeto).filter(([, v]) => v !== null && v !== undefined));
}

export function rachaMaxima(detalle, manana) {
  return Math.max(0, ...(detalle.rachas ?? []).filter((r) => r.manana === manana).map((r) => r.semanas));
}
