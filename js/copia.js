// Copia de seguridad en el mismo formato que la app de iPhone
// (Services/CopiaSeguridad.swift), para pasar datos en los dos sentidos.
import * as api from './api.js';
import { isoDia, deIsoDia } from './util.js';

const TIPOS_FICHAJE = ['Turno', 'Festivo', 'Complementarias'];
const TIPOS_LIBRE = ['vacaciones', 'finDeSemana', 'festivo', 'cierreEspecial'];

// Campos de la copia que la web todavía no usa: se guardan tal cual para
// devolverlos al exportar y no perder nada.
const EXTRAS = ['planificadorCalendarios'];

// La app guarda algunos datos como JSON dentro de la copia, en base64.
export function deBase64Json(texto) {
  if (!texto) return null;
  try {
    const binario = atob(texto);
    const bytes = Uint8Array.from(binario, (c) => c.charCodeAt(0));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export function aBase64Json(valor) {
  const bytes = new TextEncoder().encode(JSON.stringify(valor));
  let binario = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binario);
}

/** Fecha ISO de la app ("2026-03-04T23:00:00Z") → día local 'AAAA-MM-DD'. */
function diaDe(texto) {
  return isoDia(new Date(texto));
}

/** Día 'AAAA-MM-DD' → medianoche local en ISO sin milésimas, como la app. */
function isoApp(fecha) {
  if (!fecha) return undefined;
  const f = typeof fecha === 'string' && fecha.length === 10 ? deIsoDia(fecha) : new Date(fecha);
  return f.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** ¿Es una copia cifrada de la tarea semanal de GitHub? (formato de «openssl enc») */
export const estaCifrada = (bytes) => new TextDecoder().decode(bytes.subarray(0, 8)) === 'Salted__';

/** Abre una copia cifrada (.github/scripts/copia.py) y devuelve su texto. */
export async function descifrar(bytes, clave) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes.slice(8, 16), iterations: 600000 }, material, 384));
  const llave = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-CBC', false, ['decrypt']);
  try {
    const texto = new TextDecoder('utf-8', { fatal: true }).decode(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: bits.slice(32, 48) }, llave, bytes.slice(16)));
    JSON.parse(texto);
    return texto;
  } catch {
    throw new Error('La contraseña no es correcta.');
  }
}

/** Lee el archivo y comprueba que es una copia de TimiCal. */
export function leerCopia(texto) {
  let copia;
  try {
    copia = JSON.parse(texto);
  } catch {
    throw new Error('El archivo no es una copia de seguridad de TimiCal.');
  }
  if (!copia || !Array.isArray(copia.fichajes) || typeof copia.version !== 'number') {
    throw new Error('El archivo no es una copia de seguridad de TimiCal.');
  }
  if (copia.version > 1) {
    throw new Error('Esta copia es de una versión más nueva de la app.');
  }
  return copia;
}

export function resumenCopia(copia) {
  return {
    creada: copia.creada ? new Date(copia.creada) : null,
    fichajes: copia.fichajes.length,
    jornadas: copia.jornadasPrevistas?.length ?? 0,
    diasLibres: copia.diasLibres?.length ?? 0,
    festivos: copia.festivosPersonalizados?.length ?? 0,
    horas: copia.registrosUKG?.length ?? 0
  };
}

/** Convierte la copia en filas para la base de datos. */
export function filasDeCopia(copia) {
  const fichajes = copia.fichajes.map((f) => ({
    fecha: diaDe(f.fecha),
    tipo: TIPOS_FICHAJE.includes(f.tipo) ? f.tipo : 'Turno',
    hora_inicio: f.horaInicio ?? null,
    hora_fin: f.horaFin ?? null,
    horas_trabajadas: Number(f.horasTrabajadas) || 0,
    periodo: f.periodo ?? null,
    es_festivo: !!f.esFestivo,
    minutos_complementarios: Number(f.minutosComplementarios) || 0,
    notas: f.notas ?? null,
    importado_en: f.importadoEn ?? null
  }));

  const jornadasPorDia = new Map();
  for (const j of copia.jornadasPrevistas ?? []) {
    const fecha = diaDe(j.fecha);
    jornadasPorDia.set(fecha, {
      fecha,
      minutos_trabajo: j.minutosTrabajo,
      minutos_evento: j.minutosEvento ?? null,
      importado_en: j.importadoEn ?? null,
      inicio: j.inicio ?? null,
      fin: j.fin ?? null
    });
  }

  const libres = new Map();
  for (const d of copia.diasLibres ?? []) {
    if (!TIPOS_LIBRE.includes(d.tipo)) continue;
    const fecha = diaDe(d.fecha);
    libres.set(`${fecha}|${d.tipo}`, { fecha, tipo: d.tipo });
  }

  const objetivos = new Map();
  for (const o of copia.objetivos ?? []) {
    objetivos.set(o.anio, {
      anio: o.anio,
      horas_anuales: o.horasAnuales,
      objetivo_festivos: o.objetivoFestivos,
      objetivo_dias_vacaciones: o.objetivoDiasVacaciones,
      objetivo_fines_de_semana: o.objetivoFinesDeSemana ?? 10,
      objetivo_compensacion_festivos: o.objetivoCompensacionFestivos ?? 7,
      objetivo_cierre_especial: o.objetivoCierreEspecial ?? 3
    });
  }

  return {
    fichajes,
    jornadas_previstas: [...jornadasPorDia.values()],
    dias_libres: [...libres.values()],
    festivos_personalizados: (copia.festivosPersonalizados ?? []).map((f) => ({
      fecha: diaDe(f.fecha), titulo: f.titulo ?? '', eliminado: !!f.eliminado
    })),
    objetivos: [...objetivos.values()],
    registros_horas: (copia.registrosUKG ?? []).map((r) => ({
      anio: r.anio, mes: r.mes, codigo: r.codigo,
      horas_decimales: r.horasDecimales, importado_en: r.importadoEn ?? null
    })),
    revisiones_turnos: (deBase64Json(copia.revisionesTurnos) ?? [])
      .filter((r) => r && r.hecha)
      .map((r) => ({ hecha: r.hecha, clave: r.clave ?? null, datos: r }))
  };
}

