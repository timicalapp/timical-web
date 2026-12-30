// Resumen del mes o del año: horas, Overtime, días libres y objetivos.
import * as api from '../api.js';
import { icono } from '../iconos.js';
import { periodoQueContiene, desplazar, CALENDARIO_SEMANAS } from '../periodo.js';
import { deIsoDia, sumarDias } from '../util.js';
import { estadisticas, resumenAnual, rachaMasLarga, turnosPeriodo, previsionAnual, TIPOS_DIA_LIBRE } from '../calculos.js';
import { compartirArchivo } from '../exportar.js';
import { $, $$, esc, isoDia, textoHoras, textoReloj, diaCorto, NOMBRES_MES, abrirHoja, aviso, mensajeError } from '../util.js';
import { TARJETAS, CATEGORIAS, CLAVE_ORDEN, CLAVE_OCULTAS, deAjustes } from '../tarjetasResumen.js';
import * as descanso from '../descanso.js';
import * as cambiosH from '../cambiosHorario.js';
import { tramosDe } from '../revision.js';
import { anioDestacado, verRecap } from '../recapDatos.js';

let modo = 'mes';
let fechaVista = new Date();

function semanasDelMes(anio, mes) {
  const partes = [];
  const ultimo = new Date(anio, mes + 1, 0);
  let inicio = new Date(anio, mes, 1);
  let n = 1;
  while (inicio <= ultimo) {
    const domingo = new Date(inicio);
    domingo.setDate(inicio.getDate() + ((7 - inicio.getDay()) % 7));
    const fin = domingo > ultimo ? ultimo : domingo;
    partes.push({ titulo: `Semana ${n++} · ${inicio.getDate()}–${fin.getDate()}`, desde: isoDia(inicio), hasta: isoDia(fin) });
    inicio = new Date(fin);
    inicio.setDate(fin.getDate() + 1);
  }
  return partes;
}

function mesesDelAnio(anio) {
  return NOMBRES_MES.map((nombre, i) => ({
    titulo: nombre, desde: isoDia(new Date(anio, i, 1)), hasta: isoDia(new Date(anio, i + 1, 0))
  }));
}

function claseSigno(minutos) {
  return minutos > 0 ? 'positivo' : (minutos < 0 ? 'negativo' : '');
}

function barra(valor, total) {
  const pct = total > 0 ? Math.min(100, Math.round((valor / total) * 100)) : 0;
  return `<div class="barra"><div style="width:${pct}%"></div></div>`;
}

let trimestre = null; // periodo (periodo.js) del trimestre que se ve

/** Semanas (lunes a domingo) de un trimestre, sin salirse de él. */
function semanasDelPeriodo(desde, hastaIncluido) {
  const partes = [];
  let inicio = deIsoDia(desde);
  const ultimo = deIsoDia(hastaIncluido);
  while (inicio <= ultimo) {
    const domingo = sumarDias(inicio, (7 - inicio.getDay()) % 7);
    const fin = domingo > ultimo ? ultimo : domingo;
    const mesCorto = inicio.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');
    partes.push({ titulo: `Semana del ${inicio.getDate()} ${mesCorto}`, desde: isoDia(inicio), hasta: isoDia(fin) });
    inicio = sumarDias(fin, 1);
  }
  return partes;
}

