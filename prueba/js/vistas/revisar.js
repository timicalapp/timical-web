// Revisar turnos: elegir periodo, revisar, historial y detalle de cada revisión.
import * as api from '../api.js';
import { sincronizar, mapaFestivos } from '../calendario.js';
import { icono, iconoCirculo } from '../iconos.js';
import { pdfRevision } from '../pdf.js';
import { reglas as reglasDescanso } from '../descansos.js';
import { compartirArchivo } from '../exportar.js';
import { periodoQueContiene, desplazar, periodoPersonalizado, CALENDARIO_SEMANAS } from '../periodo.js';
import {
  revisar, CATEGORIAS, esDeSemana, idAviso, claveFechas, tramosDe, diaDe, textoDia, textoTramo,
  textoMomento, textoHorasAviso, rachaMaxima
} from '../revision.js';
import {
  $, $$, esc, aviso as avisar, abrirHoja, confirmar, isoDia, deIsoDia, sumarDias, hoyIso,
  textoHoras, mensajeError
} from '../util.js';

const ICONO_CAT = ['cama', 'cubiertos', 'chincheta', 'sol', 'calendarioX', 'reloj'];
const flecha = () => icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' });

const MODOS = [
  ['desdeHoy', 'Desde hoy'], ['mes', 'Mes'], ['trimestre', 'Trim.'], ['anio', 'Año'], ['fechas', 'Fechas']
];

let modo = 'desdeHoy';
let periodoFijo = null;
let fechaDesde = hoyIso();
let fechaHasta = isoDia(sumarDias(new Date(), 90));

function parametro(nombre) {
  const q = location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get(nombre) : null;
}

function revisadosDe(ajustes) {
  return new Set(String(ajustes.avisosRevisados || '').split('\n').filter(Boolean));
}

export async function mostrar(contenedor) {
  const id = parametro('id');
  if (id) return mostrarDetalle(contenedor, id);
  return mostrarInicio(contenedor);
}

// ---------------------------------------------------------------------
// Inicio: periodo, botón e historial
// ---------------------------------------------------------------------

async function mostrarInicio(contenedor) {
  const ajustes = await api.leerAjustes();
  const fiscal = ajustes.mesInicioFiscal ?? CALENDARIO_SEMANAS;
  if (['mes', 'trimestre', 'anio'].includes(modo) && (!periodoFijo || periodoFijo.tipo !== modo)) {
    periodoFijo = periodoQueContiene(new Date(), modo, fiscal);
  }

  let historial = [];
  let errorHistorial = '';
  try {
    historial = await api.revisiones();
  } catch (error) {
    errorHistorial = mensajeError(error);
  }
  const revisados = revisadosDe(ajustes);

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav">
        <a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a>
        <a class="boton-redondo" href="#/jornada" aria-label="Jornada, descansos y normas">${icono('ajustes')}</a>
      </div>
      <h1>Revisar turnos</h1>

      <div class="segmentos cinco">
        ${MODOS.map(([k, t]) => `<button data-modo="${k}" class="${modo === k ? 'activo' : ''}">${t}</button>`).join('')}
      </div>

      ${modo === 'desdeHoy' ? '<p class="pie">Desde hoy hasta el último turno publicado en tu calendario.</p>' : ''}
      ${modo === 'fechas' ? `
        <div class="grupo formulario">
          <label class="fila"><span>Desde</span><input type="date" id="desde" value="${fechaDesde}"></label>
          <label class="fila"><span>Hasta</span><input type="date" id="hasta" value="${fechaHasta}"></label>
        </div>` : ''}
      ${periodoFijo && ['mes', 'trimestre', 'anio'].includes(modo) ? `
        <div class="selector-mes">
          <button class="boton-redondo" id="anterior" aria-label="Anterior">${icono('izquierda', { grosor: 2.4 })}</button>
          <div class="centrado"><strong>${esc(periodoFijo.titulo)}</strong>
            ${periodoFijo.subtitulo ? `<br><small class="secundario">${esc(periodoFijo.subtitulo)}</small>` : ''}</div>
          <button class="boton-redondo" id="siguiente" aria-label="Siguiente">${icono('derecha', { grosor: 2.4 })}</button>
        </div>` : ''}

      <button class="boton principal ancho" id="revisar">${icono('revisar')}Revisar turnos</button>
      <p class="pie">Se lee tu calendario del trabajo en este momento. Si los turnos cambian, vuelve a revisar el mismo periodo y verás qué ha cambiado desde la revisión anterior.</p>

      ${errorHistorial ? `<div class="tarjeta aviso-tarjeta">${esc(errorHistorial)}</div>` : ''}
      ${historial.length ? `
        <h2 class="titulo-grupo">Revisiones guardadas</h2>
        <div class="grupo">
          ${historial.map((r) => {
            const pendientes = r.detalle ? r.detalle.avisos.filter((a) => !revisados.has(idAviso(a))).length : r.avisos;
            return `
              <a class="fila enlace-fila" href="#/revisar?id=${r._fila}">
                <span>${esc(r.titulo)}<small class="secundario">${esc(textoMomento(r.hecha))}</small></span>
                <span class="valor"><strong class="${pendientes ? 'naranja' : 'positivo'}">${pendientes ? `${pendientes} aviso${pendientes === 1 ? '' : 's'}` : 'Todo correcto'}</strong>${flecha()}</span>
              </a>`;
          }).join('')}
        </div>
        <p class="pie">Toca una para volver a verla tal como salió.</p>` : ''}
    </div>`;

  for (const b of $$('[data-modo]', contenedor)) {
    b.onclick = () => { modo = b.dataset.modo; periodoFijo = null; mostrarInicio(contenedor); };
  }
  $('#anterior', contenedor)?.addEventListener('click', () => { periodoFijo = desplazar(periodoFijo, -1); mostrarInicio(contenedor); });
  $('#siguiente', contenedor)?.addEventListener('click', () => { periodoFijo = desplazar(periodoFijo, 1); mostrarInicio(contenedor); });
  $('#desde', contenedor)?.addEventListener('change', (e) => { fechaDesde = e.target.value; });
  $('#hasta', contenedor)?.addEventListener('change', (e) => { fechaHasta = e.target.value; });

  $('#revisar', contenedor).onclick = async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    boton.textContent = 'Revisando…';
    try {
      const idFila = await hacerRevision(ajustes);
      location.hash = `#/revisar?id=${idFila}`;
    } catch (error) {
      avisar(mensajeError(error), 'error');
      boton.disabled = false;
      boton.innerHTML = `${icono('revisar')}Revisar turnos`;
    }
  };
}

