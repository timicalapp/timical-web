// Ajustes › Calendarios: trabajo, vacaciones y festivos por URL, festivos de
// tu localidad, y exportar a la app Calendario.
import * as api from '../api.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { sincronizar, festivosApi } from '../calendario.js';
import { crearIcs, compartirArchivo } from '../exportar.js';
import { icono } from '../iconos.js';
import { $, $$, esc, aviso, abrirHoja, confirmar, hoyIso, mensajeError } from '../util.js';

function fechaHora(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function estado(error, ok) {
  if (error) return `<span class="negativo">${esc(error)}</span>`;
  return ok;
}

export async function mostrar(contenedor) {
  const [a, fichaCal] = await Promise.all([api.leerAjustes({ forzar: true }), api.claveCalendario().catch(() => null)]);
  const claveCal = fichaCal?.creado ?? null;
  const exp = { turnos: true, libres: true, festivos: true, fichajes: false, ...(a.exportar ?? {}) };
  const loc = a.localidad;

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav"><a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a></div>
      <h1>Calendarios</h1>
      <p class="pie">Pega la dirección de suscripción (webcal:// o https://) de cada calendario. Se leen al abrir la app y cada pocas horas. Si una dirección caduca, pega la nueva aquí.</p>

      <form id="form-cal">
        <h2 class="titulo-grupo">${icono('reloj')} Trabajo (turnos)</h2>
        <div class="grupo formulario">
          <label class="fila columna"><span>URL del calendario de turnos</span>
            <textarea name="icsUrl" rows="2" placeholder="webcal://…" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(a.icsUrl || '')}</textarea></label>
          <label class="fila"><span>Ignorar eventos de todo el día</span>
            <input type="checkbox" name="ignorarTodoElDia" class="interruptor" ${a.ignorarTodoElDia ?? true ? 'checked' : ''}></label>
          <label class="fila columna"><span>Solo eventos que contengan (separado por comas; vacío = todos)</span>
            <input type="text" name="filtroTexto" value="${esc(a.filtroTexto || '')}" autocapitalize="off"></label>
        </div>
        <p class="pie">${a.icsUrl ? estado(a.calendarioError, `${a.calendarioTurnos ?? 0} turnos · actualizado ${fechaHora(a.ultimaSincronizacion)}`) : 'Sin calendario.'}</p>

        <h2 class="titulo-grupo">${icono('sol')} Vacaciones y días libres</h2>
        <div class="grupo formulario">
          <label class="fila columna"><span>URL del calendario de vacaciones</span>
            <textarea name="icsUrlVacaciones" rows="2" placeholder="webcal://…" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(a.icsUrlVacaciones || '')}</textarea></label>
        </div>
        <p class="pie">Se leen por el título del evento: «Vacaciones», «Fin de semana», «Festivo» o «Compensación de festivos», y «Cierre especial» o «Permiso especial». Los días añadidos a mano se suman a estos.
          ${a.icsUrlVacaciones ? `<br>${estado(a.vacacionesError, `${a.vacacionesDias ?? 0} días libres leídos`)}` : ''}</p>

        <h2 class="titulo-grupo">${icono('calendario')} Festivos</h2>
        <div class="grupo">
          <button type="button" class="fila enlace-fila" id="elegir-localidad">
            <span>Festivos de mi localidad<small class="secundario">${loc ? esc(loc.nombre) : 'Sin elegir'}</small></span>
            <span class="valor">${loc ? `${(a.festivosLocalidad ?? []).length} festivos` : 'Elegir'}${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span>
          </button>
        </div>
        <div class="grupo formulario">
          <label class="fila columna"><span>…o la URL de un calendario de festivos</span>
            <textarea name="icsUrlFestivos" rows="2" placeholder="webcal://…" autocapitalize="off" autocorrect="off" spellcheck="false">${esc(a.icsUrlFestivos || '')}</textarea></label>
        </div>
        <p class="pie">${loc ? `${a.localidadError ? `<span class="negativo">${esc(a.localidadError)}</span><br>` : ''}Festivos de la localidad: datos de <a href="https://calendariosnacionales.com" target="_blank" rel="noopener">Calendarios Nacionales</a>, se actualizan solos cada mes. ` : ''}
          ${a.icsUrlFestivos ? estado(a.festivosError, `${(a.festivosCalendario ?? []).length} festivos en el calendario.`) : 'Puedes usar las dos cosas a la vez.'}</p>

        <button class="boton principal ancho" type="submit">${icono('recargar')}Guardar y actualizar</button>
      </form>

      <h2 class="titulo-grupo">${icono('compartir')} Ver en tu app Calendario</h2>
      <div class="grupo formulario">
        ${[['turnos', 'Turnos'], ['libres', 'Vacaciones y días libres'], ['festivos', 'Festivos'], ['fichajes', 'Fichajes']].map(([k, t]) => `
          <label class="fila"><span>${t}</span><input type="checkbox" class="interruptor" data-exportar="${k}" ${exp[k] ? 'checked' : ''}></label>`).join('')}
      </div>
      ${fichaCal?.clave ? `<button class="boton principal ancho" id="ver-suscripcion">${icono('calendario')}Ver mi suscripción</button>` : ''}
      <button class="boton ancho" id="suscribir">${icono('enlace')}${claveCal ? 'Volver a suscribirme' : 'Suscribirme (se actualiza solo)'}</button>
      <button class="boton ancho" id="archivo">${icono('descargar')}Exportar archivo .ics</button>
      ${claveCal ? `<button class="boton peligro ancho" id="anular">${icono('papelera')}Desactivar la suscripción</button>` : ''}
      <p class="pie">Suscribirse añade el calendario «TimiCal» a tu app Calendario y lo mantiene al día solo (el iPhone lo vuelve a leer cada cierto tiempo). El archivo .ics es una copia de este momento.</p>

      <h2 class="titulo-grupo">${icono('info')} Cómo conseguir la URL de un calendario de iCloud</h2>
      <div class="grupo"><div class="fila columna"><ol class="pasos">
        <li>En la app Calendario del iPhone, toca <strong>Calendarios</strong> y la <strong>(i)</strong> del calendario.</li>
        <li>Activa <strong>Calendario público</strong> y toca <strong>Compartir enlace › Copiar</strong>.</li>
        <li>Pégalo aquí. Cualquiera con el enlace puede ver ese calendario: no lo compartas.</li>
      </ol></div></div>
    </div>`;

  $('#form-cal', contenedor).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const boton = e.target.querySelector('button[type=submit]');
    boton.disabled = true;
    try {
      await api.guardarAjustes({
        icsUrl: String(datos.get('icsUrl') || '').trim(),
        ignorarTodoElDia: datos.get('ignorarTodoElDia') === 'on',
        filtroTexto: String(datos.get('filtroTexto') || '').trim(),
        icsUrlVacaciones: String(datos.get('icsUrlVacaciones') || '').trim(),
        icsUrlFestivos: String(datos.get('icsUrlFestivos') || '').trim()
      });
      const { errores } = await sincronizar({ forzarLocalidad: true });
      const n = Object.keys(errores).length;
      aviso(n ? 'Algún calendario no se pudo leer: mira el aviso en rojo.' : 'Calendarios actualizados', n ? 'error' : 'ok');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
    mostrar(contenedor);
  };

  $('#elegir-localidad', contenedor).onclick = () => elegirLocalidad(contenedor, a.localidad);

  for (const c of $$('[data-exportar]', contenedor)) {
    c.onchange = async () => {
      exp[c.dataset.exportar] = c.checked;
      await api.guardarAjustes({ exportar: exp });
    };
  }

  const direcciones = (clave) => {
    const host = SUPABASE_URL.replace(/^https?:\/\//, '');
    const ruta = `/rest/v1/rpc/calendario_ics?p_token=${clave}&apikey=${encodeURIComponent(SUPABASE_KEY)}`;
    return [`webcal://${host}${ruta}`, `https://${host}${ruta}`];
  };
  $('#ver-suscripcion', contenedor)?.addEventListener('click', () => mostrarSuscripcion(...direcciones(fichaCal.clave)));
  $('#suscribir', contenedor).onclick = async () => {
    if (claveCal && !confirmar('La suscripción anterior dejará de actualizarse. ¿Crear una nueva?')) return;
    try {
      const clave = await api.crearClaveCalendario();
      const host = SUPABASE_URL.replace(/^https?:\/\//, '');
      const ruta = `/rest/v1/rpc/calendario_ics?p_token=${clave}&apikey=${encodeURIComponent(SUPABASE_KEY)}`;
      mostrarSuscripcion(`webcal://${host}${ruta}`, `https://${host}${ruta}`);
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#anular', contenedor)?.addEventListener('click', async () => {
    if (!confirmar('El calendario «TimiCal» dejará de actualizarse. ¿Desactivar?')) return;
    await api.borrarClaveCalendario();
    mostrar(contenedor);
  });
  $('#archivo', contenedor).onclick = async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    try {
      const ics = await crearIcs(exp);
      await compartirArchivo(ics, `TimiCal-${hoyIso()}.ics`, 'text/calendar');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
    boton.disabled = false;
  };
}

function mostrarSuscripcion(webcal, https) {
  const { hoja } = abrirHoja('Suscribirse', `
    <p class="pie">Toca <strong>Añadir a Calendario</strong> y confirma la suscripción. Si no se abre, copia la dirección y en Calendario ve a <strong>Calendarios › Añadir calendario › Añadir calendario suscrito</strong>.</p>
    <a class="boton principal ancho" href="${esc(webcal)}">${icono('calendario')}Añadir a Calendario</a>
    <button class="boton ancho" id="copiar-sus">${icono('enlace')}Copiar la dirección</button>
    <p class="pie">Guárdala solo para ti: quien la tenga puede ver esos datos. Si la pierdes o la compartes por error, crea una nueva y la anterior deja de funcionar.</p>`);
  $('#copiar-sus', hoja).onclick = async () => {
    try {
      await navigator.clipboard.writeText(https);
      aviso('Dirección copiada');
    } catch {
      aviso('No se pudo copiar.', 'error');
    }
  };
}

async function elegirLocalidad(contenedor, actual) {
  const { hoja, cerrar } = abrirHoja('Mi localidad', `
    <div class="grupo formulario">
      <label class="fila"><span>Comunidad</span><select id="sel-comunidad"><option>Cargando…</option></select></label>
      <label class="fila"><span>Provincia</span><select id="sel-provincia" disabled></select></label>
      <label class="fila"><span>Municipio</span><select id="sel-municipio" disabled></select></label>
    </div>
    <p class="pie">Datos de <a href="https://calendariosnacionales.com" target="_blank" rel="noopener">Calendarios Nacionales</a>. Se descarga el año actual y el siguiente cuando esté publicado.</p>
    <button class="boton principal ancho" id="guardar-loc" disabled>Guardar</button>
    ${actual ? `<button class="boton peligro ancho" id="quitar-loc">${icono('papelera')}Dejar de usar mi localidad</button>` : ''}`);

  const selC = $('#sel-comunidad', hoja), selP = $('#sel-provincia', hoja), selM = $('#sel-municipio', hoja);
  // Si solo hay una opción (una provincia, un municipio), se elige sola.
  const opciones = (lista, elegido) => {
    const sel = elegido ?? (lista.length === 1 ? lista[0].slug : null);
    return '<option value="">Elegir…</option>' +
      lista.map((x) => `<option value="${esc(x.slug)}" ${x.slug === sel ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  };
  const listo = () => { $('#guardar-loc', hoja).disabled = !(selC.value && selP.value && selM.value); };

  const cargarMunicipios = async (elegido) => {
    selM.disabled = true; selM.innerHTML = '<option>Cargando…</option>';
    selM.innerHTML = opciones(await festivosApi.municipios(selC.value, selP.value), elegido);
    selM.disabled = false; listo();
  };
  const cargarProvincias = async (elegida, municipio) => {
    selP.disabled = true; selM.disabled = true; selM.innerHTML = ''; selP.innerHTML = '<option>Cargando…</option>';
    selP.innerHTML = opciones(await festivosApi.provincias(selC.value), elegida);
    selP.disabled = false; listo();
    if (selP.value) await cargarMunicipios(municipio);
  };

  try {
    selC.innerHTML = opciones(await festivosApi.comunidades(), actual?.comunidad);
    if (selC.value) await cargarProvincias(actual?.provincia, actual?.municipio);
  } catch (error) {
    aviso(`No se pudo leer el servicio de festivos: ${mensajeError(error)}`, 'error');
  }
  selC.onchange = () => cargarProvincias().catch((e) => aviso(mensajeError(e), 'error'));
  selP.onchange = () => cargarMunicipios().catch((e) => aviso(mensajeError(e), 'error'));
  selM.onchange = listo;

  $('#guardar-loc', hoja).onclick = async () => {
    const localidad = {
      comunidad: selC.value, provincia: selP.value, municipio: selM.value,
      nombre: selM.selectedOptions[0].textContent
    };
    try {
      await api.guardarAjustes({ localidad });
      await sincronizar({ forzarLocalidad: true });
      cerrar();
      aviso('Festivos de tu localidad actualizados');
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#quitar-loc', hoja)?.addEventListener('click', async () => {
    await api.guardarAjustes({ localidad: null, festivosLocalidad: [], localidadGuardada: null });
    cerrar();
    mostrar(contenedor);
  });
}