export async function mostrar(contenedor) {
  const ajustes = await api.leerAjustes();
  const fiscal = ajustes.mesInicioFiscal ?? CALENDARIO_SEMANAS;
  if (modo === 'trimestre' && (!trimestre || trimestre.mesInicioFiscal !== fiscal)) {
    trimestre = periodoQueContiene(fechaVista, 'trimestre', fiscal);
  }
  const esMes = modo === 'mes', esTrim = modo === 'trimestre', esAnio = modo === 'anio';
  const anio = esTrim ? deIsoDia(trimestre.inicio).getFullYear() : fechaVista.getFullYear();
  const mes = fechaVista.getMonth();
  const desdeAnio = `${anio}-01-01`;
  const hastaAnio = `${anio}-12-31`;

  let desde, hasta, subdivisiones, titulo, subtitulo = '';
  if (esMes) {
    desde = isoDia(new Date(anio, mes, 1));
    hasta = isoDia(new Date(anio, mes + 1, 0));
    subdivisiones = semanasDelMes(anio, mes);
    titulo = `${NOMBRES_MES[mes]} ${anio}`;
  } else if (esTrim) {
    desde = trimestre.inicio;
    hasta = isoDia(sumarDias(deIsoDia(trimestre.fin), -1));
    subdivisiones = semanasDelPeriodo(desde, hasta);
    titulo = trimestre.titulo;
    subtitulo = trimestre.subtitulo || '';
  } else {
    desde = desdeAnio;
    hasta = hastaAnio;
    subdivisiones = mesesDelAnio(anio);
    titulo = String(anio);
  }

  // Un trimestre fiscal puede empezar en un año y acabar en otro.
  const cargaDesde = desde < desdeAnio ? desde : desdeAnio;
  const cargaHasta = hasta > hastaAnio ? hasta : hastaAnio;
  const [fichajes, jornadas, diasLibres, objetivos, ausencias] = await Promise.all([
    api.fichajesEntre(cargaDesde, cargaHasta),
    api.jornadasEntre(cargaDesde, cargaHasta),
    api.diasLibresEntre(cargaDesde, cargaHasta),
    api.objetivosDe(anio),
    api.ausenciasEntre(cargaDesde, cargaHasta)
  ]);

  const e = estadisticas({ desde, hasta, fichajes, jornadas, subdivisiones, ausencias });
  const anual = esAnio ? resumenAnual({ anio, fichajes, jornadas, diasLibres, objetivos, ausencias,
    tramosCierres: ajustes.cierresCuentan ? tramosDe(ajustes) : null }) : null;
  const racha = rachaMasLarga(fichajes, desde, hasta);
  const turnos = turnosPeriodo({ desde, hasta, jornadas, fichajes });
  const limitesDescanso = descanso.limites(ajustes);
  const avisos = descanso.calcular(fichajes, limitesDescanso).filter((a) => a.fecha >= desde && a.fecha <= hasta);
  const cambios = cambiosH.lista(ajustes);
  const datos = { e, anual, racha, turnos, esAnio, prevision: anual ? previsionAnual(anual) : null, avisos, limitesDescanso, cambios };
  const { orden: elegido, ocultas } = deAjustes(ajustes);
  // Con cambios de turnos sin ver, su tarjeta va la primera aunque esté oculta:
  // es lo que anuncia el globo de la barra.
  let orden = elegido;
  if (cambios.some((c) => !c.visto)) {
    orden = [...elegido.filter((t) => t.id === 'cambiosHorario'), ...elegido.filter((t) => t.id !== 'cambiosHorario')];
    ocultas.delete('cambiosHorario');
  }
  const tarjetas = orden.filter((t) => t.web !== false && !ocultas.has(t.id) && (!t.soloAnual || esAnio))
    .map((t) => TARJETA[t.id]?.(datos)).filter(Boolean).join('');
  const sinDatos = !e.diasTrabajados && !e.minutosComplementarias;

  const anioRecap = anioDestacado({ modo, anio, mes: mes + 1, hayDatos: e.diasTrabajados > 0 });

  contenedor.innerHTML = `
    <div class="pantalla ancha vista-resumen">
      <header class="cabecera fila-cabecera"><h1>Resumen</h1>
        <span class="acciones">
          <button class="boton-redondo" id="informe" aria-label="Informe en PDF">${icono('compartir')}</button>
          <button class="boton-redondo" id="personalizar" aria-label="Personalizar">${icono('ajustes')}</button>
        </span></header>
      <div class="controles">
      <div class="segmentos tres">
        <button data-modo="mes" class="${esMes ? 'activo' : ''}">Mes</button>
        <button data-modo="trimestre" class="${esTrim ? 'activo' : ''}">Trimestre</button>
        <button data-modo="anio" class="${esAnio ? 'activo' : ''}">Año</button>
      </div>
      <div class="selector-mes">
        <button class="boton-redondo" id="anterior" aria-label="Anterior">${icono('izquierda', { grosor: 2.4 })}</button>
        <div class="centrado"><strong>${esc(titulo)}</strong>${subtitulo ? `<br><small class="secundario">${esc(subtitulo)}</small>` : ''}</div>
        <button class="boton-redondo" id="siguiente" aria-label="Siguiente">${icono('derecha', { grosor: 2.4 })}</button>
      </div>
      </div>
      ${anioRecap ? `<button class="recap-entrada" type="button" id="ver-recap" data-anio="${anioRecap}"><span><strong>Tu ${anioRecap}</strong>El resumen del año, en pantallas</span>${icono('derecha', { grosor: 2.4 })}</button>` : ''}
      ${sinDatos ? '<p class="pie">No hay fichajes en este periodo.</p>' : ''}
      ${tarjetas ? `<div class="bento">${tarjetas}</div>` : '<p class="pie">Todas las tarjetas están ocultas. Toca el botón de ajustes de arriba para elegirlas.</p>'}
    </div>`;

  $('#ver-recap', contenedor)?.addEventListener('click', async (ev) => {
    const boton = ev.currentTarget;
    boton.disabled = true;
    try {
      await verRecap(Number(boton.dataset.anio));
    } catch (error) {
      aviso(mensajeError(error), 'error');
    } finally {
      boton.disabled = false;
    }
  });
  $('#personalizar', contenedor).onclick = () => personalizar(contenedor, ajustes);
  $('[data-abrir=avisos]', contenedor)?.addEventListener('click', () => hojaAvisos(contenedor, ajustes, avisos, limitesDescanso, titulo));
  $('[data-abrir=cambios]', contenedor)?.addEventListener('click', () => hojaCambios(contenedor, ajustes, cambios));
  $('#informe', contenedor).onclick = async (ev) => {
    const boton = ev.currentTarget;
    boton.disabled = true;
    try {
      const { pdfResumen } = await import('../pdfResumen.js');
      const blob = await pdfResumen({ titulo, subtitulo, modo, desde, hasta, fichajes, jornadas, datos, ausencias });
      const nombre = `Resumen ${titulo}${subtitulo ? ' ' + subtitulo : ''}`.replace(/[^\p{L}\p{N} ._-]/gu, '-');
      await compartirArchivo(blob, `${nombre}.pdf`, 'application/pdf');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    } finally {
      boton.disabled = false;
    }
  };

  for (const boton of contenedor.querySelectorAll('[data-modo]')) {
    boton.onclick = () => { modo = boton.dataset.modo; trimestre = null; mostrar(contenedor); };
  }
  const mover = (n) => {
    if (esTrim) {
      trimestre = desplazar(trimestre, n);
      fechaVista = deIsoDia(trimestre.inicio);
    } else if (esMes) {
      fechaVista = new Date(fechaVista.getFullYear(), mes + n, 1);
    } else {
      fechaVista = new Date(anio + n, mes, 1);
    }
    mostrar(contenedor);
  };
  $('#anterior', contenedor).onclick = () => mover(-1);
  $('#siguiente', contenedor).onclick = () => mover(1);
}

