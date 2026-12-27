// Listado de fichajes por mes, con edición.
import * as api from '../api.js';
import { hojaComplementarias, conParte, minutosComp, minutosOrdinarios, previstoOrdinario } from '../complementarias.js';
import { paletaListado } from '../colores.js';
import { hojaAusencia, filaAusencia, enDia, diaEntero, COLOR_AUSENCIA } from '../ausencias.js';
import { icono } from '../iconos.js';
import { mapaFestivos } from '../calendario.js';
import { TIPOS_DIA_LIBRE } from '../calculos.js';
import { empiezaDiaSiguiente, horasDeTramo } from '../turnoNoche.js';
import {
  $, $$, esc, aviso, abrirHoja, confirmar, isoDia, hoyIso, diaCorto, horaTexto, horaInput,
  textoHoras, minutosDeHoras, minutosEntre, NOMBRES_MES, mensajeError, esDomingo } from '../util.js';

let mesVisto = null; // Date del día 1 del mes que se está viendo
let modo = 'lista'; // 'lista' o 'calendario'
let diaElegido = null; // día seleccionado en el calendario

// Colores de la app (Services/PaletaColores.swift).
// Colores del calendario: los de Ajustes → Colores (o los de serie).
let COLORES = paletaListado(null);

function cabecera() {
  return `
      <header class="cabecera fila-cabecera">
        <h1>Listado</h1>
        <button class="boton-redondo" id="nuevo" aria-label="Añadir fichaje">${icono('mas', { grosor: 2.4 })}</button>
      </header>
      <div class="controles">
      <div class="segmentos">
        <button data-modo="lista" class="${modo === 'lista' ? 'activo' : ''}">Lista</button>
        <button data-modo="calendario" class="${modo === 'calendario' ? 'activo' : ''}">Calendario</button>
      </div>
      <div class="selector-mes">
        <button class="boton-redondo" id="mes-anterior" aria-label="Mes anterior">${icono('izquierda', { grosor: 2.4 })}</button>
        <strong>${NOMBRES_MES[mesVisto.getMonth()]} ${mesVisto.getFullYear()}</strong>
        <button class="boton-redondo" id="mes-siguiente" aria-label="Mes siguiente">${icono('derecha', { grosor: 2.4 })}</button>
      </div>
      </div>`;
}

function enlazarCabecera(contenedor) {
  for (const b of $$('[data-modo]', contenedor)) {
    b.onclick = () => { modo = b.dataset.modo; pintar(contenedor); };
  }
  $('#mes-anterior', contenedor).onclick = () => {
    mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() - 1, 1);
    diaElegido = null;
    pintar(contenedor);
  };
  $('#mes-siguiente', contenedor).onclick = () => {
    mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() + 1, 1);
    diaElegido = null;
    pintar(contenedor);
  };
  $('#nuevo', contenedor).onclick = () => editar(null, contenedor, modo === 'calendario' ? diaElegido : null);
}

function parametroDia() {
  const q = location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get('dia') : null;
}

export async function mostrar(contenedor) {
  const dia = parametroDia();
  if (dia) {
    const [a, m] = dia.split('-').map(Number);
    mesVisto = new Date(a, m - 1, 1);
    diaElegido = dia;
    if (location.hash.includes('vista=calendario')) modo = 'calendario';
  }
  if (!mesVisto) {
    const hoy = new Date();
    mesVisto = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  }
  await pintar(contenedor);
}

