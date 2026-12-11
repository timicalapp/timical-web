// Ajustes: calendario, objetivos, días libres, festivos, Atajos, copias y cuenta.
import * as api from '../api.js';
import { supabase } from '../api.js';
import { SUPABASE_URL, SUPABASE_KEY, VERSION_WEB, ATAJO_FICHAR, ATAJO_HORAS } from '../config.js';
import { icono, iconoCirculo } from '../iconos.js';
import { medidas } from '../pantalla.js';
import { TIPOS_DIA_LIBRE } from '../calculos.js';
import { leerCopia, resumenCopia, restaurar, crearCopia, descargarJson } from '../copia.js';
import {
  $, $$, esc, aviso, abrirHoja, confirmar, isoDia, deIsoDia, sumarDias, hoyIso,
  diaCorto, fijarEstiloHoras, mensajeError
} from '../util.js';

/** Fila con icono de color, título, detalle y flechita (como Ajustes de iOS). */
function filaMenu(destino, nombreIcono, color, titulo, detalle) {
  return `<a class="fila enlace-fila con-icono" href="${destino}">${iconoCirculo(nombreIcono, color)}
    <span>${titulo}${detalle ? `<small class="secundario">${detalle}</small>` : ''}</span>
    <span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></a>`;
}

function fechaHora(iso) {
  if (!iso) return 'nunca';
  return new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

/** Agrupa días seguidos del mismo tipo en tramos "del 3 al 7". */
function agruparTramos(dias) {
  const tramos = [];
  for (const d of [...dias].sort((a, b) => (a.tipo + a.fecha).localeCompare(b.tipo + b.fecha))) {
    const ultimo = tramos[tramos.length - 1];
    if (ultimo && ultimo.tipo === d.tipo && isoDia(sumarDias(deIsoDia(ultimo.hasta), 1)) === d.fecha) {
      ultimo.hasta = d.fecha;
      ultimo.fechas.push(d.fecha);
    } else {
      tramos.push({ tipo: d.tipo, desde: d.fecha, hasta: d.fecha, fechas: [d.fecha] });
    }
  }
  return tramos.sort((a, b) => a.desde.localeCompare(b.desde));
}

function textoTramo(t) {
  return t.desde === t.hasta ? diaCorto(t.desde) + ` ${deIsoDia(t.desde).toLocaleDateString('es-ES', { month: 'short' })}`
    : `${deIsoDia(t.desde).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} – ${deIsoDia(t.hasta).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · ${t.fechas.length} días`;
}

export async function mostrar(contenedor) {
  const anio = new Date().getFullYear();
  const [ajustes, usuario, objetivos, libres, festivos, claveCreada] = await Promise.all([
    api.leerAjustes({ forzar: true }),
    api.usuarioActual(),
    api.objetivosDe(anio),
    api.diasLibresEntre(`${anio}-01-01`, `${anio + 1}-12-31`),
    api.festivosEntre(`${anio}-01-01`, `${anio + 1}-12-31`),
    api.hayClaveAtajo()
  ]);
  // Solo los puestos a mano: los del calendario de vacaciones se gestionan allí.
  const tramos = agruparTramos(libres.filter((d) => d.origen !== 'calendario'));

  contenedor.innerHTML = `
    <div class="pantalla">
      <header class="cabecera"><h1>Ajustes</h1></header>

      <div class="grupo">
        ${filaMenu('#/calendarios', 'calendario', '#ff3b30', 'Calendarios',
          ajustes.calendarioError || ajustes.vacacionesError || ajustes.festivosError || ajustes.localidadError
            ? '<span class="negativo">Hay un calendario que no se puede leer</span>'
            : `Actualizados ${fechaHora(ajustes.ultimaSincronizacion)}`)}
        ${filaMenu('#/horas', 'reloj', '#5856d6', 'Horas oficiales', 'Horas por código de pago frente a lo fichado')}
        ${filaMenu('#/planificador', 'sol', '#007aff', 'Planificador de vacaciones', 'Elige tus semanas y lleva la cuenta')}
        ${filaMenu('#/revisar', 'revisar', '#34a853', 'Revisar turnos', 'Descansos, turnos cortos, días libres y horas')}
        ${filaMenu('#/jornada', 'reloj', '#5856d6', 'Jornada y normas', '')}
      </div>

      <h2 class="titulo-grupo">Objetivos de ${anio}</h2>
      <form id="form-objetivos">
        <div class="grupo formulario">
          ${[
            ['horas_anuales', 'Horas al año', 'any'],
            ['objetivo_festivos', 'Festivos a trabajar', '1'],
            ['objetivo_dias_vacaciones', 'Días de vacaciones', '1'],
            ['objetivo_fines_de_semana', 'Fines de semana libres', '1'],
            ['objetivo_compensacion_festivos', 'Compensación de festivos', '1'],
            ['objetivo_cierre_especial', 'Cierre especial', '1']
          ].map(([campo, texto, paso]) => `
            <label class="fila"><span>${texto}</span>
              <input type="number" inputmode="decimal" name="${campo}" value="${objetivos[campo]}" step="${paso}" min="0" class="numero"></label>`).join('')}
        </div>
        <button class="boton ancho" type="submit">Guardar objetivos</button>
      </form>

      <h2 class="titulo-grupo fila-titulo"><span>Días libres</span><span class="acciones-titulo"><a class="enlace" href="#/vacaciones">Importar PDF</a><button class="enlace" id="anadir-libres">Añadir</button></span></h2>
      <div class="grupo">
        ${tramos.length ? tramos.map((t, i) => `
          <div class="fila"><span>${esc(TIPOS_DIA_LIBRE[t.tipo])}<small class="secundario">${esc(textoTramo(t))}</small></span>
            <button class="enlace peligro" data-borrar-tramo="${i}">Quitar</button></div>`).join('')
          : '<div class="fila"><span class="secundario">Ninguno este año ni el que viene</span></div>'}
      </div>

      <h2 class="titulo-grupo fila-titulo"><span>Festivos puestos a mano</span><button class="enlace" id="anadir-festivo">Añadir</button></h2>
      <div class="grupo">
        ${festivos.length ? festivos.map((f) => `
          <div class="fila"><span>${esc(f.titulo || 'Festivo')}<small class="secundario">${esc(diaCorto(f.fecha))} ${deIsoDia(f.fecha).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}${f.eliminado ? ' · no es festivo para mí' : ''}</small></span>
            <button class="enlace peligro" data-borrar-festivo="${f.id}">Quitar</button></div>`).join('')
          : '<div class="fila"><span class="secundario">Ninguno puesto a mano</span></div>'}
      </div>
      <p class="pie">Un fichaje en un día festivo se marca como Festivo automáticamente.</p>

      <h2 class="titulo-grupo">Formato de las horas</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Mostrar</span>
          <select id="formato">
            <option value="horasMinutos" ${ajustes.formato !== 'decimal' ? 'selected' : ''}>Horas y minutos (7h 30min)</option>
            <option value="decimal" ${ajustes.formato === 'decimal' ? 'selected' : ''}>Decimal (7,50 h)</option>
          </select></label>
      </div>

      <h2 class="titulo-grupo">Fichar con Atajos, Siri o el botón de Acción</h2>
      <div class="grupo">
        <div class="fila"><span>Clave personal</span><span class="valor">${claveCreada ? `creada el ${fechaHora(claveCreada)}` : 'sin crear'}</span></div>
      </div>
      <button class="boton ancho" id="crear-clave">${claveCreada ? 'Crear una clave nueva' : 'Crear clave para Atajos'}</button>
      ${claveCreada ? '<button class="boton peligro ancho" id="borrar-clave">Desactivar la clave</button>' : ''}

      <h2 class="titulo-grupo">Copia de seguridad</h2>
      <div class="grupo">
        <label class="fila enlace-fila"><span>Importar copia de la app de iPhone</span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span>
          <input type="file" id="importar" accept=".json,application/json" hidden></label>
        <button class="fila enlace-fila" id="exportar"><span>Exportar copia</span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>
      </div>
      <p class="pie">La copia usa el mismo formato que la app de iPhone: se puede pasar de una a otra en los dos sentidos.</p>

      <h2 class="titulo-grupo">Cuenta</h2>
      <div class="grupo">
        <div class="fila"><span>Correo</span><span class="valor">${esc(usuario?.email || '')}</span></div>
        <button class="fila enlace-fila peligro" id="salir"><span>Cerrar sesión</span></button>
      </div>
      <div class="grupo">
        <button class="fila enlace-fila" id="diagnostico"><span>Diagnóstico de pantalla<small class="secundario">Medidas de este dispositivo, por si algo se ve mal</small></span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>
      </div>
      <p class="pie centrado">TimiCal Web ${VERSION_WEB}</p>
    </div>`;

  // Objetivos
  $('#form-objetivos', contenedor).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const fila = { anio };
    for (const [k, v] of datos) fila[k] = k === 'horas_anuales' ? Number(v) : Math.round(Number(v));
    try {
      await api.guardarObjetivos(fila);
      aviso('Objetivos guardados');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };

  // Días libres
  $('#anadir-libres', contenedor).onclick = () => anadirLibres(contenedor);
  for (const b of $$('[data-borrar-tramo]', contenedor)) {
    b.onclick = async () => {
      const t = tramos[Number(b.dataset.borrarTramo)];
      if (!confirmar(`¿Quitar ${t.fechas.length} ${t.fechas.length === 1 ? 'día' : 'días'} de ${TIPOS_DIA_LIBRE[t.tipo].toLowerCase()}?`)) return;
      try {
        for (const f of t.fechas) await api.borrarDiaLibre(f, t.tipo);
        mostrar(contenedor);
      } catch (error) {
        aviso(mensajeError(error), 'error');
      }
    };
  }

  // Festivos
  $('#anadir-festivo', contenedor).onclick = () => anadirFestivo(contenedor);
  for (const b of $$('[data-borrar-festivo]', contenedor)) {
    b.onclick = async () => {
      try {
        await api.borrarFestivo(b.dataset.borrarFestivo);
        mostrar(contenedor);
      } catch (error) {
        aviso(mensajeError(error), 'error');
      }
    };
  }

  // Formato
  $('#formato', contenedor).onchange = async (e) => {
    await api.guardarAjustes({ formato: e.target.value });
    fijarEstiloHoras(e.target.value);
    aviso('Formato cambiado');
  };

  // Atajos
  $('#crear-clave', contenedor).onclick = async () => {
    if (claveCreada && !confirmar('La clave anterior dejará de funcionar en tus atajos. ¿Crear una nueva?')) return;
    try {
      const clave = await api.crearClaveAtajo();
      mostrarInstruccionesAtajo(clave);
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#borrar-clave', contenedor)?.addEventListener('click', async () => {
    if (!confirmar('Tus atajos dejarán de poder fichar. ¿Desactivar la clave?')) return;
    await api.borrarClaveAtajo();
    mostrar(contenedor);
  });

  // Copias
  $('#importar', contenedor).onchange = (e) => importar(e.target.files?.[0], contenedor);
  $('#exportar', contenedor).onclick = async () => {
    try {
      const copia = await crearCopia();
      descargarJson(copia, `Fichajes-copia-web-${hoyIso()}.json`);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };

  $('#diagnostico', contenedor).onclick = mostrarDiagnostico;

  $('#salir', contenedor).onclick = async () => {
    if (!confirmar('¿Cerrar sesión?')) return;
    await supabase.auth.signOut();
  };
}

function mostrarDiagnostico() {
  const m = medidas();
  const sonda = document.createElement('div');
  sonda.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(sonda);
  const cs = getComputedStyle(sonda);
  const zonas = ['Top', 'Bottom', 'Left', 'Right'].map((l) => parseFloat(cs[`padding${l}`]) || 0);
  sonda.remove();
  const ios = (navigator.userAgent.match(/OS (\d+)_(\d+)/) || []).slice(1).join('.') || '—';
  const filas = [
    ['Abierta como app', m.independiente ? 'Sí' : 'No (navegador)'],
    ['Ventana', `${m.anchoVentana} × ${m.ventana}`],
    ['Zona visible', String(m.visible)],
    ['Pantalla', `${m.anchoPantalla} × ${m.altoPantalla}`],
    ['Diferencia', `${m.altoPantalla - m.ventana}`],
    ['Márgenes seguros (arriba, abajo)', `${zonas[0]} · ${zonas[1]}`],
    ['Alto de la app', String(document.body.clientHeight)],
    ['Escala', String(window.devicePixelRatio)],
    ['iOS', ios],
    ['Versión web', VERSION_WEB]
  ];
  abrirHoja('Diagnóstico', `
    <div class="grupo">${filas.map(([k, v]) => `<div class="fila"><span>${k}</span><span class="valor">${esc(v)}</span></div>`).join('')}</div>
    <p class="pie">Si algo se ve mal, haz una captura de esta pantalla y mándamela junto con la del fallo.</p>`);
}

function anadirLibres(contenedor) {
  const hoy = hoyIso();
  const { hoja, cerrar } = abrirHoja('Días libres', `
    <form id="form-libres">
      <div class="grupo formulario">
        <label class="fila"><span>Tipo</span>
          <select name="tipo">${Object.entries(TIPOS_DIA_LIBRE).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
        <label class="fila"><span>Desde</span><input type="date" name="desde" value="${hoy}" required></label>
        <label class="fila"><span>Hasta</span><input type="date" name="hasta" value="${hoy}" required></label>
      </div>
      <p class="pie">Se añaden todos los días del intervalo, ambos incluidos.</p>
      <button class="boton principal ancho" type="submit">Añadir</button>
    </form>`);
  $('input[name=desde]', hoja).onchange = (e) => {
    const hasta = $('input[name=hasta]', hoja);
    if (hasta.value < e.target.value) hasta.value = e.target.value;
  };
  $('#form-libres', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const tipo = String(datos.get('tipo'));
    let dia = deIsoDia(String(datos.get('desde')));
    const fin = deIsoDia(String(datos.get('hasta')));
    if (fin < dia) { aviso('La fecha final es anterior a la inicial.', 'error'); return; }
    const filas = [];
    while (dia <= fin && filas.length < 400) {
      filas.push({ fecha: isoDia(dia), tipo });
      dia = sumarDias(dia, 1);
    }
    try {
      await api.anadirDiasLibres(filas);
      cerrar();
      aviso(`${filas.length} ${filas.length === 1 ? 'día añadido' : 'días añadidos'}`);
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

function anadirFestivo(contenedor) {
  const { hoja, cerrar } = abrirHoja('Festivo', `
    <form id="form-festivo">
      <div class="grupo formulario">
        <label class="fila"><span>Día</span><input type="date" name="fecha" value="${hoyIso()}" required></label>
        <label class="fila"><span>Nombre</span><input type="text" name="titulo" placeholder="Fiesta local"></label>
        <label class="fila"><span>No es festivo para mí</span><input type="checkbox" name="eliminado" class="interruptor"></label>
      </div>
      <p class="pie">Marca «No es festivo para mí» para quitar un festivo que no te corresponde.</p>
      <button class="boton principal ancho" type="submit">Guardar</button>
    </form>`);
  $('#form-festivo', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    try {
      await api.guardarFestivo({
        fecha: String(datos.get('fecha')),
        titulo: String(datos.get('titulo') || '').trim(),
        eliminado: datos.get('eliminado') === 'on'
      });
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

function mostrarInstruccionesAtajo(clave) {
  const url = `${SUPABASE_URL}/rest/v1/rpc/fichar_con_token`;
  const fila = (titulo, valor) => `
    <div class="fila columna copiable"><span>${titulo}</span>
      <code>${esc(valor)}</code>
      <button class="enlace" type="button" data-copiar="${esc(valor)}">Copiar</button></div>`;
  const instalar = (enlace, nombre, detalle) => enlace ? `
    <button class="boton principal ancho" type="button" data-instalar="${esc(enlace)}">${icono('descargar')}Copiar clave e instalar «${nombre}»</button>
    <p class="pie">${detalle}</p>` : '';
  const hayEnlaces = ATAJO_FICHAR || ATAJO_HORAS;
  const { hoja } = abrirHoja('Clave para Atajos', `
    <p class="pie">Guarda esta clave en tus atajos ahora: <strong>no se volverá a mostrar</strong>. Si la pierdes, crea otra.</p>
    <div class="grupo">${fila('Clave', clave)}</div>
    ${hayEnlaces ? `<p class="pie">Al instalar, Atajos te pide la clave: ya la tendrás copiada, solo hay que pegarla.</p>` : ''}
    ${instalar(ATAJO_FICHAR, 'Fichar', 'Ficha la entrada o la salida. Puedes ponerlo en el botón de Acción o pedírselo a Siri.')}
    ${instalar(ATAJO_HORAS, 'Horas', 'Se lanza desde Safari (Compartir) con la ventana de Totales abierta y guarda las horas del mes en Horas oficiales.')}
    ${hayEnlaces ? '<details class="a-mano"><summary>Montar el atajo a mano</summary>' : '<h3>Cómo montar el atajo</h3>'}
    <div class="grupo">
      ${fila('URL', url)}
      ${fila('apikey', SUPABASE_KEY)}
    </div>
    <ol class="pasos">
      <li>Atajos → <strong>+</strong> → añade la acción <strong>Obtener contenido de URL</strong> y pega la <em>URL</em>.</li>
      <li>Toca la flecha de la acción: <strong>Método</strong> POST.</li>
      <li><strong>Encabezados</strong>: añade <code>apikey</code> con el valor de <em>apikey</em>, y <code>Content-Type</code> con <code>application/json</code>.</li>
      <li><strong>Cuerpo de la solicitud</strong>: JSON. Añade un campo de texto <code>p_token</code> con la <em>Clave</em>.</li>
      <li>Añade <strong>Obtener valor del diccionario</strong> con la clave <code>mensaje</code>.</li>
      <li>Añade <strong>Mostrar notificación</strong> con ese valor. Llámalo «Fichar» y asígnalo al botón de Acción si quieres.</li>
    </ol>${hayEnlaces ? '</details>' : ''}`);
  for (const b of $$('[data-instalar]', hoja)) {
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(clave); aviso('Clave copiada'); } catch { /* se pega a mano */ }
      setTimeout(() => { window.location.href = b.dataset.instalar; }, 400);
    };
  }
  for (const b of $$('[data-copiar]', hoja)) {
    b.onclick = async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copiar);
        aviso('Copiado');
      } catch {
        aviso('No se pudo copiar: mantén pulsado el texto.', 'error');
      }
    };
  }
}

async function importar(archivo, contenedor) {
  if (!archivo) return;
  try {
    const copia = leerCopia(await archivo.text());
    const r = resumenCopia(copia);
    const fecha = r.creada ? r.creada.toLocaleString('es-ES') : 'fecha desconocida';
    if (!confirmar(`Copia del ${fecha}\n\n${r.fichajes} fichajes · ${r.jornadas} turnos · ${r.diasLibres} días libres · ${r.festivos} festivos · ${r.horas} registros de horas\n\nSe SUSTITUIRÁN todos los datos de la web por los de la copia. ¿Seguir?`)) return;
    const { hoja } = abrirHoja('Importando', '<p class="pie" id="progreso">Empezando…</p>');
    await restaurar(copia, (texto) => { $('#progreso', hoja).textContent = texto; });
    hoja.closest('.hoja-fondo').remove();
    aviso('Copia importada');
    await api.leerAjustes({ forzar: true }).then((a) => fijarEstiloHoras(a.formato));
    mostrar(contenedor);
  } catch (error) {
    document.querySelector('.hoja-fondo')?.remove();
    aviso(mensajeError(error), 'error');
  }
}