// ---------------------------------------------------------------------
// Tarjetas
// ---------------------------------------------------------------------

const LETRAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const mas = (n, s1, sN) => `${n} ${n === 1 ? s1 : sN}`;

/** Tarjeta: título, una línea que explica qué enseña, los datos y, si hace falta, un pie. */
function tarjeta(id, contenido, { pie = '', titulo, explica, clase = '' } = {}) {
  const t = TARJETAS.find((x) => x.id === id);
  return `<section class="tarjeta-resumen cat-${t.categoria} ${clase}" data-tarjeta="${id}">
    <header>
      <span class="ico-tarjeta">${icono(t.icono, { tam: 18, grosor: 2.2 })}</span>
      <h2>${esc(titulo ?? t.titulo.split(' (')[0])}</h2>
      <span class="etiqueta-cat">${CATEGORIAS[t.categoria]}</span>
      <p>${esc(explica ?? t.explica)}</p>
    </header>
    ${contenido}${pie ? `<p class="pie">${pie}</p>` : ''}</section>`;
}

const nota = (t) => (t ? `<small class="secundario">${t}</small>` : '');
const fila = (t, v, explica = '') => `<div class="fila"><span>${t}${nota(explica)}</span><span class="valor">${v}</span></div>`;
const cifra = (nombre, valor, explica = '', clase = '') => `
  <div class="cifra-clave"><span class="etiqueta">${nombre}</span><strong class="${clase}">${valor}</strong>${nota(explica)}</div>`;