async function pintar(contenedor) {
  if (modo === 'calendario') return pintarCalendario(contenedor);
  const desde = isoDia(mesVisto);
  const hasta = isoDia(new Date(mesVisto.getFullYear(), mesVisto.getMonth() + 1, 0));
  const [fichajes, jornadas, ausencias] = await Promise.all([
    api.fichajesEntre(desde, hasta),
    api.jornadasEntre(desde, hasta),
    api.ausenciasEntre(desde, hasta)
  ]);
  const previstas = new Map(jornadas.map((j) => [j.fecha, j]));

  const porDia = new Map();
  for (const f of fichajes) {
    if (!porDia.has(f.fecha)) porDia.set(f.fecha, []);
    porDia.get(f.fecha).push(f);
  }
  const dias = [...porDia.keys()].sort().reverse();

  const total = fichajes
    .reduce((s, f) => s + minutosOrdinarios(f), 0);

  contenedor.innerHTML = `
    <div class="pantalla ancha vista-listado">
      ${cabecera()}
      <div class="tarjeta resumen-mes">
        <span>${dias.length} ${dias.length === 1 ? 'día' : 'días'} con fichajes</span>
        <strong>${textoHoras(total)}</strong>
      </div>
      ${ausencias.length ? `<h2 class="titulo-grupo">Permisos y ausencias</h2>
      <div class="grupo">${ausencias.map((a) => filaAusencia(a, { conDia: true })).join('')}</div>` : ''}
      ${dias.length ? `<div class="dias-listado">${dias.map((d) => {
        const delDia = porDia.get(d);
        const minutosDia = delDia.reduce((s, f) => s + minutosOrdinarios(f), 0);
        const prevista = previstas.get(d);
        const diferencia = prevista && delDia.every((f) => f.hora_fin) ? minutosDia - previstoOrdinario(prevista.minutos_trabajo, delDia) : null;
        return `<section>
          <h2 class="titulo-grupo fila-titulo"><span>${esc(diaCorto(d))}</span>
            <span>${textoHoras(minutosDia)}${diferencia != null && diferencia !== 0
              ? ` <small class="${diferencia > 0 ? 'positivo' : 'negativo'}">${textoHoras(diferencia, { conSigno: true })}</small>` : ''}</span></h2>
          <div class="grupo">
            ${delDia.map((f) => `
              <button class="fila enlace-fila" data-id="${f.id}">
                <span>${horaTexto(f.hora_inicio)} – ${f.hora_fin ? horaTexto(f.hora_fin) : '…'}
                  <small class="secundario">${esc(f.periodo || '')}${empiezaDiaSiguiente(f) ? ' · de madrugada' : ''}${f.tipo !== 'Turno' ? ` · ${esc(f.tipo)}` : ''}${parteTexto(f)}${f.notas ? ' · con nota' : ''}</small></span>
                <span class="valor">${f.hora_fin ? textoHoras(minutosDeHoras(f.horas_trabajadas)) : 'abierto'}</span>
              </button>`).join('')}
          </div></section>`;
      }).join('')}</div>` : '<p class="vacio">No hay fichajes este mes.</p>'}
    </div>`;

  enlazarCabecera(contenedor);
  for (const fila of $$('[data-id]', contenedor)) {
    fila.onclick = () => editar(fichajes.find((f) => f.id === fila.dataset.id), contenedor);
  }
  enlazarAusencias(contenedor, ausencias);
}

function enlazarAusencias(contenedor, ausencias) {
  for (const fila of $$('[data-ausencia]', contenedor)) {
    fila.onclick = () => {
      const a = ausencias.find((x) => x.id === fila.dataset.ausencia);
      hojaAusencia({ ausencia: a, alGuardar: () => pintar(contenedor) });
    };
  }
}

// ---------------------------------------------------------------------
// Calendario del mes (Views/Listado/CalendarioView.swift): el fondo de cada
// día es su tipo de día libre y los puntos, turno, festivo y fichado.
// ---------------------------------------------------------------------