async function hacerRevision(ajustesPrevios) {
  // Primero se lee el calendario tal como está ahora.
  if (ajustesPrevios.icsUrl || ajustesPrevios.icsUrlVacaciones) {
    const { errores } = await sincronizar();
    if (errores.trabajo) throw new Error(`No se pudo leer el calendario del trabajo: ${errores.trabajo}`);
  }
  const ajustes = await api.leerAjustes({ forzar: true });
  const hoy = hoyIso();

  let periodo;
  let clave;
  if (modo === 'desdeHoy') {
    const futuras = await api.jornadasEntre(hoy, isoDia(sumarDias(new Date(), 400)));
    const publicadas = futuras.filter((j) => j.inicio && !j.importado_en).map((j) => j.fecha).sort();
    if (!publicadas.length) throw new Error('No hay turnos publicados a partir de hoy en tu calendario del trabajo.');
    periodo = periodoPersonalizado(hoy, publicadas[publicadas.length - 1], 'Desde hoy');
    clave = 'desdeHoy';
  } else if (modo === 'fechas') {
    if (!fechaDesde || !fechaHasta || fechaHasta < fechaDesde) throw new Error('Revisa las fechas: «Hasta» no puede ser anterior a «Desde».');
    periodo = periodoPersonalizado(fechaDesde, fechaHasta);
    clave = claveFechas(periodo.inicio, periodo.fin);
  } else {
    periodo = periodoFijo;
    clave = claveFechas(periodo.inicio, periodo.fin);
  }

  const desde = isoDia(sumarDias(deIsoDia(periodo.inicio), -10));
  const hasta = isoDia(sumarDias(deIsoDia(periodo.fin), 10));
  const [jornadas, fichajes, libres, personalizados, historial] = await Promise.all([
    api.jornadasEntre(desde, hasta),
    api.fichajesEntre(desde, hasta),
    api.diasLibresEntre(desde, hasta),
    api.festivosEntre(desde, hasta),
    api.revisiones()
  ]);

  // Festivos: los de tu localidad y tu calendario de festivos, más los
  // tuyos puestos a mano, menos los quitados.
  const festivos = new Map([...mapaFestivos(ajustes, personalizados)].filter(([dia]) => dia >= desde && dia < hasta));
  const diasLibres = new Map(libres.map((d) => [d.fecha, d.tipo]));

  const nueva = revisar({
    periodo, clave, jornadas, fichajes, festivos, diasLibres,
    tramos: tramosDe(ajustes),
    descansos: reglasDescanso(ajustes),
    descansoMinimoHoras: ajustes.descansoMinimoHoras ?? 12,
    turnoMinimoHoras: ajustes.turnoMinimoHoras ?? 5,
    anterior: historial.find((r) => (r.clave ?? claveFechas(diaDe(r.inicio), diaDe(r.fin))) === clave) ?? null,
    revisados: revisadosDe(ajustes)
  });
  return api.guardarRevision(nueva);
}