const cifras = (...c) => `<div class="cifras">${c.join('')}</div>`;
const lista = (contenido) => `<div class="lista-datos">${contenido}</div>`;
const textoRacha = (r) => r.dias === 1 ? diaCorto(r.inicio) : `${diaCorto(r.inicio)} – ${diaCorto(r.fin)}`;
const porcentaje = (v, total) => (total > 0 ? `${Math.round(v / total * 100)} %` : '–');

const TARJETA = {
  cambiosHorario: ({ cambios }) => {
    if (!cambios.length) return '';
    const sinVer = cambios.filter((c) => !c.visto);
    const muestra = (sinVer.length ? sinVer : cambios).slice(0, 4);
    return tarjeta('cambiosHorario', `
      <button class="lista-datos boton-grupo" data-abrir="cambios">
        ${muestra.map((c) => `<div class="fila"><span>${esc(diaCorto(cambiosH.diaDe(c)))}<small class="secundario">${esc(cambiosH.texto(c))}</small></span>${c.visto ? '' : '<span class="punto-nuevo"></span>'}</div>`).join('')}
      </button>`, { pie: sinVer.length ? `${mas(sinVer.length, 'cambio sin ver', 'cambios sin ver')}. Toca para verlos todos.` : 'Sin cambios nuevos. Toca para ver el historial.' });
  },

  avisosDescanso: ({ avisos, limitesDescanso }) => tarjeta('avisosDescanso', `
    <button class="boton-grupo" data-abrir="avisos">
      ${cifras(cifra('Avisos', avisos.length, avisos.length ? 'en este periodo' : 'Todo en orden en este periodo', avisos.length ? 'negativo' : 'positivo'))}
      ${avisos.length ? lista(descanso.LIMITES.map((l) => {
        const n = avisos.filter((a) => a.tipo === l.id).length;
        return n ? fila(l.aviso, `<strong class="negativo">${n}</strong>`) : '';
      }).join('')) : ''}
    </button>`, { pie: `${descanso.textoLimites(limitesDescanso)} Toca para ver el detalle o cambiar los límites.` }),

  revisar: ({ e }) => (e.diasSinPrevista || e.fichajesAbiertos) ? tarjeta('revisar', `
    <a class="lista-datos enlace-grupo" href="#/listado">
      ${e.diasSinPrevista ? fila('Días sin jornada prevista', `<strong class="naranja">${e.diasSinPrevista}</strong>`, 'No entran en la diferencia') : ''}
      ${e.fichajesAbiertos ? fila('Fichajes sin cerrar', `<strong class="naranja">${e.fichajesAbiertos}</strong>`, 'Les falta la hora de salida') : ''}
    </a>`, { pie: 'Toca para revisarlo en el Listado.' }) : '',

  horas: ({ e }) => tarjeta('horas', `
    ${cifras(
      cifra('Fichado', textoHoras(e.minutosFichados), `Total trabajado en ${mas(e.diasTrabajados, 'día', 'días')}, sin complementarias`),
      cifra('Overtime', textoHoras(e.minutosDiferencia, { conSigno: true }), 'Fichado menos previsto: + de más, − de menos', claseSigno(e.minutosDiferencia)))}
    ${lista(
      fila('Fichado en esos días', textoHoras(e.minutosFichadosComparados), `Solo los ${mas(e.diasComparados, 'día', 'días')} que se pueden comparar`)
      + fila('Previsto', textoHoras(e.minutosPrevistos), 'Lo que marcaba tu calendario esos días')
      + (e.minutosPermisos ? fila('Permisos', textoHoras(e.minutosPermisos), 'Cuentan como trabajadas y van en el Overtime') : ''))}`,
    { pie: 'Solo se comparan los días con jornada prevista y todos sus fichajes cerrados.', clase: 'ancha-2' }),

  comparativa: ({ e, esAnio }) => {
    const filas = e.comparativa.filter((c) => c.minutosFichados || c.minutosPrevistos);
    const max = Math.max(1, ...filas.map((c) => Math.max(c.minutosFichados, c.minutosPrevistos)));
    return tarjeta('comparativa', lista(filas.map((c) => `
      <div class="fila columna">
        <div class="fila-interior"><span>${esc(c.titulo)}</span>
          <span class="valor">${textoHoras(c.minutosFichados)}${c.minutosPrevistos ? ` <small class="${claseSigno(c.minutosDiferencia)}">${textoHoras(c.minutosDiferencia, { conSigno: true })}</small>` : ''}</span></div>
        <div class="barras-doble"><i style="width:${Math.round(c.minutosFichados / max * 100)}%"></i><i class="prevista" style="width:${Math.round(c.minutosPrevistos / max * 100)}%"></i></div>
      </div>`).join('') || '<div class="fila"><span class="secundario">Sin datos</span></div>'), {
      titulo: esAnio ? 'Por meses' : 'Por semanas',
      explica: `Horas de cada ${esAnio ? 'mes' : 'semana'} y su diferencia con lo previsto.`,
      pie: 'Barra: lo fichado. Línea fina de debajo: lo previsto.', clase: filas.length > 4 ? 'alta' : ''
    });
  },

  dias: ({ e, racha }) => tarjeta('dias', `
    ${cifras(
      cifra('Trabajados', e.diasTrabajados, 'Días con fichajes'),
      racha ? cifra('Racha más larga', mas(racha.dias, 'día', 'días'), `Seguidos: ${esc(textoRacha(racha))}`) : '')}
    ${lista(
      fila('Festivos trabajados', e.festivosTrabajados, 'Días fichados en festivo o en domingo')
      + fila('Media por día', e.mediaPorDia != null ? textoHoras(e.mediaPorDia) : '–', 'Horas fichadas entre días trabajados'))}`),

  horario: ({ e }) => tarjeta('horario', `
    ${cifras(
      cifra('Entrada media', textoReloj(e.mediaEntrada), 'Primera entrada del día'),
      cifra('Salida media', textoReloj(e.mediaSalida), 'Última salida del día'))}
    ${e.diaMasLargo ? lista(fila('Día más largo', `${esc(diaCorto(e.diaMasLargo.dia))} · ${textoHoras(e.diaMasLargo.minutos)}`, 'El día con más horas fichadas')) : ''}`),

  turnos: ({ turnos: t }) => t.hayDatos ? tarjeta('turnos', `
    ${cifras(
      cifra('Mañanas', mas(t.diasManana, 'día', 'días'), t.previstosManana ? `${t.previstosManana} aún por llegar` : 'Empiezan antes de las 12:00'),
      cifra('Tardes', mas(t.diasTarde, 'día', 'días'), t.previstosTarde ? `${t.previstosTarde} aún por llegar` : 'Empiezan a las 12:00 o después'))}
    ${lista(
      fila('Semanas de mañana', t.semanasManana) + fila('Semanas de tarde', t.semanasTarde)
      + (t.semanasMixtas ? fila('Semanas mixtas', t.semanasMixtas, 'Tantos días de mañana como de tarde') : ''))}`,
    { pie: `Una semana cuenta en el periodo que tiene su jueves.${t.semanasPrevistas ? ` ${mas(t.semanasPrevistas, 'semana aún no ha llegado', 'semanas aún no han llegado')} (previstas en el calendario).` : ''}` }) : '',

  diaSemana: ({ e }) => {
    const dias = e.porDiaSemana.map((d) => ({ ...d, media: d.dias ? Math.round(d.minutos / d.dias) : 0 }));
    if (!dias.some((d) => d.dias)) return '';
    const max = Math.max(...dias.map((d) => d.media));
    const largo = dias.reduce((m, d) => (d.media > (m?.media ?? -1) ? d : m), null);
    return tarjeta('diaSemana', lista(dias.map((d) => `
      <div class="fila columna">
        <div class="fila-interior"><span>${LETRAS_SEMANA[d.indice]}</span><span class="valor">${d.dias ? `${textoHoras(d.media)} <small class="secundario">· ${mas(d.dias, 'día', 'días')}</small>` : '<small class="secundario">–</small>'}</span></div>
        ${d.dias ? `<div class="barras-doble"><i style="width:${Math.round(d.media / max * 100)}%"></i></div>` : ''}
      </div>`).join('')), {
      pie: `Tu día más largo es el ${LETRAS_SEMANA[largo.indice].toLowerCase()}: ${textoHoras(largo.media)} de media.`, clase: 'alta'
    });
  },

  complementarias: ({ e }) => e.minutosComplementarias ? tarjeta('complementarias',
    cifras(cifra('Horas', textoHoras(e.minutosComplementarias), `En ${mas(e.diasComplementarias, 'día', 'días')}`))) : '',

  objetivoAnual: ({ anual }) => anual ? tarjeta('objetivoAnual', `
    ${cifras(cifra('Llevas', porcentaje(anual.minutosReales, anual.minutosObjetivo), `${textoHoras(anual.minutosReales)} de ${textoHoras(anual.minutosObjetivo)}`))}
    ${barra(anual.minutosReales, anual.minutosObjetivo)}
    ${lista(
      (anual.minutosCierres ? fila('De cierres especiales', textoHoras(anual.minutosCierres), 'Ya sumadas en lo que llevas') : '')
      + (anual.minutosCierresPrevistos ? fila('Cierres por llegar', textoHoras(anual.minutosCierresPrevistos), 'Incluidas en las previstas') : '')
      + fila('Te faltan', textoHoras(anual.minutosRestantes), 'Horas para llegar al objetivo')
      + fila('Ya previstas en el calendario', textoHoras(anual.minutosPlanificados), 'Turnos pendientes, aún sin fichar'))}`,
    { pie: `No cuentan las complementarias.${anual.cierresSinJornada ? ' Hay cierres especiales sin sumar: falta la jornada para esas fechas (Ajustes → Jornada).' : ''}` }) : '',

  prevision: ({ anual, prevision: p }) => p && (p.porSemana != null || p.alRitmo != null || p.conPlanificado != null) ? tarjeta('prevision', `
    ${p.porSemana != null ? cifras(cifra('Necesitas por semana', textoHoras(p.porSemana), Math.floor(p.semanasRestantes) === 1 ? 'Lo que te falta en la semana que queda' : `Lo que te falta en las ${Math.floor(p.semanasRestantes)} semanas que quedan`)) : ''}
    ${lista(
      (p.alRitmo != null ? fila('Si sigues a este ritmo', textoHoras(p.alRitmo), frenteObjetivo(p.alRitmo - anual.minutosObjetivo)) : '')
      + (p.conPlanificado != null ? fila('Con los turnos ya en el calendario', textoHoras(p.conPlanificado), frenteObjetivo(p.conPlanificado - anual.minutosObjetivo)) : ''))}`,
    { pie: '«A este ritmo» reparte lo que llevas entre los días que han pasado del año, vacaciones incluidas.' }) : '',

  festivosObjetivo: ({ anual }) => anual?.objetivoFestivos ? tarjeta('festivosObjetivo', `
    ${cifras(cifra('Festivos trabajados', `${anual.festivosTrabajados} de ${anual.objetivoFestivos}`, anual.festivosTrabajados >= anual.objetivoFestivos ? 'Objetivo cumplido' : `Te quedan ${anual.objetivoFestivos - anual.festivosTrabajados}`))}
    ${barra(anual.festivosTrabajados, anual.objetivoFestivos)}`) : '',

  diasLibres: ({ anual }) => anual ? tarjeta('diasLibres', lista(
    [['vacaciones', anual.vacaciones, 'días'], ['finDeSemana', anual.finesDeSemana, 'fines de semana'],
      ['festivo', anual.compensacionFestivos, 'días'], ['cierreEspecial', anual.cierreEspecial, 'días']].filter(([, r]) => r.objetivo || r.disfrutados || r.planificados).map(([tipo, r, unidad]) => `
      <div class="fila columna">
        <div class="fila-interior"><span>${TIPOS_DIA_LIBRE[tipo]}</span>
          <span class="valor"><strong>${r.disfrutados} de ${r.objetivo}</strong></span></div>
        ${barra(r.disfrutados, r.objetivo)}
        <small class="secundario">Te quedan ${r.restantes} ${unidad}${r.planificados ? ` · ${r.planificados} ya previstos` : ''}</small>
      </div>`).join('') || '<div class="fila"><span class="secundario">Sin objetivos ni días libres este año</span></div>')) : ''
};

