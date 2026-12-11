// Resumen del mes o del año: horas, Overtime, días libres y objetivos.
import * as api from '../api.js';
import { icono } from '../iconos.js';
import { periodoQueContiene, desplazar, CALENDARIO_SEMANAS } from '../periodo.js';
import { deIsoDia, sumarDias } from '../util.js';
import { estadisticas, resumenAnual, TIPOS_DIA_LIBRE } from '../calculos.js';
import { $, esc, isoDia, textoHoras, textoReloj, diaCorto, NOMBRES_MES } from '../util.js';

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

  contenedor.innerHTML = `
    <div class="pantalla">
      <header class="cabecera"><h1>Resumen</h1></header>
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

      <div class="rejilla">
        <div class="tarjeta dato"><span class="etiqueta">Fichado</span><strong>${textoHoras(e.minutosFichados)}</strong>
          <small class="secundario">${e.diasTrabajados} días</small></div>
        <div class="tarjeta dato"><span class="etiqueta">Overtime</span>
          <strong class="${claseSigno(e.minutosDiferencia)}">${textoHoras(e.minutosDiferencia, { conSigno: true })}</strong>
          <small class="secundario">${e.diasComparados} días comparados</small></div>
        <div class="tarjeta dato"><span class="etiqueta">Previsto</span><strong>${textoHoras(e.minutosPrevistos)}</strong>
          <small class="secundario">en los días comparados</small></div>
        <div class="tarjeta dato"><span class="etiqueta">Media por día</span><strong>${e.mediaPorDia != null ? textoHoras(e.mediaPorDia) : '–'}</strong>
          <small class="secundario">${textoReloj(e.mediaEntrada)} – ${textoReloj(e.mediaSalida)}</small></div>
      </div>

      ${anual ? `
        <h2 class="titulo-grupo">Objetivo anual</h2>
        <div class="grupo">
          <div class="fila columna">
            <div class="fila-interior"><span>Horas</span><span class="valor">${textoHoras(anual.minutosReales)} de ${textoHoras(anual.minutosObjetivo)}</span></div>
            ${barra(anual.minutosReales, anual.minutosObjetivo)}
          </div>
          <div class="fila"><span>Te faltan</span><span class="valor">${textoHoras(anual.minutosRestantes)}</span></div>
          <div class="fila"><span>Ya previstas en el calendario</span><span class="valor">${textoHoras(anual.minutosPlanificados)}</span></div>
          <div class="fila"><span>Festivos trabajados</span><span class="valor">${anual.festivosTrabajados} de ${anual.objetivoFestivos}</span></div>
        </div>

        <h2 class="titulo-grupo">Días libres</h2>
        <div class="grupo">
          ${[['vacaciones', anual.vacaciones], ['finDeSemana', anual.finesDeSemana],
             ['festivo', anual.compensacionFestivos], ['cierreEspecial', anual.cierreEspecial]].map(([tipo, r]) => `
            <div class="fila columna">
              <div class="fila-interior"><span>${TIPOS_DIA_LIBRE[tipo]}</span>
                <span class="valor">${r.disfrutados} de ${r.objetivo}${r.planificados ? ` <small class="secundario">+${r.planificados} previstos</small>` : ''}</span></div>
              ${barra(r.disfrutados, r.objetivo)}
            </div>`).join('')}
        </div>` : `
        <h2 class="titulo-grupo">Detalles</h2>
        <div class="grupo">
          <div class="fila"><span>Festivos trabajados</span><span class="valor">${e.festivosTrabajados}</span></div>
          ${e.diaMasLargo ? `<div class="fila"><span>Día más largo</span><span class="valor">${esc(diaCorto(e.diaMasLargo.dia))} · ${textoHoras(e.diaMasLargo.minutos)}</span></div>` : ''}
        </div>`}

      ${e.minutosComplementarias ? `
        <div class="grupo">
          <div class="fila"><span>Complementarias</span><span class="valor">${textoHoras(e.minutosComplementarias)} · ${e.diasComplementarias} días</span></div>
        </div>` : ''}

      <h2 class="titulo-grupo">${esAnio ? 'Por meses' : 'Por semanas'}</h2>
      <div class="grupo">
        ${e.comparativa.filter((c) => c.minutosFichados || c.minutosPrevistos).map((c) => `
          <div class="fila"><span>${esc(c.titulo)}</span>
            <span class="valor">${textoHoras(c.minutosFichados)}
              ${c.minutosPrevistos ? `<small class="${claseSigno(c.minutosDiferencia)}">${textoHoras(c.minutosDiferencia, { conSigno: true })}</small>` : ''}</span></div>`).join('')
          || '<div class="fila"><span class="secundario">Sin datos</span></div>'}
      </div>

      ${e.diasSinPrevista || e.fichajesAbiertos ? `
        <p class="pie">${e.diasSinPrevista ? `${e.diasSinPrevista} días con fichajes no tienen turno previsto y no cuentan en el Overtime. ` : ''}
        ${e.fichajesAbiertos ? `${e.fichajesAbiertos} fichajes siguen abiertos.` : ''}</p>` : ''}
    </div>`;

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