/** Ajustes de la app que entiende la web. */
function ajustesDeCopia(copia) {
  const a = copia.ajustes ?? {};
  const cambios = { ajustesApp: a };
  if (a['trabajo.filtroTexto'] != null) cambios.filtroTexto = a['trabajo.filtroTexto'];
  if (a['trabajo.ignorarTodoElDia'] != null) cambios.ignorarTodoElDia = a['trabajo.ignorarTodoElDia'] !== 'false';
  const formato = a['formato.resumen'] || a['formato.listado'];
  if (formato) cambios.formato = formato;
  if (a['periodos.inicioAnioFiscal'] != null) cambios.mesInicioFiscal = Number(a['periodos.inicioAnioFiscal']) || 0;
  const tramos = deBase64Json(copia.jornadaTramos);
  if (Array.isArray(tramos)) cambios.jornadaTramos = tramos;
  if (copia.descansoMinimoHoras != null) cambios.descansoMinimoHoras = copia.descansoMinimoHoras;
  if (copia.turnoMinimoHoras != null) cambios.turnoMinimoHoras = copia.turnoMinimoHoras;
  if (copia.avisosRevisados != null) cambios.avisosRevisados = copia.avisosRevisados;
  const plan = deBase64Json(copia.planificador);
  if (plan && Array.isArray(plan.bolsas)) cambios.planificador = plan;
  if (Array.isArray(copia.motivosAusencia)) cambios.motivosAusencia = copia.motivosAusencia;
  if (typeof copia.cierresCuentan === 'boolean') cambios.cierresCuentan = copia.cierresCuentan;
  const cambiosHorario = deBase64Json(copia.cambiosHorario);
  if (Array.isArray(cambiosHorario)) cambios.cambiosHorario = cambiosHorario;
  const extras = {};
  for (const clave of EXTRAS) if (copia[clave] != null) extras[clave] = copia[clave];
  cambios.copiaExtra = extras;
  return cambios;
}

/** Sustituye TODOS los datos por los de la copia. */
export async function restaurar(copia, alAvanzar = () => {}) {
  const filas = filasDeCopia(copia);
  const nombre = (t) => t.replaceAll('_', ' ');
  for (const tabla of api.TABLAS) {
    alAvanzar(`Borrando ${nombre(tabla)}…`);
    try {
      await api.vaciarTabla(tabla);
    } catch (error) {
      if (tabla !== 'revisiones_turnos') throw error;
    }
  }
  for (const tabla of api.TABLAS) {
    if (!filas[tabla].length) continue;
    alAvanzar(`Guardando ${filas[tabla].length} ${nombre(tabla)}…`);
    try {
      await api.insertarFilas(tabla, filas[tabla]);
    } catch (error) {
      if (tabla !== 'revisiones_turnos') throw error;
    }
  }
  // Las copias de la app de iPhone no llevan permisos: entonces no se tocan.
  if (Array.isArray(copia.ausencias)) {
    alAvanzar('Guardando permisos y ausencias…');
    await api.vaciarTabla('ausencias');
    await api.insertarFilas('ausencias', copia.ausencias.map((a) => ({
      desde: diaDe(a.desde), hasta: diaDe(a.hasta), inicio: a.inicio ?? null, fin: a.fin ?? null,
      motivo: a.motivo, cuenta: a.cuenta !== false, nota: a.nota ?? null
    })));
  }
  await api.guardarAjustes(ajustesDeCopia(copia));
  return filas;
}