// ---------------------------------------------------------------------
// Una revisión
// ---------------------------------------------------------------------

async function mostrarDetalle(contenedor, idFila) {
  const [r, ajustes] = await Promise.all([api.revision(idFila), api.leerAjustes()]);
  if (!r) {
    contenedor.innerHTML = `<div class="pantalla"><div class="barra-nav"><a class="volver" href="#/revisar">${icono('izquierda', { tam: 22, grosor: 2.4 })}Revisar turnos</a></div>
      <p class="vacio">Esta revisión se ha borrado.</p></div>`;
    return;
  }
  const d = r.detalle;
  const revisados = revisadosDe(ajustes);
  if (!d) {
    contenedor.innerHTML = `<div class="pantalla"><div class="barra-nav"><a class="volver" href="#/revisar">${icono('izquierda', { tam: 22, grosor: 2.4 })}Revisar turnos</a></div>
      <h1>${esc(r.titulo)}</h1>
      <div class="tarjeta">Esta revisión es de antes de la 1.7.2 y solo guardó los turnos. Revisa otra vez el periodo para ver los avisos y los datos.</div>
      <div class="grupo">${(r.turnos ?? []).map((t) => `<div class="fila"><span>${esc(textoDia(t.dia))}</span><span class="valor">${esc(textoTramo(t.inicio, t.fin))}</span></div>`).join('')}</div></div>`;
    return;
  }

  const pendientes = d.avisos.filter((a) => !revisados.has(idAviso(a)));
  const yaRevisados = d.avisos.filter((a) => revisados.has(idAviso(a)));
  const porDia = (a, b) => a.dia.localeCompare(b.dia);
  const fila = (t, v) => `<div class="fila"><span>${t}</span><span class="valor"><strong>${v}</strong></span></div>`;
  const listaAvisos = (lista, revisado) => lista.sort(porDia).map((a) => `
    <button class="fila enlace-fila aviso-fila ${revisado ? 'revisado' : ''}" data-aviso="${esc(idAviso(a))}">
      <span>${esc(a.texto)}</span><span class="valor">${flecha()}</span></button>`).join('');

  contenedor.innerHTML = `
    <div class="pantalla revision">
      <div class="barra-nav">
        <a class="volver" href="#/revisar">${icono('izquierda', { tam: 22, grosor: 2.4 })}Revisar turnos</a>
        <div class="acciones">
          <button class="boton-redondo" id="pdf" aria-label="Compartir en PDF">${icono('compartir')}</button>
          <button class="boton-redondo peligro" id="borrar" aria-label="Borrar revisión">${icono('papelera')}</button>
        </div>
      </div>
      <h1>${esc(r.titulo)}</h1>

      <div class="tarjeta resultado ${pendientes.length ? 'con-avisos' : 'correcto'}">
        ${pendientes.length ? iconoCirculo('aviso', '#ff9500', 48) : iconoCirculo('check', '#34c759', 48)}
        <div>
          <strong>${pendientes.length ? `${pendientes.length} cosa${pendientes.length === 1 ? '' : 's'} que revisar` : 'Todo correcto'}</strong>
          ${r.subtitulo ? `<small class="secundario">${esc(r.subtitulo)}</small>` : ''}
          <small class="secundario">${(r.turnos ?? []).length} turnos · revisado el ${esc(textoMomento(r.hecha))}</small>
        </div>
      </div>
      ${d.tieneJornada ? '' : `<a class="tarjeta aviso-tarjeta" href="#/jornada">${icono('info')}<span>Pon tu jornada para revisar también las horas semanales y tu día libre fijo.</span>${flecha()}</a>`}

      ${d.anterior ? `
        <h2 class="titulo-grupo">Cambios desde la revisión del ${esc(textoMomento(d.anterior))}</h2>
        <div class="grupo">
          ${d.cambios.length ? d.cambios.map((c) => {
            const antes = c.antesInicio ? textoTramo(c.antesInicio, c.antesFin) : 'sin turno';
            const despues = c.despuesInicio ? textoTramo(c.despuesInicio, c.despuesFin) : 'sin turno';
            const tipo = !c.antesInicio ? 'Turno nuevo' : (!c.despuesInicio ? 'Turno quitado' : 'Hora cambiada');
            return `<div class="fila"><span>${esc(textoDia(c.dia))}<small class="secundario">${tipo}</small></span>
              <span class="valor">${esc(antes)} → <strong>${esc(despues)}</strong></span></div>`;
          }).join('') : `<div class="fila con-icono">${iconoCirculo('igual', '#34c759', 26)}<span class="positivo">Ningún cambio en tus turnos</span></div>`}
        </div>` : ''}

      ${CATEGORIAS.map((c) => {
        const lista = pendientes.filter((a) => a.categoria === c.id);
        if (!lista.length) return '';
        return `<h2 class="titulo-grupo" style="color:${c.color}">${icono(ICONO_CAT[c.id])}${esc(c.titulo)} (${lista.length})</h2>
          <div class="grupo">${listaAvisos(lista, false)}</div>`;
      }).join('')}
      ${pendientes.length ? '<p class="pie no-imprimir">Toca un aviso para ver los turnos de alrededor y marcarlo como revisado.</p>' : ''}

      ${yaRevisados.length ? `
        <details class="grupo desplegable">
          <summary class="fila"><span>Revisados por ti (${yaRevisados.length})</span><span class="valor">${icono('check', { tam: 18 })}</span></summary>
          ${listaAvisos(yaRevisados, true)}
        </details>
        <p class="pie">No cuentan en el total. Si el turno cambia, el aviso vuelve a salir.</p>` : ''}

      <h2 class="titulo-grupo">Turnos del periodo</h2>
      <div class="grupo">
        ${fila('Horas de trabajo planificadas', textoHoras(d.minutosPlanificados))}
        ${fila('Turnos', (r.turnos ?? []).length)}
        ${fila('Días con ticket restaurant', d.diasConTicket)}
        ${fila('Máximo de días seguidos trabajando', d.maxDiasSeguidos)}
        ${fila('Festivos trabajados', d.festivosTrabajados.length)}
        ${d.festivosTrabajados.length ? `<div class="fila"><small class="secundario">${d.festivosEnFestivo} en festivo y ${d.domingosTrabajados} en domingo: ${esc(d.festivosTrabajados.map(textoDia).join(', '))}.</small></div>` : ''}
      </div>

      ${d.festivosDelPeriodo.length ? `
        <h2 class="titulo-grupo">Festivos del periodo</h2>
        <div class="grupo">
          ${d.festivosDelPeriodo.map((f) => {
            const trabajas = (r.turnos ?? []).some((t) => diaDe(t.dia) === diaDe(f.dia));
            return `<div class="fila"><span>${esc(textoDia(f.dia))}<small class="secundario">${esc(f.nombre)}</small></span>
              <span class="valor"><strong class="${trabajas ? 'naranja' : 'positivo'}">${trabajas ? 'Trabajas' : 'Libre'}</strong></span></div>`;
          }).join('')}
        </div>` : ''}

      <h2 class="titulo-grupo">Mañanas y tardes</h2>
      <div class="grupo">
        ${fila('Días de mañana', d.diasManana)}
        ${fila('Días de tarde', d.diasTarde)}
        ${fila('Semanas de mañana', d.semanasManana)}
        ${fila('Semanas de tarde', d.semanasTarde)}
        ${d.semanasMixtas ? fila('Semanas mixtas', d.semanasMixtas) : ''}
        ${fila('Más semanas seguidas de mañana', rachaMaxima(d, true))}
        ${fila('Más semanas seguidas de tarde', rachaMaxima(d, false))}
        ${d.rachas.filter((x) => x.semanas >= 2).map((x) => `<div class="fila"><small class="secundario">${x.semanas} semanas seguidas de ${x.manana ? 'mañana' : 'tarde'} desde el ${esc(textoDia(x.desde).toLowerCase())}</small></div>`).join('')}
      </div>

      <h2 class="titulo-grupo">Semana a semana</h2>
      <div class="grupo">
        ${d.semanas.map((s) => {
          const partes = [`${s.diasTrabajo} días de trabajo`];
          if (s.diasLibresCalendario) partes.push(`${s.diasLibresCalendario} libres del calendario`);
          if (!s.completa) partes.push('sin publicar entera');
          else if (s.minutosJornada != null && s.comparable) partes.push(`jornada ${textoHoras(s.minutosJornada)}`);
          const marca = s.comparable && s.minutosJornada != null
            ? (s.minutosJornada === s.minutosTrabajo ? `<span class="positivo">${icono('correcto', { tam: 16 })}</span>` : `<span class="naranja">${icono('aviso', { tam: 16 })}</span>`) : '';
          return `<div class="fila"><span>Semana del ${esc(textoDia(s.lunes).toLowerCase())}<small class="secundario">${esc(partes.join(' · '))}</small></span>
            <span class="valor"><strong>${textoHoras(s.minutosTrabajo)}</strong>${marca}</span></div>`;
        }).join('') || '<div class="fila"><span class="secundario">Sin semanas</span></div>'}
      </div>
      <p class="pie">Horas de trabajo sin los descansos. Las semanas con vacaciones u otros días libres, o que aún no están publicadas enteras, no se comparan con tu jornada.</p>
    </div>`;

  $('#pdf', contenedor).onclick = async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    try {
      const blob = await pdfRevision(r, revisados);
      const nombre = `Revision turnos ${r.titulo.replace(/[^\p{L}\p{N} -]/gu, '')}.pdf`;
      await compartirArchivo(blob, nombre, 'application/pdf');
    } catch (error) {
      avisar(mensajeError(error), 'error');
    }
    boton.disabled = false;
  };
  $('#borrar', contenedor).onclick = async () => {
    if (!confirmar('¿Borrar esta revisión?')) return;
    await api.borrarRevision(idFila);
    location.hash = '#/revisar';
  };
  for (const b of $$('[data-aviso]', contenedor)) {
    b.onclick = () => {
      const a = d.avisos.find((x) => idAviso(x) === b.dataset.aviso);
      if (a) abrirAviso(a, d, () => mostrarDetalle(contenedor, idFila));
    };
  }
}

