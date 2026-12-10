// Listado de fichajes por mes, con edición.
import * as api from '../api.js';
import { icono } from '../iconos.js';
import {
  $, $$, esc, aviso, abrirHoja, confirmar, isoDia, hoyIso, diaCorto, horaTexto, horaInput,
  unirDiaHora, textoHoras, minutosDeHoras, minutosEntre, NOMBRES_MES, mensajeError
} from '../util.js';

let mesVisto = null; // Date del día 1 del mes que se está viendo

function parametroDia() {
  const q = location.hash.split('?')[1];
  return q ? new URLSearchParams(q).get('dia') : null;
}

export async function mostrar(contenedor) {
  const dia = parametroDia();
  if (dia) {
    const [a, m] = dia.split('-').map(Number);
    mesVisto = new Date(a, m - 1, 1);
  }
  if (!mesVisto) {
    const hoy = new Date();
    mesVisto = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  }
  await pintar(contenedor);
}

async function pintar(contenedor) {
  const desde = isoDia(mesVisto);
  const hasta = isoDia(new Date(mesVisto.getFullYear(), mesVisto.getMonth() + 1, 0));
  const [fichajes, jornadas] = await Promise.all([
    api.fichajesEntre(desde, hasta),
    api.jornadasEntre(desde, hasta)
  ]);
  const previstas = new Map(jornadas.map((j) => [j.fecha, j]));

  const porDia = new Map();
  for (const f of fichajes) {
    if (!porDia.has(f.fecha)) porDia.set(f.fecha, []);
    porDia.get(f.fecha).push(f);
  }
  const dias = [...porDia.keys()].sort().reverse();

  const total = fichajes
    .filter((f) => f.tipo !== 'Complementarias' && f.hora_fin)
    .reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);

  contenedor.innerHTML = `
    <div class="pantalla">
      <header class="cabecera fila-cabecera">
        <h1>Listado</h1>
        <button class="boton-redondo" id="nuevo" aria-label="Añadir fichaje">${icono('mas', { grosor: 2.4 })}</button>
      </header>
      <div class="selector-mes">
        <button class="boton-redondo" id="mes-anterior" aria-label="Mes anterior">${icono('izquierda', { grosor: 2.4 })}</button>
        <strong>${NOMBRES_MES[mesVisto.getMonth()]} ${mesVisto.getFullYear()}</strong>
        <button class="boton-redondo" id="mes-siguiente" aria-label="Mes siguiente">${icono('derecha', { grosor: 2.4 })}</button>
      </div>
      <div class="tarjeta resumen-mes">
        <span>${dias.length} ${dias.length === 1 ? 'día' : 'días'} con fichajes</span>
        <strong>${textoHoras(total)}</strong>
      </div>
      ${dias.length ? dias.map((d) => {
        const delDia = porDia.get(d);
        const minutosDia = delDia.filter((f) => f.hora_fin && f.tipo !== 'Complementarias')
          .reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);
        const prevista = previstas.get(d);
        const diferencia = prevista && delDia.every((f) => f.hora_fin) ? minutosDia - prevista.minutos_trabajo : null;
        return `
          <h2 class="titulo-grupo fila-titulo"><span>${esc(diaCorto(d))}</span>
            <span>${textoHoras(minutosDia)}${diferencia != null && diferencia !== 0
              ? ` <small class="${diferencia > 0 ? 'positivo' : 'negativo'}">${textoHoras(diferencia, { conSigno: true })}</small>` : ''}</span></h2>
          <div class="grupo">
            ${delDia.map((f) => `
              <button class="fila enlace-fila" data-id="${f.id}">
                <span>${horaTexto(f.hora_inicio)} – ${f.hora_fin ? horaTexto(f.hora_fin) : '…'}
                  <small class="secundario">${esc(f.periodo || '')}${f.tipo !== 'Turno' ? ` · ${esc(f.tipo)}` : ''}${f.notas ? ' · con nota' : ''}</small></span>
                <span class="valor">${f.hora_fin ? textoHoras(minutosDeHoras(f.horas_trabajadas)) : 'abierto'}</span>
              </button>`).join('')}
          </div>`;
      }).join('') : '<p class="vacio">No hay fichajes este mes.</p>'}
    </div>`;

  $('#mes-anterior', contenedor).onclick = () => {
    mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() - 1, 1);
    pintar(contenedor);
  };
  $('#mes-siguiente', contenedor).onclick = () => {
    mesVisto = new Date(mesVisto.getFullYear(), mesVisto.getMonth() + 1, 1);
    pintar(contenedor);
  };
  $('#nuevo', contenedor).onclick = () => editar(null, contenedor);
  for (const fila of $$('[data-id]', contenedor)) {
    fila.onclick = () => editar(fichajes.find((f) => f.id === fila.dataset.id), contenedor);
  }
}

function editar(fichaje, contenedor) {
  const nuevo = !fichaje;
  const f = fichaje ?? { fecha: hoyIso(), tipo: 'Turno', periodo: 'Turno', es_festivo: false };
  const periodos = ['Turno', 'Mañana', 'Tarde', 'Noche', 'Extra'];
  if (f.periodo && !periodos.includes(f.periodo)) periodos.push(f.periodo);

  const { hoja, cerrar } = abrirHoja(nuevo ? 'Nuevo fichaje' : 'Editar fichaje', `
    <form id="form-fichaje">
      <div class="grupo formulario">
        <label class="fila"><span>Día</span><input type="date" name="fecha" value="${f.fecha}" required></label>
        <label class="fila"><span>Entrada</span><input type="time" name="inicio" value="${horaInput(f.hora_inicio)}" required></label>
        <label class="fila"><span>Salida</span><input type="time" name="fin" value="${horaInput(f.hora_fin)}"></label>
      </div>
      <p class="pie">Si la salida es anterior a la entrada, se entiende que es del día siguiente. Deja la salida vacía si sigue abierto.</p>
      <div class="grupo formulario">
        <label class="fila"><span>Tipo</span>
          <select name="tipo">${['Turno', 'Festivo', 'Complementarias'].map((t) =>
            `<option ${t === f.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="fila"><span>Tramo</span>
          <select name="periodo">${periodos.map((p) =>
            `<option ${p === f.periodo ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
        <label class="fila"><span>Festivo</span><input type="checkbox" name="festivo" class="interruptor" ${f.es_festivo ? 'checked' : ''}></label>
        <label class="fila columna"><span>Notas</span><textarea name="notas" rows="2">${esc(f.notas || '')}</textarea></label>
      </div>
      <button class="boton principal ancho" type="submit">Guardar</button>
      ${nuevo ? '' : '<button class="boton peligro ancho" type="button" id="borrar">Borrar fichaje</button>'}
    </form>`);

  $('select[name=tipo]', hoja).onchange = (e) => {
    if (e.target.value === 'Festivo') $('input[name=festivo]', hoja).checked = true;
  };

  $('#form-fichaje', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const fecha = String(datos.get('fecha'));
    const inicio = unirDiaHora(fecha, String(datos.get('inicio')));
    let fin = datos.get('fin') ? unirDiaHora(fecha, String(datos.get('fin'))) : null;
    if (fin && fin <= inicio) fin = new Date(fin.getTime() + 24 * 3600 * 1000);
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
        es_festivo: datos.get('festivo') === 'on',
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
