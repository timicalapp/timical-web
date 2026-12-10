// Resumen del mes o del año: horas, Overtime, días libres y objetivos.
import * as api from '../api.js';
import { icono } from '../iconos.js';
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

export async function mostrar(contenedor) {
  const anio = fechaVista.getFullYear();
  const mes = fechaVista.getMonth();
  const desdeAnio = `${anio}-01-01`;
  const hastaAnio = `${anio}-12-31`;

  const [fichajes, jornadas, diasLibres, objetivos] = await Promise.all([
    api.fichajesEntre(desdeAnio, hastaAnio),
    api.jornadasEntre(desdeAnio, hastaAnio),
    api.diasLibresEntre(desdeAnio, hastaAnio),
    api.objetivosDe(anio)
  ]);

  const esMes = modo === 'mes';
  const desde = esMes ? isoDia(new Date(anio, mes, 1)) : desdeAnio;
  const hasta = esMes ? isoDia(new Date(anio, mes + 1, 0)) : hastaAnio;
  const e = estadisticas({
    desde, hasta, fichajes, jornadas,
    subdivisiones: esMes ? semanasDelMes(anio, mes) : mesesDelAnio(anio)
  });
  const anual = esMes ? null : resumenAnual({ anio, fichajes, jornadas, diasLibres, objetivos });
  const titulo = esMes ? `${NOMBRES_MES[mes]} ${anio}` : String(anio);

  contenedor.innerHTML = `
    <div class="pantalla">
      <header class="cabecera"><h1>Resumen</h1></header>
      <div class="segmentos">
        <button data-modo="mes" class="${esMes ? 'activo' : ''}">Mes</button>
        <button data-modo="anio" class="${esMes ? '' : 'activo'}">Año</button>
      </div>
      <div class="selector-mes">
        <button class="boton-redondo" id="anterior" aria-label="Anterior">${icono('izquierda', { grosor: 2.4 })}</button>
        <strong>${titulo}</strong>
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

      <h2 class="titulo-grupo">${esMes ? 'Por semanas' : 'Por meses'}</h2>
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
    boton.onclick = () => { modo = boton.dataset.modo; mostrar(contenedor); };
  }
  $('#anterior', contenedor).onclick = () => {
    fechaVista = esMes ? new Date(anio, mes - 1, 1) : new Date(anio - 1, mes, 1);
    mostrar(contenedor);
  };
  $('#siguiente', contenedor).onclick = () => {
    fechaVista = esMes ? new Date(anio, mes + 1, 1) : new Date(anio + 1, mes, 1);
    mostrar(contenedor);
  };
}
