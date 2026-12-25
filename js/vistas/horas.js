// Horas oficiales (Views/Horas/HorasView.swift): las horas por código de pago
// que constan en el sistema de la empresa cada mes, comparadas con lo fichado.
import * as api from '../api.js';
import { ATAJO_HORAS } from '../info.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import * as portal from '../portal.js';
import * as h from '../horas.js';
import { icono } from '../iconos.js';
import { $, $$, esc, aviso, abrirHoja, confirmar, mensajeError, textoHoras, minutosDeHoras } from '../util.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const flecha = () => icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' });
const mesAnterior = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return { anio: d.getFullYear(), mes: d.getMonth() + 1 }; };
const decimal = (n) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function guardarAjustesApp(ajustes, cambios) {
  ajustes.ajustesApp = { ...(ajustes.ajustesApp ?? {}), ...cambios };
  await api.guardarAjustesApp(cambios);
}

export async function mostrar(contenedor) {
  const [ajustes, registros] = await Promise.all([api.leerAjustes(), api.registrosHoras()]);
  const conocidos = [...new Set(registros.map((r) => r.codigo))].sort();
  if (!h.prefijo(ajustes) && conocidos.length) {
    const p = h.detectarPrefijo(conocidos);
    if (p) await guardarAjustesApp(ajustes, { [h.CLAVE_PREFIJO]: p });
  }
  // Fichajes desde el primer mes con horas (o el año pasado) hasta hoy.
  const hoy = new Date();
  const primero = registros[0] ? `${registros[0].anio}-${String(registros[0].mes).padStart(2, '0')}-01` : `${hoy.getFullYear() - 1}-01-01`;
  const fichajes = await api.fichajesEntre(primero, `${hoy.getFullYear()}-12-31`);
  const lista = h.grupos(registros, fichajes, ajustes);
  const el = h.elegidos(ajustes);

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav">
        <a class="volver" href="#/ajustes?s=atajos">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a>
        <span class="acciones">
          <button class="boton-redondo" id="importar" aria-label="Importar horas">${icono('descargar')}</button>
          <button class="boton-redondo" id="nuevo" aria-label="Añadir horas">${icono('mas')}</button>
        </span>
      </div>
      <h1>Horas oficiales</h1>
      <p class="pie">Las horas que constan cada mes en el sistema de la empresa, por código de pago, comparadas con lo que has fichado.</p>
      ${ajustes.portalUrl ? `<a class="boton principal ancho" id="abrir-portal" href="${esc(ajustes.portalUrl)}" target="_blank" rel="noopener">${icono('derecha')}Abrir portal</a>` : ''}
      <div class="grupo">
        <button class="fila enlace-fila" id="portal"><span>Traer del portal<small class="secundario">${ajustes.portalUrl ? esc(new URL(ajustes.portalUrl).hostname) : 'Pon la dirección de tu portal de horarios'}</small></span><span class="valor">${flecha()}</span></button>
        <button class="fila enlace-fila" id="codigos"><span>Códigos de pago<small class="secundario">Cuáles cuentan como horas reales</small></span><span class="valor">${flecha()}</span></button>
      </div>

      ${lista.length ? lista.map((g) => `
        <h2 class="titulo-grupo">${MESES[g.mes - 1]} ${g.anio}</h2>
        <div class="grupo">
          ${g.registros.length ? `
            <div class="fila"><span>Suma real<small class="secundario">Los códigos que cuentan</small></span><span class="valor">${textoHoras(g.real)}</span></div>
            <div class="fila"><span>Fichajes</span><span class="valor">${textoHoras(g.fichados)}</span></div>
            <div class="fila"><span><strong>Diferencia</strong></span><span class="valor"><strong>${textoHoras(g.diferencia, { conSigno: true })}</strong>
              <span class="${Math.abs(g.diferencia) <= h.TOLERANCIA ? 'positivo' : 'naranja'}">${icono(Math.abs(g.diferencia) <= h.TOLERANCIA ? 'correcto' : 'aviso', { tam: 18 })}</span></span></div>
            ${g.registros.map((r) => `
              <button class="fila enlace-fila" data-registro="${esc(r.id)}">
                <span class="codigo-horas">${h.cuenta(ajustes, r.codigo, el) ? `<i class="cuenta">${icono('mas', { tam: 11, grosor: 3.2 })}</i>` : '<i></i>'}${esc(r.codigo)}</span>
                <span class="valor"><strong>${textoHoras(minutosDeHoras(r.horas_decimales))}</strong>${flecha()}</span>
              </button>`).join('')}`
          : `<div class="fila"><span class="secundario">Fichajes: ${textoHoras(g.fichados)} · Faltan las horas oficiales de este mes</span></div>`}
        </div>`).join('')
      : '<p class="pie">Todavía no hay datos. Importa las horas con el botón de arriba o añádelas con +.</p>'}
    </div>`;

  const porId = new Map(registros.map((r) => [String(r.id), r]));
  $('#nuevo', contenedor).onclick = () => editar(contenedor, null, conocidos);
  $('#importar', contenedor).onclick = () => importar(contenedor, ajustes, conocidos);
  $('#codigos', contenedor).onclick = () => codigos(contenedor, ajustes, conocidos);
  $('#portal', contenedor).onclick = () => hojaPortal(contenedor, ajustes).catch((error) => aviso(mensajeError(error), 'error'));
  for (const b of $$('[data-registro]', contenedor)) b.onclick = () => editar(contenedor, porId.get(b.dataset.registro), conocidos);
}

function selectorMes(anio, mes) {
  const actual = new Date().getFullYear();
  return `
    <label class="fila"><span>Mes</span><select name="mes">${MESES.map((m, i) => `<option value="${i + 1}" ${i + 1 === mes ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
    <label class="fila"><span>Año</span><select name="anio">${Array.from({ length: 8 }, (_, i) => actual + 1 - i).map((a) => `<option ${a === anio ? 'selected' : ''}>${a}</option>`).join('')}</select></label>`;
}

function editar(contenedor, registro, conocidos) {
  const { anio, mes } = registro ?? mesAnterior();
  const { hoja, cerrar } = abrirHoja(registro ? 'Editar horas' : 'Añadir horas', `
    <form id="form-horas">
      <div class="grupo formulario">
        <label class="fila"><span>Código</span><input type="text" name="codigo" list="codigos-conocidos" value="${esc(registro?.codigo ?? '')}" placeholder="Código de pago" required autocomplete="off"></label>
        <datalist id="codigos-conocidos">${conocidos.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
        ${selectorMes(anio, mes)}
        <label class="fila"><span>Horas</span><input type="text" inputmode="decimal" name="horas" class="numero" value="${registro ? decimal(registro.horas_decimales) : ''}" placeholder="0,00" required></label>
      </div>
      <p class="pie">Las horas en decimal, como las da el portal (110,13 = 110 h 8 min).</p>
      <button class="boton principal ancho" type="submit">${icono('check')}Guardar</button>
      ${registro ? `<button class="boton peligro ancho" type="button" id="borrar">${icono('papelera')}Borrar</button>` : ''}
    </form>`);
  $('#form-horas', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    const horas = Number(String(d.horas).replace(/\s/g, '').replace(',', '.'));
    if (!Number.isFinite(horas)) { aviso('Las horas no son un número.', 'error'); return; }
    try {
      await api.guardarRegistroHoras({
        ...(registro ? { id: registro.id } : {}),
        codigo: h.canonico(d.codigo, conocidos), anio: Number(d.anio), mes: Number(d.mes), horas_decimales: horas
      });
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#borrar', hoja)?.addEventListener('click', async () => {
    if (!confirmar(`¿Borrar ${registro.codigo} de ${MESES[registro.mes - 1].toLowerCase()}?`)) return;
    await api.borrarRegistrosHoras([registro.id]);
    cerrar();
    mostrar(contenedor);
  });
}

function codigos(contenedor, ajustes, conocidos) {
  const el = h.elegidos(ajustes);
  const { hoja, cerrar } = abrirHoja('Códigos de pago', `
    <h2 class="titulo-grupo">Cómo empiezan tus códigos</h2>
    <div class="grupo formulario">
      <label class="fila"><span>Prefijo</span><input type="text" id="prefijo" value="${esc(h.prefijo(ajustes))}" placeholder="Las letras de delante" autocapitalize="characters" autocomplete="off"></label>
    </div>
    <p class="pie">El texto que va delante de todos tus códigos en el portal. Sirve para encontrarlos en el texto que pegas. Si ya tienes códigos, se rellena solo.</p>
    <h2 class="titulo-grupo">Cuentan como horas reales</h2>
    <div class="grupo formulario">
      ${conocidos.length ? conocidos.map((c) => `<label class="fila"><span>${esc(c)}</span><input type="checkbox" class="interruptor" data-codigo="${esc(c)}" ${h.cuenta(ajustes, c, el) ? 'checked' : ''}></label>`).join('')
        : '<div class="fila"><span class="secundario">Aparecen al importar o añadir horas.</span></div>'}
    </div>
    <p class="pie">Los activados se suman y se comparan con lo fichado. Normalmente cuentan las horas trabajadas (normales, en festivo o domingo, pluses de noche) y no los días libres ni las ausencias.</p>
    <button class="boton principal ancho" id="guardar-codigos">${icono('check')}Guardar</button>`);
  $('#guardar-codigos', hoja).onclick = async () => {
    const nuevos = { ...el };
    for (const c of $$('[data-codigo]', hoja)) nuevos[c.dataset.codigo] = c.checked;
    await guardarAjustesApp(ajustes, { [h.CLAVE_PREFIJO]: $('#prefijo', hoja).value.trim(), [h.CLAVE_REALES]: JSON.stringify(nuevos) });
    cerrar();
    mostrar(contenedor);
  };
}

function importar(contenedor, ajustes, conocidos) {
  const def = mesAnterior();
  const { hoja, cerrar } = abrirHoja('Importar horas', `
    <form id="form-importar">
      <h2 class="titulo-grupo">Pega el texto</h2>
      <div class="grupo formulario">
        <textarea name="texto" rows="6" placeholder="Código: 110,13&#10;Otro código: 12,50&#10;&#10;o el resultado del atajo de Safari"></textarea>
      </div>
      <p class="pie">Una línea por código con sus horas («Código: 7,50» o «noviembre 2026;Código;7,50»), el texto copiado de la ventana de Totales o el resultado de tu atajo. Si el texto trae el mes, se elige solo.</p>
      <div class="grupo formulario">
        ${selectorMes(def.anio, def.mes)}
        <label class="fila"><span>Sustituir el mes<small class="secundario">Borra antes los códigos que tuviera</small></span><input type="checkbox" class="interruptor" name="sustituir" checked></label>
      </div>
      <div id="vista-previa"></div>
      <button class="boton principal ancho" type="submit" id="guardar-importar" disabled>${icono('check')}Guardar</button>
    </form>
    <button class="boton ancho" id="deshacer">${icono('deshacer')}Deshacer la última importación</button>

    <h2 class="titulo-grupo">Desde tu atajo de Safari</h2>
    <p class="pie">Con el atajo «Códigos de pago» haces una captura de la ventana de Totales y Apple Intelligence la lee y guarda las horas aquí, en el mes que elijas. Tu configuración y los pasos para montarlo están en <a href="#/ajustes?s=atajos" data-cerrar>Ajustes → Atajos → Ver clave e instrucciones</a>.</p>
    ${ATAJO_HORAS ? `<a class="boton principal ancho" href="${esc(ATAJO_HORAS)}">${icono('descargar')}Instalar el atajo «Códigos de pago»</a>
    <p class="pie">Al instalarlo te pide tu configuración: cópiala antes en Ajustes → Atajos → Ver clave e instrucciones.</p>` : ''}`);

  const form = $('#form-importar', hoja);
  let lectura = { codigos: [] };
  const actualizar = () => {
    const vista = $('#vista-previa', hoja);
    try {
      lectura = h.leerTexto(form.texto.value, h.prefijo(ajustes));
      lectura.codigos = lectura.codigos.map((c) => ({ ...c, codigo: h.canonico(c.codigo, conocidos) }));
      if (lectura.mes) form.mes.value = String(lectura.mes);
      if (lectura.anio && [...form.anio.options].some((o) => o.value === String(lectura.anio))) form.anio.value = String(lectura.anio);
      vista.innerHTML = lectura.codigos.length ? `
        <h2 class="titulo-grupo">${lectura.codigos.length} código${lectura.codigos.length === 1 ? '' : 's'}</h2>
        <div class="grupo">${lectura.codigos.map((c) => `<div class="fila"><span>${esc(c.codigo)}${conocidos.includes(c.codigo) || !conocidos.length ? '' : '<small class="naranja">Código nuevo</small>'}</span><span class="valor">${decimal(c.horas)}</span></div>`).join('')}</div>`
        : (form.texto.value.trim() ? '<p class="pie naranja">No encuentro códigos con horas en ese texto.</p>' : '');
    } catch (error) {
      lectura = { codigos: [] };
      vista.innerHTML = `<p class="pie negativo">${esc(error.message)}</p>`;
    }
    $('#guardar-importar', hoja).disabled = !lectura.codigos.length;
  };
  form.texto.addEventListener('input', actualizar);
  form.onsubmit = async (e) => {
    e.preventDefault();
    const anio = Number(form.anio.value), mes = Number(form.mes.value);
    try {
      await api.importarHorasMes(anio, mes, lectura.codigos, { sustituir: form.sustituir.checked });
      aviso(`${MESES[mes - 1]} ${anio}: ${lectura.codigos.length} códigos guardados`);
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#deshacer', hoja).onclick = async () => {
    if (!confirmar('Se borran los códigos de la última importación. ¿Seguir?')) return;
    const n = await api.deshacerUltimaImportacionHoras();
    aviso(n ? `${n} registros borrados` : 'No hay importaciones que deshacer');
    cerrar();
    mostrar(contenedor);
  };

}

async function hojaPortal(contenedor, ajustes) {
  const ficha = await api.claveAtajo();
  const clave = ficha?.clave ?? null;
  const direccion = ajustes.portalUrl ?? '';
  const config = clave ? `${SUPABASE_URL}|${SUPABASE_KEY}|${clave}` : null;
  const { hoja, cerrar } = abrirHoja('Traer del portal', `
    <form id="form-portal">
      <div class="grupo formulario">
        <label class="fila"><span>Dirección</span><input type="text" inputmode="url" name="direccion" value="${esc(direccion)}" placeholder="https://…" autocapitalize="off" autocorrect="off" autocomplete="off"></label>
      </div>
      <p class="pie">La página por la que entras en tu portal de horarios. Tu usuario y contraseña los pones allí: TimiCal no los ve.</p>
      <button class="boton principal ancho" type="submit">${icono('check')}Guardar dirección</button>
    </form>

    ${!clave ? `<p class="pie naranja">${ficha ? 'Tu clave de Atajos no se puede volver a mostrar.' : 'Falta tu clave de Atajos.'} Créala en <a href="#/ajustes?s=atajos" data-cerrar>Ajustes → Atajos</a> y vuelve aquí.</p>`
      : !direccion ? '<p class="pie">Guarda la dirección para copiar el script.</p>' : `
    <h2 class="titulo-grupo">Script (botón en el portal)</h2>
    <button class="boton ancho" type="button" data-copiar="script">Copiar script</button>
    <ol class="pie">
      <li>Instala la app gratuita <strong>Userscripts</strong> (App Store).</li>
      <li>Ajustes del iPhone → Apps → Safari → Extensiones → Userscripts: actívala y permite la web de tu portal.</li>
      <li>En Safari, menú de página → Userscripts → abre su editor, crea un script de JavaScript, borra lo que traiga, pega y guarda.</li>
      <li>Entra en el portal, abre Totales y toca <strong>Enviar a TimiCal</strong>.</li>
    </ol>
    <p class="pie">El script lleva tu clave dentro: no lo compartas.</p>`}

    ${config ? `
    <h2 class="titulo-grupo">Atajo (menú Compartir)</h2>
    <button class="boton ancho" type="button" data-copiar="js">Copiar JavaScript</button>
    <button class="boton ancho" type="button" data-copiar="config">Copiar configuración</button>
    <ol class="pie">
      <li>Atajo nuevo «Horas del portal». En su información, activa <strong>Mostrar en la hoja para compartir</strong> y deja solo <strong>Páginas web de Safari</strong>.</li>
      <li><strong>Ejecutar JavaScript en la página web</strong> (sobre la Entrada del atajo): pega el JavaScript.</li>
      <li><strong>Texto</strong>: pega la configuración.</li>
      <li><strong>Dividir texto</strong> por separador personalizado <code>|</code>.</li>
      <li>Tres veces <strong>Obtener ítem de la lista</strong> (ítems 1, 2 y 3 del texto dividido): Proyecto, Apikey y Clave.</li>
      <li><strong>Obtener contenido de URL</strong>: <code>Proyecto/rest/v1/rpc/importar_horas_con_token</code>, método POST, cabecera <code>apikey</code> = Apikey, cuerpo JSON con <code>p_token</code> = Clave y <code>p_datos</code> = Resultado de JavaScript.</li>
      <li><strong>Obtener valor del diccionario</strong> <code>mensaje</code> y <strong>Mostrar resultado</strong>.</li>
    </ol>
    <p class="pie">Ejecutar JavaScript necesita Ajustes → Apps → Atajos → Avanzado → Permitir ejecutar scripts. Si al terminar no sale nada, muestra el «Contenido de URL» para ver el error.</p>` : ''}`);

  $('#form-portal', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const escrito = e.target.direccion.value.trim();
    const url = portal.direccionPortal(escrito);
    if (escrito && !url) { aviso('Esa dirección no es válida.', 'error'); return; }
    try {
      await api.guardarAjustes({ portalUrl: url });
      ajustes.portalUrl = url;
      cerrar();
      await mostrar(contenedor);
      if (url) await hojaPortal(contenedor, ajustes);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };

  const textos = {
    script: () => portal.scriptPortal({ portal: direccion, url: SUPABASE_URL, apikey: SUPABASE_KEY, clave }),
    js: portal.codigoAtajo,
    config: () => config
  };
  for (const b of $$('[data-copiar]', hoja)) {
    b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(textos[b.dataset.copiar]());
        aviso('Copiado');
      } catch {
        aviso('No se ha podido copiar.', 'error');
      }
    };
  }
}