function frenteObjetivo(dif) {
  return dif >= 0 ? `Acabarías ${textoHoras(dif)} por encima del objetivo.` : `Te quedarías ${textoHoras(-dif)} por debajo del objetivo.`;
}

// ---------------------------------------------------------------------
// Personalizar (Views/Resumen/PersonalizarResumenView.swift)
// ---------------------------------------------------------------------

function personalizar(contenedor, ajustes) {
  const { orden, ocultas } = deAjustes(ajustes);
  let lista = orden.map((t) => t.id);
  const ocultasSet = new Set(ocultas);
  const { hoja, cerrar } = abrirHoja('Personalizar el Resumen', `
    <p class="pie">Elige qué tarjetas se ven y en qué orden. Las marcadas con «Año» solo salen en la vista de año.</p>
    <div class="grupo" id="lista-tarjetas"></div>
    <button class="boton principal ancho" id="guardar-tarjetas">${icono('check')}Guardar</button>
    <button class="boton ancho" id="restablecer">${icono('deshacer')}Volver al orden inicial</button>`);
  const pintar = () => {
    const visibles = lista.filter((id) => TARJETAS.find((t) => t.id === id).web !== false);
    $('#lista-tarjetas', hoja).innerHTML = visibles.map((id, i) => {
      const t = TARJETAS.find((x) => x.id === id);
      return `<div class="fila fila-orden">
        <label class="orden-nombre"><input type="checkbox" class="interruptor" data-ver="${id}" ${ocultasSet.has(id) ? '' : 'checked'}>
          <span>${esc(t.titulo)}${t.soloAnual ? ' <small class="secundario">Año</small>' : ''}</span></label>
        <span class="orden-botones">
          <button class="boton-redondo mini" data-subir="${id}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">${icono('izquierda', { tam: 16, grosor: 2.6, clase: 'girar-arriba' })}</button>
          <button class="boton-redondo mini" data-bajar="${id}" ${i === visibles.length - 1 ? 'disabled' : ''} aria-label="Bajar">${icono('izquierda', { tam: 16, grosor: 2.6, clase: 'girar-abajo' })}</button>
        </span></div>`;
    }).join('');
    for (const c of $$('[data-ver]', hoja)) c.onchange = () => { if (c.checked) ocultasSet.delete(c.dataset.ver); else ocultasSet.add(c.dataset.ver); };
    const mover = (id, paso) => {
      const visibles2 = lista.filter((x) => TARJETAS.find((t) => t.id === x).web !== false);
      const destino = visibles2[visibles2.indexOf(id) + paso];
      if (!destino) return;
      const a = lista.indexOf(id), b = lista.indexOf(destino);
      [lista[a], lista[b]] = [lista[b], lista[a]];
      pintar();
    };
    for (const b of $$('[data-subir]', hoja)) b.onclick = () => mover(b.dataset.subir, -1);
    for (const b of $$('[data-bajar]', hoja)) b.onclick = () => mover(b.dataset.bajar, 1);
  };
  pintar();
  $('#restablecer', hoja).onclick = () => { lista = TARJETAS.map((t) => t.id); ocultasSet.clear(); pintar(); };
  $('#guardar-tarjetas', hoja).onclick = async () => {
    try {
      await api.guardarAjustesApp({ [CLAVE_ORDEN]: lista.join(','), [CLAVE_OCULTAS]: [...ocultasSet].join(',') });
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

// ---------------------------------------------------------------------
// Avisos de descanso y cambios de horario (detalle)
// ---------------------------------------------------------------------

const fechaLarga = (d) => deIsoDia(d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');

function hojaAvisos(contenedor, ajustes, avisos, l, titulo) {
  const valorHoras = (m) => (m / 60).toLocaleString('es-ES', { maximumFractionDigits: 2 });
  const { hoja, cerrar } = abrirHoja('Avisos de descanso', `
    <h2 class="titulo-grupo">${esc(titulo)}</h2>
    <div class="grupo">
      ${avisos.map((a) => {
        const def = descanso.LIMITES.find((x) => x.id === a.tipo);
        return `<div class="fila"><span>${esc(def.aviso)} · ${esc(fechaLarga(a.fecha))}<small class="secundario">${esc(a.detalle)}</small></span></div>`;
      }).join('') || '<div class="fila"><span class="secundario">Ningún aviso en este periodo.</span></div>'}
    </div>
    <h2 class="titulo-grupo">Límites</h2>
    <div class="grupo formulario">
      ${descanso.LIMITES.map((x) => `
        <label class="fila"><span>${esc(x.titulo)}</span><input type="checkbox" class="interruptor" data-activo="${x.id}" ${l[x.id] != null ? 'checked' : ''}></label>
        <label class="fila" data-fila-valor="${x.id}"><span>${x.enMinutos ? 'Horas' : 'Días'}</span>
          <input type="text" inputmode="decimal" class="numero" data-valor="${x.id}" value="${x.enMinutos ? valorHoras(l[x.id] ?? x.defecto) : (l[x.id] ?? x.defecto)}"></label>`).join('')}
    </div>
    <p class="pie">Son solo avisos para que lo revises: entre jornadas cuenta desde la última salida de un día hasta la primera entrada del siguiente día trabajado. Cuentan todas las horas, complementarias incluidas.</p>
    <button class="boton principal ancho" id="guardar-limites">${icono('check')}Guardar límites</button>`);
  const poner = () => { for (const c of $$('[data-activo]', hoja)) $(`[data-fila-valor="${c.dataset.activo}"]`, hoja).classList.toggle('apagada', !c.checked); };
  for (const c of $$('[data-activo]', hoja)) c.onchange = poner;
  poner();
  $('#guardar-limites', hoja).onclick = async () => {
    const cambios = {};
    for (const x of descanso.LIMITES) {
      const n = Number(String($(`[data-valor="${x.id}"]`, hoja).value).replace(',', '.'));
      if (!(n > 0)) { aviso(`Revisa el valor de «${x.titulo}».`, 'error'); return; }
      cambios[x.activo] = $(`[data-activo="${x.id}"]`, hoja).checked;
      cambios[x.valor] = x.enMinutos ? Math.round(n * 60) : Math.round(n);
    }
    try {
      await api.guardarAjustesApp(cambios);
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

function hojaCambios(contenedor, ajustes, cambios) {
  const titulos = { cambiado: 'Hora cambiada', nuevo: 'Turno nuevo', quitado: 'Turno quitado' };
  const { hoja, cerrar } = abrirHoja('Cambios de horario', `
    <p class="pie">Al actualizar el calendario del trabajo se comparan los turnos de hoy en adelante con los que ya tenías. Un turno nuevo solo cuenta si cae antes del último turno que ya se conocía (los recién publicados no son cambios).</p>
    <div class="grupo">
      ${cambios.map((c) => `<div class="fila"><span>${esc(fechaLarga(cambiosH.diaDe(c)))} · ${titulos[cambiosH.tipo(c)]}<small class="secundario">${esc(cambiosH.texto(c))} · detectado el ${esc(new Date(c.detectado).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }))}</small></span>${c.visto ? '' : '<span class="punto-nuevo"></span>'}</div>`).join('')}
    </div>
    <button class="boton peligro ancho" id="borrar-cambios">${icono('papelera')}Borrar el historial</button>`);
  const guardar = async (lista) => {
    try {
      await api.guardarAjustes({ cambiosHorario: lista });
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#borrar-cambios', hoja).onclick = () => { if (window.confirm('¿Borrar todo el historial de cambios de horario?')) guardar([]); };

  // Al abrir la lista quedan vistos y se quita el globo. Se parte de lo último
  // guardado, por si mientras tanto ha llegado otro cambio (ese sigue sin ver).
  const abiertos = new Set(cambios.filter((c) => !c.visto).map((c) => `${c.id}|${c.detectado}`));
  if (abiertos.size) {
    api.leerAjustes({ forzar: true })
      .then((a) => api.guardarAjustes({ cambiosHorario: cambiosH.lista(a).map((c) => (abiertos.has(`${c.id}|${c.detectado}`) ? { ...c, visto: true } : c)) }))
      .then(() => { if (contenedor.isConnected) return mostrar(contenedor); })
      .catch((error) => aviso(mensajeError(error), 'error'));
  }
}
