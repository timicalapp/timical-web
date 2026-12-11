// Resumen del mes o del año: horas, Overtime, días libres y objetivos.
import * as api from '../api.js';
import { icono } from '../iconos.js';
import { periodoQueContiene, desplazar, CALENDARIO_SEMANAS } from '../periodo.js';
import { deIsoDia, sumarDias } from '../util.js';
import { estadisticas, resumenAnual, rachaMasLarga, turnosPeriodo, previsionAnual, TIPOS_DIA_LIBRE } from '../calculos.js';
import { compartirArchivo } from '../exportar.js';
import { $, $$, esc, isoDia, textoHoras, textoReloj, diaCorto, NOMBRES_MES, abrirHoja, aviso, mensajeError } from '../util.js';
import { TARJETAS, CLAVE_ORDEN, CLAVE_OCULTAS, deAjustes } from '../tarjetasResumen.js';
import * as descanso from '../descanso.js';
import * as cambiosH from '../cambiosHorario.js';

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
  const [fichajes, jornadas, diasLibres, objetivos] = await Promise.all([
    api.fichajesEntre(cargaDesde, cargaHasta),
    api.jornadasEntre(cargaDesde, cargaHasta),
    api.diasLibresEntre(cargaDesde, cargaHasta),
    api.objetivosDe(anio)
  ]);

  const e = estadisticas({ desde, hasta, fichajes, jornadas, subdivisiones });
  const anual = esAnio ? resumenAnual({ anio, fichajes, jornadas, diasLibres, objetivos }) : null;
  const racha = rachaMasLarga(fichajes, desde, hasta);
  const turnos = turnosPeriodo({ desde, hasta, jornadas, fichajes });
  const limitesDescanso = descanso.limites(ajustes);
  const avisos = descanso.calcular(fichajes, limitesDescanso).filter((a) => a.fecha >= desde && a.fecha <= hasta);
  const cambios = cambiosH.lista(ajustes);
  const datos = { e, anual, racha, turnos, esAnio, prevision: anual ? previsionAnual(anual) : null, avisos, limitesDescanso, cambios };
  const { orden, ocultas } = deAjustes(ajustes);
  const tarjetas = orden.filter((t) => t.web !== false && !ocultas.has(t.id) && (!t.soloAnual || esAnio))
    .map((t) => TARJETA[t.id]?.(datos)).filter(Boolean).join('');
  const sinDatos = !e.diasTrabajados && !e.minutosComplementarias;

  contenedor.innerHTML = `
    <div class="pantalla">
      <header class="cabecera fila-cabecera"><h1>Resumen</h1>
        <span class="acciones">
          <button class="boton-redondo" id="informe" aria-label="Informe en PDF">${icono('compartir')}</button>
          <button class="boton-redondo" id="personalizar" aria-label="Personalizar">${icono('ajustes')}</button>
        </span></header>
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
      ${sinDatos ? '<p class="pie">No hay fichajes en este periodo.</p>' : ''}
      ${tarjetas || '<p class="pie">Todas las tarjetas están ocultas. Toca el botón de ajustes de arriba para elegirlas.</p>'}
    </div>`;

  $('#personalizar', contenedor).onclick = () => personalizar(contenedor, ajustes);
  $('[data-abrir=avisos]', contenedor)?.addEventListener('click', () => hojaAvisos(contenedor, ajustes, avisos, limitesDescanso, titulo));
  $('[data-abrir=cambios]', contenedor)?.addEventListener('click', () => hojaCambios(contenedor, ajustes, cambios));
  $('#informe', contenedor).onclick = async (ev) => {
    const boton = ev.currentTarget;
    boton.disabled = true;
    try {
      const { pdfResumen } = await import('../pdfResumen.js');
      const blob = await pdfResumen({ titulo, subtitulo, modo, desde, hasta, fichajes, jornadas, datos });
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

function tarjeta(id, contenido, pie = '') {
  const t = TARJETAS.find((x) => x.id === id);
  return `<section class="tarjeta-resumen">
    <h2 class="titulo-grupo">${icono(t.icono, { tam: 14, grosor: 2.4 })}${esc(t.titulo.split(' (')[0])}</h2>
    ${contenido}${pie ? `<p class="pie">${pie}</p>` : ''}</section>`;
}

const fila = (t, v) => `<div class="fila"><span>${t}</span><span class="valor">${v}</span></div>`;
const textoRacha = (r) => r.dias === 1 ? diaCorto(r.inicio) : `${diaCorto(r.inicio)} – ${diaCorto(r.fin)}`;

const TARJETA = {
  cambiosHorario: ({ cambios }) => {
    if (!cambios.length) return '';
    const sinVer = cambios.filter((c) => !c.visto);
    const muestra = (sinVer.length ? sinVer : cambios).slice(0, 4);
    return tarjeta('cambiosHorario', `
      <button class="grupo enlace-grupo boton-grupo" data-abrir="cambios">
        ${muestra.map((c) => `<div class="fila"><span>${esc(diaCorto(cambiosH.diaDe(c)))}<small class="secundario">${esc(cambiosH.texto(c))}</small></span>${c.visto ? '' : '<span class="punto-nuevo"></span>'}</div>`).join('')}
      </button>`, sinVer.length ? `${mas(sinVer.length, 'cambio sin ver', 'cambios sin ver')}. Toca para verlos todos.` : 'Sin cambios nuevos. Toca para ver el historial.');
  },

  avisosDescanso: ({ avisos, limitesDescanso }) => tarjeta('avisosDescanso', `
    <button class="grupo enlace-grupo boton-grupo" data-abrir="avisos">
      ${avisos.length ? descanso.LIMITES.map((l) => {
        const n = avisos.filter((a) => a.tipo === l.id).length;
        return n ? fila(l.aviso, `<strong class="negativo">${n}</strong>`) : '';
      }).join('') : `<div class="fila"><span class="positivo">${icono('correcto', { tam: 16 })} Ningún aviso en este periodo</span></div>`}
    </button>`, `${descanso.textoLimites(limitesDescanso)} Toca para ver el detalle o cambiar los límites.`),

  revisar: ({ e }) => (e.diasSinPrevista || e.fichajesAbiertos) ? tarjeta('revisar', `
    <a class="grupo enlace-grupo" href="#/listado">
      ${e.diasSinPrevista ? fila(`${mas(e.diasSinPrevista, 'día', 'días')} sin jornada prevista`, '<small class="secundario">no entran en la diferencia</small>') : ''}
      ${e.fichajesAbiertos ? fila(`${mas(e.fichajesAbiertos, 'fichaje', 'fichajes')} sin cerrar`, '') : ''}
    </a>`, 'Toca para revisarlo en el Listado.') : '',

  horas: ({ e }) => tarjeta('horas', `
    <div class="rejilla">
      <div class="tarjeta dato"><span class="etiqueta">Fichado</span><strong>${textoHoras(e.minutosFichados)}</strong>
        <small class="secundario">${mas(e.diasTrabajados, 'día', 'días')}</small></div>
      <div class="tarjeta dato"><span class="etiqueta">Overtime</span>
        <strong class="${claseSigno(e.minutosDiferencia)}">${textoHoras(e.minutosDiferencia, { conSigno: true })}</strong>
        <small class="secundario">${mas(e.diasComparados, 'día comparado', 'días comparados')}</small></div>
    </div>
    <div class="grupo">
      ${fila('Fichado en esos días', textoHoras(e.minutosFichadosComparados))}
      ${fila('Previsto', textoHoras(e.minutosPrevistos))}
    </div>`, 'Solo se comparan los días con jornada prevista y todos sus fichajes cerrados.'),

  comparativa: ({ e, esAnio }) => {
    const filas = e.comparativa.filter((c) => c.minutosFichados || c.minutosPrevistos);
    const max = Math.max(1, ...filas.map((c) => Math.max(c.minutosFichados, c.minutosPrevistos)));
    return tarjeta('comparativa', `
      <div class="grupo">
        ${filas.map((c) => `
          <div class="fila columna">
            <div class="fila-interior"><span>${esc(c.titulo)}</span>
              <span class="valor">${textoHoras(c.minutosFichados)}${c.minutosPrevistos ? ` <small class="${claseSigno(c.minutosDiferencia)}">${textoHoras(c.minutosDiferencia, { conSigno: true })}</small>` : ''}</span></div>
            <div class="barras-doble"><i style="width:${Math.round(c.minutosFichados / max * 100)}%"></i><i class="prevista" style="width:${Math.round(c.minutosPrevistos / max * 100)}%"></i></div>
          </div>`).join('') || '<div class="fila"><span class="secundario">Sin datos</span></div>'}
      </div>`, `Barras: lo fichado (azul) y lo previsto (gris). Al lado, la diferencia de cada ${esAnio ? 'mes' : 'semana'}.`);
  },

  dias: ({ e, racha }) => tarjeta('dias', `
    <div class="grupo">
      ${fila('Trabajados', e.diasTrabajados)}
      ${fila('Festivos trabajados', e.festivosTrabajados)}
      ${fila('Media por día', e.mediaPorDia != null ? textoHoras(e.mediaPorDia) : '–')}
      ${racha ? `<div class="fila"><span>Más días seguidos sin descanso<small class="secundario">${esc(textoRacha(racha))}</small></span><span class="valor"><strong>${mas(racha.dias, 'día', 'días')}</strong></span></div>` : ''}
    </div>`),

  horario: ({ e }) => tarjeta('horario', `
    <div class="grupo">
      ${fila('Entrada media', textoReloj(e.mediaEntrada))}
      ${fila('Salida media', textoReloj(e.mediaSalida))}
      ${e.diaMasLargo ? fila('Día más largo', `${esc(diaCorto(e.diaMasLargo.dia))} · ${textoHoras(e.diaMasLargo.minutos)}`) : ''}
    </div>`, 'Entrada media: la hora media de la primera entrada de cada día. Salida media: la de la última salida.'),

  turnos: ({ turnos: t }) => t.hayDatos ? tarjeta('turnos', `
    <div class="rejilla">
      <div class="tarjeta dato"><span class="etiqueta">Mañanas</span><strong>${t.diasManana}</strong><small class="secundario">días${t.previstosManana ? ` · ${t.previstosManana} previstos` : ''}</small></div>
      <div class="tarjeta dato"><span class="etiqueta">Tardes</span><strong>${t.diasTarde}</strong><small class="secundario">días${t.previstosTarde ? ` · ${t.previstosTarde} previstos` : ''}</small></div>
    </div>
    <div class="grupo">
      ${fila('Semanas de mañana', t.semanasManana)}
      ${fila('Semanas de tarde', t.semanasTarde)}
      ${t.semanasMixtas ? fila('Semanas mixtas', t.semanasMixtas) : ''}
    </div>`, `De tarde si el turno empieza a las 12:00 o después. Una semana cuenta en el periodo que tiene su jueves.${t.semanasPrevistas ? ` ${mas(t.semanasPrevistas, 'semana aún no ha llegado', 'semanas aún no han llegado')} (previstas en el calendario).` : ''}`) : '',

  diaSemana: ({ e }) => {
    const lista = e.porDiaSemana.map((d) => ({ ...d, media: d.dias ? Math.round(d.minutos / d.dias) : 0 }));
    if (!lista.some((d) => d.dias)) return '';
    const max = Math.max(...lista.map((d) => d.media));
    const largo = lista.reduce((m, d) => (d.media > (m?.media ?? -1) ? d : m), null);
    return tarjeta('diaSemana', `
      <div class="grupo">
        ${lista.map((d) => `
          <div class="fila columna">
            <div class="fila-interior"><span>${LETRAS_SEMANA[d.indice]}</span><span class="valor">${d.dias ? `${textoHoras(d.media)} <small class="secundario">· ${mas(d.dias, 'día', 'días')}</small>` : '<small class="secundario">–</small>'}</span></div>
            ${d.dias ? `<div class="barras-doble"><i style="width:${Math.round(d.media / max * 100)}%"></i></div>` : ''}
          </div>`).join('')}
      </div>`, `Los ${LETRAS_SEMANA[largo.indice].toLowerCase()}${largo.indice < 5 ? '' : 's'} son tu día más largo: ${textoHoras(largo.media)} de media.`.replace('ss son', 's son'));
  },

  complementarias: ({ e }) => e.minutosComplementarias ? tarjeta('complementarias', `
    <div class="grupo">${fila('Horas', `${textoHoras(e.minutosComplementarias)} · ${mas(e.diasComplementarias, 'día', 'días')}`)}</div>`,
    'Van aparte: no suman en las horas fichadas ni en la diferencia.') : '',

  objetivoAnual: ({ anual }) => anual ? tarjeta('objetivoAnual', `
    <div class="grupo">
      <div class="fila columna">
        <div class="fila-interior"><span>Horas</span><span class="valor">${textoHoras(anual.minutosReales)} de ${textoHoras(anual.minutosObjetivo)}</span></div>
        ${barra(anual.minutosReales, anual.minutosObjetivo)}
      </div>
      ${fila('Te faltan', textoHoras(anual.minutosRestantes))}
      ${fila('Ya previstas en el calendario', textoHoras(anual.minutosPlanificados))}
    </div>`, 'Horas fichadas en el año (sin complementarias) frente al objetivo de Ajustes.') : '',

  prevision: ({ anual, prevision: p }) => p && (p.porSemana != null || p.alRitmo != null || p.conPlanificado != null) ? tarjeta('prevision', `
    <div class="grupo">
      ${p.porSemana != null ? `<div class="fila"><span>Necesitas por semana<small class="secundario">Lo que te falta en las ${Math.floor(p.semanasRestantes)} semanas que quedan</small></span><span class="valor">${textoHoras(p.porSemana)}</span></div>` : ''}
      ${p.alRitmo != null ? `<div class="fila"><span>Si sigues a este ritmo<small class="secundario">${frenteObjetivo(p.alRitmo - anual.minutosObjetivo)}</small></span><span class="valor">${textoHoras(p.alRitmo)}</span></div>` : ''}
      ${p.conPlanificado != null ? `<div class="fila"><span>Con los turnos ya en el calendario<small class="secundario">${frenteObjetivo(p.conPlanificado - anual.minutosObjetivo)}</small></span><span class="valor">${textoHoras(p.conPlanificado)}</span></div>` : ''}
    </div>`, 'Son estimaciones: «a este ritmo» reparte lo que llevas entre los días que han pasado del año, vacaciones incluidas.') : '',

  festivosObjetivo: ({ anual }) => anual?.objetivoFestivos ? tarjeta('festivosObjetivo', `
    <div class="grupo"><div class="fila columna">
      <div class="fila-interior"><span>Festivos trabajados</span><span class="valor">${anual.festivosTrabajados} de ${anual.objetivoFestivos}</span></div>
      ${barra(anual.festivosTrabajados, anual.objetivoFestivos)}
    </div></div>`) : '',

  diasLibres: ({ anual }) => anual ? tarjeta('diasLibres', `
    <div class="grupo">
      ${[['vacaciones', anual.vacaciones, 'días'], ['finDeSemana', anual.finesDeSemana, 'fines de semana'],
         ['festivo', anual.compensacionFestivos, 'días'], ['cierreEspecial', anual.cierreEspecial, 'días']].filter(([, r]) => r.objetivo || r.disfrutados || r.planificados).map(([tipo, r, unidad]) => `
        <div class="fila columna">
          <div class="fila-interior"><span>${TIPOS_DIA_LIBRE[tipo]}</span>
            <span class="valor">${r.disfrutados} de ${r.objetivo}${r.planificados ? ` <small class="secundario">+${r.planificados} previstos</small>` : ''}</span></div>
          ${barra(r.disfrutados, r.objetivo)}
          <small class="secundario">Te quedan ${r.restantes} ${unidad}</small>
        </div>`).join('') || '<div class="fila"><span class="secundario">Sin objetivos ni días libres este año</span></div>'}
    </div>`) : ''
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
    const ajustesApp = { ...(ajustes.ajustesApp ?? {}), [CLAVE_ORDEN]: lista.join(','), [CLAVE_OCULTAS]: [...ocultasSet].join(',') };
    try {
      await api.guardarAjustes({ ajustesApp });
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
    const ajustesApp = { ...(ajustes.ajustesApp ?? {}) };
    for (const x of descanso.LIMITES) {
      const n = Number(String($(`[data-valor="${x.id}"]`, hoja).value).replace(',', '.'));
      if (!(n > 0)) { aviso(`Revisa el valor de «${x.titulo}».`, 'error'); return; }
      ajustesApp[x.activo] = $(`[data-activo="${x.id}"]`, hoja).checked;
      ajustesApp[x.valor] = x.enMinutos ? Math.round(n * 60) : Math.round(n);
    }
    try {
      await api.guardarAjustes({ ajustesApp });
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
      ${cambios.map((c) => `<div class="fila"><span>${esc(fechaLarga(cambiosH.diaDe(c)))} · ${titulos[cambiosH.tipo(c)]}<small class="secundario">${esc(cambiosH.texto(c))} · visto el ${esc(new Date(c.detectado).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }))}</small></span>${c.visto ? '' : '<span class="punto-nuevo"></span>'}</div>`).join('')}
    </div>
    ${cambios.some((c) => !c.visto) ? `<button class="boton principal ancho" id="marcar-vistos">${icono('check')}Marcar todos como vistos</button>` : ''}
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
  $('#marcar-vistos', hoja)?.addEventListener('click', () => guardar(cambios.map((c) => ({ ...c, visto: true }))));
  $('#borrar-cambios', hoja).onclick = () => { if (window.confirm('¿Borrar todo el historial de cambios de horario?')) guardar([]); };
}