async function pintarCalendario(contenedor) {
  const anio = mesVisto.getFullYear(), mes = mesVisto.getMonth();
  const desde = isoDia(mesVisto);
  const hasta = isoDia(new Date(anio, mes + 1, 0));
  const [fichajes, jornadas, libres, personalizados, ajustes, ausencias] = await Promise.all([
    api.fichajesEntre(desde, hasta), api.jornadasEntre(desde, hasta),
    api.diasLibresEntre(desde, hasta), api.festivosEntre(desde, hasta), api.leerAjustes(),
    api.ausenciasEntre(desde, hasta)
  ]);
  const festivos = mapaFestivos(ajustes, personalizados);
  COLORES = paletaListado(ajustes);
  const turnos = new Map(jornadas.map((j) => [j.fecha, j]));
  const libre = new Map(libres.map((d) => [d.fecha, d.tipo]));
  const fichados = new Map();
  for (const f of fichajes) {
    if (!fichados.has(f.fecha)) fichados.set(f.fecha, []);
    fichados.get(f.fecha).push(f);
  }
  const hoy = hoyIso();
  if (!diaElegido || !diaElegido.startsWith(desde.slice(0, 7))) {
    diaElegido = hoy.startsWith(desde.slice(0, 7)) ? hoy : desde;
  }

  const primero = new Date(anio, mes, 1);
  const hueco = (primero.getDay() + 6) % 7;
  const diasMes = new Date(anio, mes + 1, 0).getDate();
  const celdas = [];
  for (let i = 0; i < hueco; i++) celdas.push('<span class="cal-dia vacio"></span>');
  for (let n = 1; n <= diasMes; n++) {
    const dia = isoDia(new Date(anio, mes, n));
    const tipo = libre.get(dia);
    const puntos = [
      turnos.get(dia)?.inicio ? COLORES.turno : null,
      festivos.has(dia) ? COLORES.festivoDia : null,
      fichados.has(dia) ? COLORES.fichado : null,
      enDia(ausencias, dia).some((a) => !diaEntero(a)) ? COLOR_AUSENCIA : null
    ].filter(Boolean);
    // Día entero de ausencia: solo en los días con turno (los libres siguen igual).
    const falta = turnos.has(dia) && enDia(ausencias, dia).some(diaEntero);
    const fondo = falta ? COLOR_AUSENCIA : (tipo ? COLORES[tipo] : null);
    celdas.push(`<button class="cal-dia ${dia === hoy ? 'hoy' : ''} ${dia === diaElegido ? 'elegido' : ''}" data-dia="${dia}"
        ${fondo ? `style="--fondo-dia:${fondo}"` : ''} aria-label="${esc(diaCorto(dia))}">
      <span class="cal-num">${n}</span>
      <span class="cal-puntos">${puntos.map((c) => `<i style="background:${c}"></i>`).join('')}</span>
    </button>`);
  }

  const d = diaElegido;
  const turno = turnos.get(d);
  const delDia = fichados.get(d) ?? [];
  const minutosDia = delDia.reduce((s, f) => s + minutosOrdinarios(f), 0);
  const leyenda = [
    [COLORES.vacaciones, 'Vacaciones', true], [COLORES.finDeSemana, 'Fin de semana libre', true],
    [COLORES.festivo, 'Compensación de festivos', true], [COLORES.cierreEspecial, 'Cierre especial', true],
    [COLORES.turno, 'Turno', false], [COLORES.festivoDia, 'Festivo', false], [COLORES.fichado, 'Fichado', false],
    ...(ausencias.length ? [[COLOR_AUSENCIA, 'Permiso o ausencia', true]] : [])
  ];

  contenedor.innerHTML = `
    <div class="pantalla ancha vista-calendario">
      ${cabecera()}
      <div class="dos-columnas">
      <div>
      <div class="tarjeta calendario">
        <div class="cal-semana">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div>
        <div class="cal-rejilla">${celdas.join('')}</div>
      </div>
      <div class="leyenda">${leyenda.map(([c, t, cuadro]) => `<span><i class="${cuadro ? 'cuadro' : ''}" style="--c:${c}"></i>${t}</span>`).join('')}</div>

      </div>
      <div>
      <h2 class="titulo-grupo">${esc(diaCorto(d))} ${NOMBRES_MES[mes].toLowerCase()}</h2>
      <div class="grupo">
        <div class="fila"><span>Turno</span><span class="valor">${turno?.inicio ? `${horaTexto(turno.inicio)} – ${horaTexto(turno.fin)} · ${textoHoras(turno.minutos_trabajo)}` : (turno ? textoHoras(turno.minutos_trabajo) : 'Sin turno')}</span></div>
        ${festivos.has(d) ? `<div class="fila"><span>Festivo</span><span class="valor">${esc(festivos.get(d))}</span></div>` : ''}
        ${libre.has(d) ? `<div class="fila"><span>Día libre</span><span class="valor">${esc(TIPOS_DIA_LIBRE[libre.get(d)])}</span></div>` : ''}
        ${delDia.map((f) => `
          <button class="fila enlace-fila" data-id="${f.id}">
            <span>${horaTexto(f.hora_inicio)} – ${f.hora_fin ? horaTexto(f.hora_fin) : '…'}
              <small class="secundario">${esc(f.periodo || '')}${empiezaDiaSiguiente(f) ? ' · de madrugada' : ''}${f.tipo !== 'Turno' ? ` · ${esc(f.tipo)}` : ''}${parteTexto(f)}</small></span>
            <span class="valor">${f.hora_fin ? textoHoras(minutosDeHoras(f.horas_trabajadas)) : 'abierto'}${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span>
          </button>`).join('')}
        ${enDia(ausencias, d).map((a) => filaAusencia(a)).join('')}
        ${delDia.length > 1 ? `<div class="fila"><span>Total del día</span><span class="valor"><strong>${textoHoras(minutosDia)}</strong></span></div>` : ''}
      </div>
      <button class="boton ancho" id="fichaje-dia">${icono('mas')}Añadir fichaje este día</button>
      ${conParte(delDia).length ? `<button type="button" class="boton ancho" id="comp-dia">${icono('mas')}Horas complementarias</button>` : ''}
      <button type="button" class="boton ancho" id="permiso-dia">${icono('calendarioX')}Marcar permiso o ausencia</button>
      </div>
      </div>
    </div>`;

  enlazarCabecera(contenedor);
  for (const b of $$('.cal-dia[data-dia]', contenedor)) {
    b.onclick = () => { diaElegido = b.dataset.dia; pintarCalendario(contenedor); };
  }
  for (const fila of $$('[data-id]', contenedor)) {
    fila.onclick = () => editar(fichajes.find((f) => f.id === fila.dataset.id), contenedor);
  }
  $('#fichaje-dia', contenedor).onclick = () => editar(null, contenedor, d);
  $('#comp-dia', contenedor)?.addEventListener('click', () => hojaComplementarias({ dia: d, fichajes: delDia, alGuardar: () => pintarCalendario(contenedor) }));
  $('#permiso-dia', contenedor).onclick = () => hojaAusencia({ dia: d, fichajes: delDia, jornada: turno, alGuardar: () => pintarCalendario(contenedor) });
  enlazarAusencias(contenedor, ausencias);
}

/** « · 2h complementarias», si parte del fichaje lo es. */
const parteTexto = (f) => (f.tipo !== 'Complementarias' && minutosComp(f) ? ` · ${textoHoras(minutosComp(f))} complementarias` : '');

function editar(fichaje, contenedor, fechaNueva = null) {
  const nuevo = !fichaje;
  const f = fichaje ?? { fecha: fechaNueva || hoyIso(), tipo: 'Turno', periodo: 'Turno', es_festivo: false };
  const periodos = ['Turno', 'Mañana', 'Tarde', 'Noche', 'Extra'];
  if (f.periodo && !periodos.includes(f.periodo)) periodos.push(f.periodo);

  const { hoja, cerrar } = abrirHoja(nuevo ? 'Nuevo fichaje' : 'Editar fichaje', `
    <form id="form-fichaje">
      <div class="grupo formulario">
        <label class="fila"><span>Día</span><input type="date" name="fecha" value="${f.fecha}" required></label>
        <label class="fila"><span>Entrada</span><input type="time" name="inicio" value="${horaInput(f.hora_inicio)}" required></label>
        <label class="fila"><span>Salida</span><input type="time" name="fin" value="${horaInput(f.hora_fin)}"></label>
        <label class="fila"><span>Empieza de madrugada<small class="secundario">2.º tramo de un turno de noche, ya pasada la medianoche</small></span><input type="checkbox" name="madrugada" class="interruptor" ${empiezaDiaSiguiente(f) ? 'checked' : ''}></label>
      </div>
      <p class="pie">El día es el del comienzo del turno. Si la salida es anterior a la entrada, se entiende que es del día siguiente. Deja la salida vacía si sigue abierto.</p>
      <div class="grupo formulario">
        <label class="fila"><span>Tipo</span>
          <select name="tipo">${['Turno', 'Festivo', 'Complementarias'].map((t) =>
            `<option ${t === f.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="fila"><span>Tramo</span>
          <select name="periodo">${periodos.map((p) =>
            `<option ${p === f.periodo ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <label class="fila"><span>Festivo<small class="secundario" id="nota-domingo">Los domingos cuentan siempre</small></span><input type="checkbox" name="festivo" class="interruptor"></label>
        <label class="fila columna"><span>Notas</span><textarea name="notas" rows="2">${esc(f.notas || '')}</textarea></label>
      </div>
      <button class="boton principal ancho" type="submit">Guardar</button>
      ${nuevo ? '' : '<button class="boton peligro ancho" type="button" id="borrar">Borrar fichaje</button>'}
      ${!nuevo && conParte([f]).length ? `<button type="button" class="boton ancho" id="comp">${icono('mas')}Horas complementarias</button>` : ''}
      <button type="button" class="boton ancho" id="permiso">${icono('calendarioX')}Marcar permiso o ausencia</button>
    </form>`);

  $('#comp', hoja)?.addEventListener('click', async () => {
    cerrar();
    const fichajes = await api.fichajesEntre(f.fecha, f.fecha);
    hojaComplementarias({ dia: f.fecha, fichajes, alGuardar: () => pintar(contenedor) });
  });

  $('#permiso', hoja).onclick = async () => {
    const dia = String($('input[name=fecha]', hoja).value || f.fecha);
    cerrar();
    const [fichajes, jornadas] = await Promise.all([api.fichajesEntre(dia, dia), api.jornadasEntre(dia, dia)]);
    hojaAusencia({ dia, fichajes, jornada: jornadas[0], alGuardar: () => pintar(contenedor) });
  };

  // En domingo el interruptor queda puesto y fijo: cuenta siempre como festivo.
  const marcarDomingo = () => {
    const dia = $('input[name=fecha]', hoja).value;
    const domingo = !!dia && esDomingo(dia);
    const caja = $('input[name=festivo]', hoja);
    if (domingo) caja.checked = true;
    else if (caja.disabled) caja.checked = false;
    caja.disabled = domingo;
    $('#nota-domingo', hoja).hidden = !domingo;
  };
  $('input[name=festivo]', hoja).checked = !!f.es_festivo;
  marcarDomingo();
  $('input[name=fecha]', hoja).onchange = marcarDomingo;

  $('select[name=tipo]', hoja).onchange = (e) => {
    if (e.target.value === 'Festivo') $('input[name=festivo]', hoja).checked = true;
  };

  $('#form-fichaje', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const fecha = String(datos.get('fecha'));
    const { inicio, fin } = horasDeTramo(fecha, String(datos.get('inicio')), String(datos.get('fin') || ''), datos.get('madrugada') === 'on');
    const minutos = fin ? Math.max(minutosEntre(inicio, fin), 0) : 0;
    try {
      await api.guardarFichaje({
        ...(nuevo ? {} : { id: f.id }),
        fecha,
        tipo: String(datos.get('tipo')),
        periodo: String(datos.get('periodo')),
        hora_inicio: inicio.toISOString(),
        hora_fin: fin ? fin.toISOString() : null,
        horas_trabajadas: minutos / 60,
        es_festivo: esDomingo(fecha) || datos.get('festivo') === 'on',
        notas: String(datos.get('notas') || '').trim() || null
      });
      cerrar();
      aviso('Guardado');
      const [a, m] = fecha.split('-').map(Number);
      mesVisto = new Date(a, m - 1, 1);
      pintar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };

  $('#borrar', hoja)?.addEventListener('click', async () => {
    if (!confirmar('¿Borrar este fichaje?')) return;
    try {
      await api.borrarFichaje(f.id);
      cerrar();
      aviso('Borrado');
      pintar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  });
}