/** Crea una copia con el mismo formato que la app de iPhone. */
export async function crearCopia() {
  const [fichajes, jornadas, libres, festivos, objetivos, horas, ajustes, revisiones, ausencias] = await Promise.all([
    api.leerTabla('fichajes'), api.leerTabla('jornadas_previstas'), api.leerTabla('dias_libres'),
    api.leerTabla('festivos_personalizados'), api.leerTabla('objetivos'), api.leerTabla('registros_horas'),
    api.leerAjustes({ forzar: true }),
    api.leerTabla('revisiones_turnos').catch(() => []),
    api.ausenciasEntre('0001-01-01', '9999-12-31')
  ]);

  const ajustesApp = { ...(ajustes.ajustesApp ?? {}) };
  if (ajustes.filtroTexto != null) ajustesApp['trabajo.filtroTexto'] = ajustes.filtroTexto;
  if (ajustes.ignorarTodoElDia != null) ajustesApp['trabajo.ignorarTodoElDia'] = String(ajustes.ignorarTodoElDia);
  if (ajustes.mesInicioFiscal != null) ajustesApp['periodos.inicioAnioFiscal'] = String(ajustes.mesInicioFiscal);
  const listaRevisiones = revisiones.map((r) => r.datos).sort((a, b) => String(b.hecha).localeCompare(String(a.hecha)));

  const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null));

  return {
    version: 1,
    creada: isoApp(new Date()),
    fichajes: fichajes.map((f) => limpio({
      fecha: isoApp(f.fecha),
      tipo: f.tipo,
      horaInicio: f.hora_inicio ? isoApp(f.hora_inicio) : undefined,
      horaFin: f.hora_fin ? isoApp(f.hora_fin) : undefined,
      horasTrabajadas: f.horas_trabajadas,
      periodo: f.periodo,
      esFestivo: f.es_festivo,
      minutosComplementarios: f.minutos_complementarios || undefined,
      notas: f.notas,
      importadoEn: f.importado_en ? isoApp(f.importado_en) : undefined
    })),
    festivosPersonalizados: festivos.map((f) => ({ fecha: isoApp(f.fecha), titulo: f.titulo, eliminado: f.eliminado })),
    objetivos: objetivos.map((o) => ({
      anio: o.anio,
      horasAnuales: o.horas_anuales,
      objetivoFestivos: o.objetivo_festivos,
      objetivoDiasVacaciones: o.objetivo_dias_vacaciones,
      objetivoFinesDeSemana: o.objetivo_fines_de_semana,
      objetivoCompensacionFestivos: o.objetivo_compensacion_festivos,
      objetivoCierreEspecial: o.objetivo_cierre_especial
    })),
    registrosUKG: horas.map((r) => limpio({
      anio: r.anio, mes: r.mes, codigo: r.codigo, horasDecimales: r.horas_decimales,
      importadoEn: r.importado_en ? isoApp(r.importado_en) : undefined
    })),
    diasLibres: libres.map((d) => ({ fecha: isoApp(d.fecha), tipo: d.tipo })),
    jornadasPrevistas: jornadas.map((j) => limpio({
      fecha: isoApp(j.fecha),
      minutosTrabajo: j.minutos_trabajo,
      minutosEvento: j.minutos_evento,
      importadoEn: j.importado_en ? isoApp(j.importado_en) : undefined,
      inicio: j.inicio ? isoApp(j.inicio) : undefined,
      fin: j.fin ? isoApp(j.fin) : undefined
    })),
    ajustes: ajustesApp,
    ausencias: ausencias.map((a) => limpio({
      desde: isoApp(a.desde), hasta: isoApp(a.hasta),
      inicio: a.inicio ? isoApp(a.inicio) : undefined, fin: a.fin ? isoApp(a.fin) : undefined,
      motivo: a.motivo, cuenta: a.cuenta, nota: a.nota
    })),
    ...Object.fromEntries(Object.entries(ajustes.copiaExtra ?? {}).filter(([k]) => EXTRAS.includes(k))),
    ...limpio({
      motivosAusencia: ajustes.motivosAusencia?.length ? ajustes.motivosAusencia : undefined,
      cierresCuentan: ajustes.cierresCuentan,
      jornadaTramos: ajustes.jornadaTramos?.length ? aBase64Json(ajustes.jornadaTramos) : undefined,
      descansoMinimoHoras: ajustes.descansoMinimoHoras,
      turnoMinimoHoras: ajustes.turnoMinimoHoras,
      revisionesTurnos: listaRevisiones.length ? aBase64Json(listaRevisiones) : undefined,
      avisosRevisados: ajustes.avisosRevisados || undefined,
      planificador: ajustes.planificador ? aBase64Json(ajustes.planificador) : undefined,
      cambiosHorario: ajustes.cambiosHorario?.length ? aBase64Json(ajustes.cambiosHorario) : undefined
    })
  };
}

/** Descarga la copia y apunta la fecha, para el recordatorio de Fichar. */
export async function exportarCopia() {
  descargarJson(await crearCopia(), `Fichajes-copia-web-${isoDia(new Date())}.json`);
  await api.guardarAjustes({ ultimaCopia: new Date().toISOString(), copiaPospuesta: null });
}

export function descargarJson(objeto, nombre) {
  const blob = new Blob([JSON.stringify(objeto, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
