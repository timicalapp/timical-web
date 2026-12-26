// Gestionar datos (Views/Ajustes/GestionDatosView.swift e ImportarFichajesView.swift):
// borrar la última importación, todo o un mes, importar fichajes desde un CSV
// y recalcular las etiquetas Mañana / Tarde / Noche.
import * as api from '../api.js';
import * as csv from '../csvFichajes.js';
import { minutosTrabajo, reglas as reglasDescanso } from '../descansos.js';
import { icono } from '../iconos.js';
import { $, esc, aviso, abrirHoja, confirmar, mensajeError, NOMBRES_MES } from '../util.js';

let mesElegido = null;

const fechaHora = (iso) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const ultimaImportacion = (filas) => filas.map((f) => f.importado_en).filter(Boolean).sort().at(-1) ?? null;

export async function mostrar(contenedor) {
  const [fichajes, registros] = await Promise.all([api.fichajesResumidos(), api.registrosHoras()]);
  const ultF = ultimaImportacion(fichajes), ultH = ultimaImportacion(registros);
  const deUltF = fichajes.filter((f) => ultF && f.importado_en === ultF);
  const deUltH = registros.filter((r) => ultH && r.importado_en === ultH);
  if (!mesElegido) { const d = new Date(); mesElegido = { anio: d.getFullYear(), mes: d.getMonth() + 1 }; }
  const { anio, mes } = mesElegido;
  const prefijo = `${anio}-${String(mes).padStart(2, '0')}-`;
  const delMesF = fichajes.filter((f) => f.fecha.startsWith(prefijo));
  const delMesH = registros.filter((r) => r.anio === anio && r.mes === mes);
  const actual = new Date().getFullYear();
  const boton = (id, texto, n) => `<button class="fila enlace-fila" id="${id}" ${n ? '' : 'disabled'}><span class="${n ? 'negativo' : 'secundario'}">${texto}</span>${n ? `<span class="valor">${n}</span>` : ''}</button>`;

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav"><a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a></div>
      <h1>Gestionar datos</h1>

      <h2 class="titulo-grupo">Fichajes</h2>
      <div class="grupo">
        <div class="fila"><span>Guardados</span><span class="valor">${fichajes.length}</span></div>
        <div class="fila"><span>Última importación</span><span class="valor">${ultF ? `${esc(fechaHora(ultF))} · ${deUltF.length}` : 'ninguna'}</span></div>
        ${boton('borrar-ult-f', 'Borrar la última importación', deUltF.length)}
        ${boton('borrar-todo-f', 'Borrar todos los fichajes', fichajes.length)}
      </div>
      <label class="boton ancho" for="archivo-csv">${icono('descargar')}Importar fichajes desde un CSV</label>
      <input type="file" id="archivo-csv" accept=".csv,text/csv,text/plain" hidden>
      <p class="pie">La tabla Fichajes de Numbers exportada como CSV (Compartir → Exportar → CSV), o cualquier tabla con las columnas FECHA, ENTRADA y SALIDA, y si quieres TIPO y PREVISTA. Los tramos que ya tienes no se repiten.</p>

      <h2 class="titulo-grupo">Horas oficiales</h2>
      <div class="grupo">
        <div class="fila"><span>Registros guardados</span><span class="valor">${registros.length}</span></div>
        <div class="fila"><span>Última importación</span><span class="valor">${ultH ? `${esc(fechaHora(ultH))} · ${deUltH.length}` : 'ninguna'}</span></div>
        ${boton('borrar-ult-h', 'Borrar la última importación', deUltH.length)}
        ${boton('borrar-todo-h', 'Borrar todas las horas oficiales', registros.length)}
      </div>

      <h2 class="titulo-grupo">Borrar un mes</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Mes</span><select id="mes">${NOMBRES_MES.map((m, i) => `<option value="${i + 1}" ${i + 1 === mes ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        <label class="fila"><span>Año</span><select id="anio">${Array.from({ length: 10 }, (_, i) => actual + 1 - i).map((a) => `<option ${a === anio ? 'selected' : ''}>${a}</option>`).join('')}</select></label>
        ${boton('borrar-mes-f', 'Borrar los fichajes de ese mes', delMesF.length)}
        ${boton('borrar-mes-h', 'Borrar las horas oficiales de ese mes', delMesH.length)}
      </div>
      <p class="pie">No se puede deshacer. Si no lo tienes claro, haz antes una copia de seguridad en Ajustes.</p>

      <h2 class="titulo-grupo">Etiquetas de los fichajes</h2>
      <div class="grupo">
        <button class="fila enlace-fila" id="recalcular" ${fichajes.length ? '' : 'disabled'}><span class="acento">Recalcular Mañana / Tarde / Noche</span></button>
      </div>
      <p class="pie">Pone a todos los fichajes la etiqueta que corresponde a su hora: Mañana (antes de las 14:00), Tarde (hasta las 21:00) o Noche. Un día con un solo tramo queda como Turno, salvo que sea de noche. Las complementarias quedan como Extra.</p>
    </div>`;

  const borrar = async (texto, accion) => {
    if (!confirmar(`${texto} No se puede deshacer. ¿Seguir?`)) return;
    try {
      await accion();
      aviso('Borrado');
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  const ids = (l) => l.map((x) => x.id);
  const mesTexto = `${NOMBRES_MES[mes - 1].toLowerCase()} de ${anio}`;
  $('#borrar-ult-f', contenedor).onclick = () => borrar(`Se borrarán ${deUltF.length} fichajes de la última importación.`, () => api.borrarFichajes(ids(deUltF)));
  $('#borrar-todo-f', contenedor).onclick = () => borrar(`Se borrarán los ${fichajes.length} fichajes.`, () => api.borrarFichajes(ids(fichajes)));
  $('#borrar-ult-h', contenedor).onclick = () => borrar(`Se borrarán ${deUltH.length} registros de horas oficiales de la última importación.`, () => api.borrarRegistrosHoras(ids(deUltH)));
  $('#borrar-todo-h', contenedor).onclick = () => borrar(`Se borrarán los ${registros.length} registros de horas oficiales.`, () => api.borrarRegistrosHoras(ids(registros)));
  $('#borrar-mes-f', contenedor).onclick = () => borrar(`Se borrarán ${delMesF.length} fichajes de ${mesTexto}.`, () => api.borrarFichajes(ids(delMesF)));
  $('#borrar-mes-h', contenedor).onclick = () => borrar(`Se borrarán ${delMesH.length} registros de horas oficiales de ${mesTexto}.`, () => api.borrarRegistrosHoras(ids(delMesH)));
  $('#mes', contenedor).onchange = (e) => { mesElegido.mes = Number(e.target.value); mostrar(contenedor); };
  $('#anio', contenedor).onchange = (e) => { mesElegido.anio = Number(e.target.value); mostrar(contenedor); };
  $('#archivo-csv', contenedor).onchange = (e) => importarCsv(contenedor, e.target.files?.[0], fichajes);
  $('#recalcular', contenedor).onclick = async () => {
    if (!confirmar('Se cambiará la etiqueta de todos los fichajes según su hora. ¿Seguir?')) return;
    try {
      const porDia = new Map();
      for (const f of fichajes) {
        if (!porDia.has(f.fecha)) porDia.set(f.fecha, []);
        porDia.get(f.fecha).push(f);
      }
      const grupos = new Map();
      for (const del of porDia.values()) {
        const normales = del.filter((f) => f.tipo !== 'Complementarias' && f.hora_inicio);
        for (const f of del) {
          const et = f.tipo === 'Complementarias' ? 'Extra' : f.hora_inicio ? csv.etiqueta(f.hora_inicio, f.hora_fin, normales.length) : null;
          if (!et) continue;
          if (!grupos.has(et)) grupos.set(et, []);
          grupos.get(et).push(f.id);
        }
      }
      for (const [et, lista] of grupos) await api.etiquetarFichajes(lista, et);
      aviso('Etiquetas recalculadas');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

async function importarCsv(contenedor, archivo, existentes) {
  if (!archivo) return;
  let lectura;
  try {
    lectura = csv.leer(await archivo.text());
  } catch (error) {
    aviso(`No he podido leer el archivo: ${mensajeError(error)}`, 'error');
    return;
  }
  if (!lectura.encontroCabecera) {
    aviso('No he encontrado las columnas FECHA, ENTRADA y SALIDA en ese archivo. Comprueba que es el CSV de la tabla Fichajes.', 'error');
    return;
  }
  const yaExisten = new Set(existentes.filter((f) => f.hora_inicio && f.hora_fin).map((f) => csv.claveTramo(f.hora_inicio, f.hora_fin)));
  const nuevos = lectura.fichajes.filter((f) => !yaExisten.has(csv.claveTramo(f.inicio, f.fin)));
  const fechas = lectura.fichajes.map((f) => f.fecha).sort();
  const jornadas = fechas.length ? await api.jornadasEntre(fechas[0], fechas.at(-1)) : [];
  const guardadas = new Map(jornadas.map((j) => [j.fecha, j]));
  const descansos = reglasDescanso(await api.leerAjustes());
  const { hoja, cerrar } = abrirHoja('Importar fichajes', `
    <div class="grupo">
      <div class="fila"><span>Tramos en el archivo</span><span class="valor">${lectura.fichajes.length}</span></div>
      <div class="fila"><span>Nuevos</span><span class="valor"><strong>${nuevos.length}</strong></span></div>
      <div class="fila"><span>Ya los tenías</span><span class="valor">${lectura.fichajes.length - nuevos.length}</span></div>
      <div class="fila"><span>Filas no reconocidas</span><span class="valor">${lectura.filasIgnoradas}</span></div>
      ${fechas.length ? `<div class="fila"><span>Desde – hasta</span><span class="valor">${fechas[0].split('-').reverse().join('/')} – ${fechas.at(-1).split('-').reverse().join('/')}</span></div>` : ''}
    </div>
    <p class="pie">Las filas no reconocidas suelen ser los encabezados de mes, totales o filas vacías.</p>
    ${lectura.tieneColumnaPrevista ? `
      <div class="grupo formulario">
        <label class="fila"><span>Prevista incluye el descanso<small class="secundario">Desactivado (lo normal): Prevista ya son las horas a trabajar</small></span><input type="checkbox" class="interruptor" id="con-descanso"></label>
        <div class="fila"><span>Jornadas previstas nuevas</span><span class="valor" id="n-previstas"></span></div>
      </div>
      <p class="pie">Las jornadas previstas que vienen del calendario no se tocan. Las de una importación anterior se corrigen si el valor ha cambiado.</p>` : ''}
    <button class="boton principal ancho" id="importar-csv" ${nuevos.length || lectura.previstas.size ? '' : 'disabled'}>${icono('check')}Importar</button>`);

  const previstasNuevas = () => {
    const conDescanso = $('#con-descanso', hoja)?.checked;
    const r = [];
    for (const [fecha, minutos] of lectura.previstas) {
      const trabajo = conDescanso ? minutosTrabajo(minutos, fecha, descansos) : minutos;
      const ex = guardadas.get(fecha);
      if (!ex || (ex.importado_en && ex.minutos_trabajo !== trabajo)) r.push({ fecha, minutos, trabajo, conDescanso });
    }
    return r;
  };
  const contar = () => { const n = $('#n-previstas', hoja); if (n) n.textContent = previstasNuevas().length; };
  $('#con-descanso', hoja)?.addEventListener('change', contar);
  contar();

  $('#importar-csv', hoja).onclick = async () => {
    const lote = new Date().toISOString();
    const porDia = new Map();
    for (const f of lectura.fichajes) porDia.set(f.fecha, (porDia.get(f.fecha) ?? 0) + (f.tipo === 'Complementarias' ? 0 : 1));
    const filas = nuevos.map((f) => ({
      fecha: f.fecha, tipo: f.tipo, hora_inicio: f.inicio.toISOString(), hora_fin: f.fin.toISOString(),
      horas_trabajadas: (f.fin - f.inicio) / 3600000,
      periodo: f.tipo === 'Complementarias' ? 'Extra' : csv.etiqueta(f.inicio, f.fin, porDia.get(f.fecha)),
      es_festivo: f.tipo === 'Festivo', importado_en: lote
    }));
    const previstas = previstasNuevas().map((p) => ({
      fecha: p.fecha, minutos_trabajo: p.trabajo, minutos_evento: p.conDescanso ? p.minutos : null, importado_en: lote, inicio: null, fin: null
    }));
    try {
      await api.insertarFichajes(filas);
      if (previstas.length) await api.guardarJornadas(previstas);
      aviso(`Importados ${filas.length} fichajes${previstas.length ? ` y ${previstas.length} jornadas previstas` : ''}`);
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

