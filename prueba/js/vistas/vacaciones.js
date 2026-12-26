// Importar el calendario anual de días libres de la empresa (PDF) y
// añadir días a mano (Views/Ajustes/ImportarVacacionesPDFView.swift).
import * as api from '../api.js';
import { leerPdf, tipoSugerido } from '../lectorVacaciones.js';
import { TIPOS_DIA_LIBRE } from '../calculos.js';
import { icono } from '../iconos.js';
import {
  $, $$, esc, aviso, abrirHoja, confirmar, hoyIso, deIsoDia, isoDia, sumarDias, NOMBRES_MES, mensajeError
} from '../util.js';

const IGNORAR = 'ignorar';

// Lo leído se queda mientras no salgas de la pantalla.
let estado = null; // { archivo, dias: [{ fecha, etiqueta, incluido, aMano, tipo? }], tipos: { etiqueta: tipo } }

function diaTexto(dia) {
  const t = deIsoDia(dia).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace('.', '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function tipoDe(d) {
  return d.aMano ? d.tipo : estado.tipos[d.etiqueta];
}

export async function mostrar(contenedor) {
  const ajustes = await api.leerAjustes();
  const ultima = ajustes.ultimaImportacionPdf;

  const lista = estado?.dias ?? [];
  const validos = lista.filter((d) => d.incluido && tipoDe(d) && tipoDe(d) !== IGNORAR);
  const etiquetas = estado ? [...new Set(lista.filter((d) => !d.aMano).map((d) => d.etiqueta))] : [];
  const porMes = new Map();
  for (const d of lista) {
    const k = d.fecha.slice(0, 7);
    if (!porMes.has(k)) porMes.set(k, []);
    porMes.get(k).push(d);
  }
  const anios = [...new Set(lista.map((d) => d.fecha.slice(0, 4)))].sort();

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav"><a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a></div>
      <h1>Importar vacaciones</h1>
      <p class="pie">El calendario anual de días libres que da la empresa, en PDF. La app busca los meses y lo que pone debajo de cada día, aunque el formato cambie de un año a otro. Si es una foto o un escaneo, añade los días a mano.</p>

      <label class="boton principal ancho" for="archivo-pdf">${icono('descargar')}${estado?.archivo ? 'Elegir otro PDF' : 'Elegir el PDF'}</label>
      <input type="file" id="archivo-pdf" accept="application/pdf,.pdf" hidden>
      <button class="boton ancho" id="a-mano">${icono('mas')}Añadir días a mano</button>

      ${estado ? `
        <div class="tarjeta aviso-tarjeta">${icono('info')}<span>Revisa los días antes de añadirlos: compara la lista con tu calendario y quita o añade lo que haga falta.</span></div>

        ${etiquetas.length ? `
          <h2 class="titulo-grupo">Qué es cada cosa</h2>
          <div class="grupo formulario">
            ${etiquetas.map((e) => {
              const cuantos = lista.filter((d) => !d.aMano && d.etiqueta === e).length;
              return `<label class="fila"><span>«${esc(e)}»<small class="secundario">${cuantos} día${cuantos === 1 ? '' : 's'}</small></span>
                <select data-etiqueta="${esc(e)}">
                  <option value="${IGNORAR}" ${estado.tipos[e] === IGNORAR ? 'selected' : ''}>No importar</option>
                  ${Object.entries(TIPOS_DIA_LIBRE).map(([k, v]) => `<option value="${k}" ${estado.tipos[e] === k ? 'selected' : ''}>${v}</option>`).join('')}
                </select></label>`;
            }).join('')}
          </div>
          <p class="pie">Si algún año cambian los nombres, elige aquí a qué corresponde cada uno.</p>` : ''}

        ${[...porMes].sort(([a], [b]) => a.localeCompare(b)).map(([mes, dias]) => {
          const [a, m] = mes.split('-').map(Number);
          return `<h2 class="titulo-grupo">${NOMBRES_MES[m - 1]} ${a}</h2>
            <div class="grupo">${dias.sort((x, y) => x.fecha.localeCompare(y.fecha)).map((d) => {
              const tipo = tipoDe(d);
              const idx = lista.indexOf(d);
              return `<label class="fila"><span>${esc(diaTexto(d.fecha))}
                  <small class="secundario">${d.aMano ? 'Añadido a mano · ' : `«${esc(d.etiqueta)}» → `}${tipo && tipo !== IGNORAR ? TIPOS_DIA_LIBRE[tipo] : 'no se importa'}</small></span>
                <input type="checkbox" class="interruptor" data-dia="${idx}" ${d.incluido ? 'checked' : ''}></label>`;
            }).join('')}</div>`;
        }).join('')}

        <div class="grupo formulario">
          <label class="fila"><span>Sustituir lo importado antes de ${anios.join(' y ')}</span>
            <input type="checkbox" class="interruptor" id="sustituir" checked></label>
        </div>
        <p class="pie">Así, si la empresa manda un PDF corregido, no se mezclan los días antiguos con los nuevos. Los días añadidos en Ajustes y los del calendario de vacaciones no se tocan.</p>
        <button class="boton principal ancho" id="guardar" ${validos.length ? '' : 'disabled'}>${icono('check')}Añadir ${validos.length} día${validos.length === 1 ? '' : 's'}</button>` : ''}

      ${ultima ? `
        <h2 class="titulo-grupo">Última importación</h2>
        <div class="grupo"><div class="fila"><span>${ultima.dias} días<small class="secundario">${new Date(ultima.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${ultima.archivo ? ` · ${esc(ultima.archivo)}` : ''}</small></span></div></div>
        <button class="boton peligro ancho" id="deshacer">${icono('deshacer')}Deshacer la última importación</button>` : ''}
    </div>`;

  $('#archivo-pdf', contenedor).onchange = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    aviso('Leyendo el PDF…');
    try {
      const dias = await leerPdf(await archivo.arrayBuffer());
      if (!dias.length) throw new Error('No he encontrado días libres en el PDF. Puedes añadirlos a mano.');
      const tipos = {};
      for (const d of dias) if (!(d.etiqueta in tipos)) tipos[d.etiqueta] = tipoSugerido(d.etiqueta) ?? IGNORAR;
      estado = { archivo: archivo.name, dias: dias.map((d) => ({ ...d, incluido: true, aMano: false })), tipos };
      aviso(`${dias.length} días leídos`);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
    mostrar(contenedor);
  };

  $('#a-mano', contenedor).onclick = () => anadirAMano(contenedor);

  for (const s of $$('[data-etiqueta]', contenedor)) {
    s.onchange = () => { estado.tipos[s.dataset.etiqueta] = s.value; mostrar(contenedor); };
  }
  for (const c of $$('[data-dia]', contenedor)) {
    c.onchange = () => { estado.dias[Number(c.dataset.dia)].incluido = c.checked; mostrar(contenedor); };
  }

  $('#guardar', contenedor)?.addEventListener('click', async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    const origen = `pdf:${Date.now()}`;
    const filas = new Map();
    for (const d of validos) filas.set(`${d.fecha}|${tipoDe(d)}`, { fecha: d.fecha, tipo: tipoDe(d), origen });
    try {
      if ($('#sustituir', contenedor).checked) await api.borrarDiasImportados({ anios });
      await api.anadirDiasImportados([...filas.values()]);
      await api.guardarAjustes({
        ultimaImportacionPdf: { origen, fecha: new Date().toISOString(), dias: filas.size, archivo: estado.archivo ?? null }
      });
      estado = null;
      aviso(`${filas.size} días añadidos`);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
    mostrar(contenedor);
  });

  $('#deshacer', contenedor)?.addEventListener('click', async () => {
    if (!confirmar(`Se quitarán los ${ultima.dias} días de la última importación. ¿Seguir?`)) return;
    try {
      await api.borrarDiasImportados({ origen: ultima.origen });
      await api.guardarAjustes({ ultimaImportacionPdf: null });
      aviso('Importación deshecha');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
    mostrar(contenedor);
  });
}

function anadirAMano(contenedor) {
  const hoy = hoyIso();
  const { hoja, cerrar } = abrirHoja('Días a mano', `
    <form id="form-mano">
      <div class="grupo formulario">
        <label class="fila"><span>Tipo</span>
          <select name="tipo">${Object.entries(TIPOS_DIA_LIBRE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label class="fila"><span>Desde</span><input type="date" name="desde" value="${hoy}" required></label>
        <label class="fila"><span>Hasta</span><input type="date" name="hasta" value="${hoy}" required></label>
        <label class="fila"><span>Solo de lunes a viernes</span><input type="checkbox" name="laborables" class="interruptor"></label>
      </div>
      <p class="pie">Se añaden a la lista para revisarlos con el resto antes de guardar.</p>
      <button class="boton principal ancho" type="submit">${icono('mas')}Añadir a la lista</button>
    </form>`);
  $('input[name=desde]', hoja).onchange = (e) => {
    const hasta = $('input[name=hasta]', hoja);
    if (hasta.value < e.target.value) hasta.value = e.target.value;
  };
  $('#form-mano', hoja).onsubmit = (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const tipo = String(datos.get('tipo'));
    const laborables = datos.get('laborables') === 'on';
    let dia = deIsoDia(String(datos.get('desde')));
    const fin = deIsoDia(String(datos.get('hasta')));
    if (fin < dia) { aviso('La fecha final es anterior a la inicial.', 'error'); return; }
    if (!estado) estado = { archivo: null, dias: [], tipos: {} };
    let n = 0;
    while (dia <= fin && n < 400) {
      const f = isoDia(dia);
      const finde = dia.getDay() === 0 || dia.getDay() === 6;
      if (!(laborables && finde) && !estado.dias.some((d) => d.fecha === f && tipoDe(d) === tipo)) {
        estado.dias.push({ fecha: f, etiqueta: TIPOS_DIA_LIBRE[tipo], incluido: true, aMano: true, tipo });
        n++;
      }
      dia = sumarDias(dia, 1);
    }
    cerrar();
    aviso(`${n} día${n === 1 ? '' : 's'} en la lista`);
    mostrar(contenedor);
  };
}