/** Un aviso con los turnos de alrededor (o la semana entera). */
async function abrirAviso(a, d, alCambiar) {
  const ajustes = await api.leerAjustes();
  const revisados = revisadosDe(ajustes);
  const id = idAviso(a);
  const revisado = revisados.has(id);
  const categoria = CATEGORIAS[a.categoria];
  const base = diaDe(a.dia);
  const rango = esDeSemana(a.categoria) ? [0, 1, 2, 3, 4, 5, 6] : [-1, 0, 1];
  const dias = rango.map((n) => isoDia(sumarDias(deIsoDia(base), n)));

  const { hoja, cerrar } = abrirHoja(textoDia(base), `
    <h2 class="titulo-grupo" style="color:${categoria.color}">${icono(ICONO_CAT[categoria.id])}${esc(categoria.titulo)}</h2>
    <div class="grupo"><div class="fila"><span>${esc(a.texto)}</span></div></div>
    <h2 class="titulo-grupo">${esDeSemana(a.categoria) ? 'La semana' : 'Los turnos de alrededor'}</h2>
    <div class="grupo">
      ${dias.map((dia) => {
        const turno = d.turnosContexto.find((t) => diaDe(t.dia) === dia);
        const libre = d.diasLibres.find((x) => diaDe(x.dia) === dia);
        const festivo = d.festivosDelPeriodo.find((x) => diaDe(x.dia) === dia);
        const destacado = !esDeSemana(a.categoria) && dia === base;
        const minutos = turno ? Math.round((new Date(turno.fin) - new Date(turno.inicio)) / 60000) : 0;
        return `<div class="fila ${destacado ? 'destacada' : ''}" ${destacado ? `style="background:${categoria.color}1f"` : ''}>
          <span>${destacado ? `<strong>${esc(textoDia(dia))}</strong>` : esc(textoDia(dia))}
            ${festivo ? `<small class="naranja">${esc(festivo.nombre)}</small>` : ''}
            ${libre ? `<small class="positivo">${esc(libre.nombre)}</small>` : ''}</span>
          <span class="valor">${turno ? `<strong>${esc(textoTramo(turno.inicio, turno.fin))}</strong><br><small>${textoHorasAviso(minutos)}</small>` : 'Sin turno'}</span>
        </div>`;
      }).join('')}
    </div>
    <button class="boton ancho" id="marcar">${revisado ? `${icono('deshacer')}Volver a marcarlo como pendiente` : `${icono('check')}Marcar como revisado`}</button>
    <p class="pie">Márcalo como revisado si ya lo has hablado y se queda así: dejará de contar en esta y en las próximas revisiones. Si el turno cambia, volverá a salir.</p>`);

  $('#marcar', hoja).onclick = async () => {
    const lista = revisadosDe(await api.leerAjustes({ forzar: true }));
    if (revisado) lista.delete(id); else lista.add(id);
    await api.guardarAjustes({ avisosRevisados: [...lista].sort().join('\n') });
    cerrar();
    alCambiar();
  };
}

