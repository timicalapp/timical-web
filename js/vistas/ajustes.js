// Ajustes: calendario, objetivos, días libres, festivos, Atajos, copias y cuenta.
import * as api from '../api.js';
import { supabase } from '../api.js';
import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';
import { VERSION_WEB, ATAJO_FICHAR, ATAJO_HORAS } from '../info.js';
import { icono, iconoCirculo } from '../iconos.js';
import { medidas } from '../pantalla.js';
import { apariencia, cambiar as cambiarApariencia } from '../apariencia.js';
import { pendientes } from '../cola.js';
import { TIPOS_DIA_LIBRE } from '../calculos.js';
import { scriptWidget } from '../widget.js';
import { leerCopia, resumenCopia, restaurar, exportarCopia, estaCifrada, descifrar } from '../copia.js';
import {
  $, $$, esc, aviso, abrirHoja, confirmar, isoDia, deIsoDia, sumarDias, hoyIso,
  diaCorto, fijarEstiloHoras, mensajeError, ocupado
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

// Ajustes es un índice; cada apartado se abre en su propia pantalla
// (#/ajustes?s=nombre) para no tener una sola página interminable.
const APARTADOS = {
  objetivos: 'Objetivos anuales',
  libres: 'Días libres y festivos',
  apariencia: 'Apariencia y formato',
  atajos: 'Atajos',
  copias: 'Copias y datos',
  cuenta: 'Cuenta'
};

function apartadoActual() {
  const s = new URLSearchParams(location.hash.split('?')[1] || '').get('s');
  return APARTADOS[s] ? s : null;
}

export async function mostrar(contenedor) {
  const anio = new Date().getFullYear();
  const apartado = apartadoActual();
  // Los objetivos se guardan por año: se puede preparar el siguiente.
  const anioObjetivos = location.hash.includes(`a=${anio + 1}`) ? anio + 1 : anio;
  const [ajustes, usuario, objetivos, libres, festivos, fichaClave] = await Promise.all([
    api.leerAjustes({ forzar: true }),
    api.usuarioActual(),
    api.objetivosDe(anioObjetivos),
    api.diasLibresEntre(`${anio}-01-01`, `${anio + 1}-12-31`),
    api.festivosEntre(`${anio}-01-01`, `${anio + 1}-12-31`),
    api.claveAtajo().catch(() => null)
  ]);
  const claveCreada = fichaClave?.creado ?? null;
  // Los del calendario de vacaciones van aparte y marcados: se gestionan en el
  // calendario, así que solo se pueden quitar aquí si ya no hay dirección.
  const delCalendario = (d) => d.origen === 'calendario';
  const tramos = [
    ...agruparTramos(libres.filter((d) => !delCalendario(d))),
    ...agruparTramos(libres.filter(delCalendario)).map((t) => ({ ...t, calendario: true, fijo: !!ajustes.icsUrlVacaciones }))
  ].sort((a, b) => a.desde.localeCompare(b.desde));

  const errorCalendario = ajustes.calendarioError || ajustes.vacacionesError || ajustes.festivosError || ajustes.localidadError;
  const nLibres = libres.filter((d) => d.fecha.startsWith(String(anio))).length;
  const nombreTema = { claro: 'Claro', oscuro: 'Oscuro', auto: 'Automático' }[apariencia().tema] ?? '';

  const indice = () => `
      <header class="cabecera"><h1>Ajustes</h1></header>
      <div class="dos-columnas">
      <div>
      <h2 class="titulo-grupo">Mi trabajo</h2>
      <div class="grupo">
        ${filaMenu('#/calendarios', 'calendario', '#ff3b30', 'Calendarios',
          errorCalendario ? '<span class="negativo">Hay un calendario que no se puede leer</span>' : `Actualizados ${fechaHora(ajustes.ultimaSincronizacion)}`)}
        ${filaMenu('#/jornada', 'reloj', '#5856d6', 'Jornada, descansos y normas', '')}
        ${filaMenu('#/ajustes?s=objetivos', 'correcto', '#34a853', 'Objetivos anuales', `${Number(objetivos.horas_anuales).toLocaleString('es-ES')} h en ${anio}`)}
        ${filaMenu('#/ajustes?s=libres', 'cama', '#007aff', 'Días libres y festivos', `${nLibres} ${nLibres === 1 ? 'día libre' : 'días libres'} en ${anio}`)}
      </div>

      <h2 class="titulo-grupo">Herramientas</h2>
      <div class="grupo">
        ${filaMenu('#/horas', 'grafico', '#5856d6', 'Horas oficiales', 'Frente a lo fichado')}
        ${filaMenu('#/planificador', 'sol', '#007aff', 'Planificador de vacaciones', 'Elige tus semanas')}
        ${filaMenu('#/revisar', 'revisar', '#34a853', 'Revisar turnos', 'Descansos, turnos cortos y horas')}
      </div>
      </div>
      <div>
      <h2 class="titulo-grupo">La app</h2>
      <div class="grupo">
        ${filaMenu('#/ajustes?s=apariencia', 'paleta', '#ff9500', 'Apariencia y formato', nombreTema)}
        ${filaMenu('#/colores', 'sol', '#ff2d55', 'Colores del calendario', 'Los del Listado')}
        ${filaMenu('#/ajustes?s=atajos', 'enlace', '#5856d6', 'Atajos', claveCreada ? 'Clave creada' : 'Sin clave')}
        ${filaMenu('#/ajustes?s=copias', 'descargar', '#007aff', 'Copias y datos', ajustes.ultimaCopia ? `Última copia: ${fechaHora(ajustes.ultimaCopia)}` : 'Importar, exportar y borrar')}
      </div>
      <div class="grupo">
        ${filaMenu('#/ajustes?s=cuenta', 'persona', '#8e8e93', 'Cuenta', esc(usuario?.email || ''))}
      </div>
      <p class="pie centrado">TimiCal Web ${VERSION_WEB}</p>
      </div>
      </div>`;

  const paginas = {
    objetivos: () => `
      <div class="segmentos" role="radiogroup" aria-label="Año">
        ${[anio, anio + 1].map((x) => `<button type="button" role="radio" data-anio="${x}" aria-checked="${x === anioObjetivos}" class="${x === anioObjetivos ? 'activo' : ''}">${x}</button>`).join('')}
      </div>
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
      <p class="pie">Se usan en el Resumen y en el Planificador. Un año nuevo empieza con los del anterior hasta que los cambies.</p>

      <h2 class="titulo-grupo">Cierres especiales</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Cuentan como horas trabajadas</span>
          <input type="checkbox" class="interruptor" id="cierres-cuentan" ${ajustes.cierresCuentan === true ? 'checked' : ''}></label>
      </div>
      <p class="pie">Cada día suma tu jornada semanal entre 5 (con 30 h, 6 h) a las horas del año. Actívalo cuando tu empresa lo confirme.</p>`,
    libres: () => `
      <h2 class="titulo-grupo fila-titulo"><span>Días libres</span><span class="acciones-titulo"><a class="enlace" href="#/vacaciones">Importar PDF</a><button class="enlace" id="anadir-libres">Añadir</button></span></h2>
      <div class="grupo">
        ${tramos.length ? tramos.map((t, i) => `
          <div class="fila"><span>${esc(TIPOS_DIA_LIBRE[t.tipo])}<small class="secundario">${esc(textoTramo(t))}${t.calendario ? ' · del calendario' : ''}</small></span>
            ${t.fijo ? '' : `<button class="enlace peligro" data-borrar-tramo="${i}">Quitar</button>`}</div>`).join('')
          : '<div class="fila"><span class="secundario">Ninguno este año ni el que viene</span></div>'}
      </div>

      <h2 class="titulo-grupo fila-titulo"><span>Festivos puestos a mano</span><button class="enlace" id="anadir-festivo">Añadir</button></h2>
      <div class="grupo">
        ${festivos.length ? festivos.map((f) => `
          <div class="fila"><span>${esc(f.titulo || 'Festivo')}<small class="secundario">${esc(diaCorto(f.fecha))} ${deIsoDia(f.fecha).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' })}${f.eliminado ? ' · no es festivo para mí' : ''}</small></span>
            <button class="enlace peligro" data-borrar-festivo="${f.id}">Quitar</button></div>`).join('')
          : '<div class="fila"><span class="secundario">Ninguno puesto a mano</span></div>'}
      </div>
      <p class="pie">Un fichaje en un día festivo se marca como Festivo automáticamente.</p>`,
    apariencia: () => `
      ${seccionApariencia()}
      <h2 class="titulo-grupo">Formato de las horas</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Mostrar</span>
          <select id="formato">
            <option value="horasMinutos" ${ajustes.formato !== 'decimal' ? 'selected' : ''}>Horas y minutos (7h 30min)</option>
            <option value="decimal" ${ajustes.formato === 'decimal' ? 'selected' : ''}>Decimal (7,50 h)</option>
          </select></label>
      </div>`,
    atajos: () => `
            <div class="grupo">
        <div class="fila"><span>Clave personal</span><span class="valor">${claveCreada ? `creada el ${fechaHora(claveCreada)}` : 'sin crear'}</span></div>
        ${claveCreada ? `<button class="fila enlace-fila" id="ver-clave"><span class="acento">Ver clave e instrucciones</span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>` : ''}
      </div>
      <p class="pie">Una sola clave para los dos atajos: «Fichar» (también con Siri o el botón de Acción) y «Horas», que guarda las horas oficiales desde Safari.</p>
      <button class="boton ancho" id="crear-clave">${claveCreada ? 'Crear una clave nueva' : 'Crear clave para Atajos'}</button>
      ${claveCreada ? '<button class="boton peligro ancho" id="borrar-clave">Desactivar la clave</button>' : ''}

      <h2 class="titulo-grupo">Widget de Scriptable</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Permitir que lea tus datos<small class="secundario">Con tu clave personal, solo lectura</small></span>
          <input type="checkbox" class="interruptor" id="widget" ${ajustes.widget === true ? 'checked' : ''} ${claveCreada ? '' : 'disabled'}></label>
        <button class="fila enlace-fila" id="copiar-widget" type="button" ${fichaClave?.clave ? '' : 'disabled'}><span class="acento">Copiar el script</span></button>
      </div>
      <p class="pie">Activa el interruptor, copia el script y pégalo en un script nuevo de Scriptable llamado TimiCal. Después añade un widget de Scriptable y elige ese script. Desde el widget puedes abrir TimiCal y, en el mediano, fichar. Las opciones están al principio del script.${fichaClave?.clave ? '' : ' Antes, crea una clave nueva aquí arriba.'}</p>`,
    copias: () => `
      <h2 class="titulo-grupo">Copia de seguridad</h2>
      <div class="grupo">
        <label class="fila enlace-fila"><span>Importar copia<small class="secundario">De esta web, de la app de iPhone o de las automáticas</small></span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span>
          <input type="file" id="importar" accept=".json,.timical,application/json,application/octet-stream" hidden></label>
        <button class="fila enlace-fila" id="exportar"><span>Exportar copia</span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>
        <a class="fila enlace-fila" href="#/datos"><span>Gestionar datos<small class="secundario">Borrar un mes o la última importación, importar fichajes desde CSV</small></span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></a>
      </div>
      <p class="pie">${ajustes.ultimaCopia ? `Última copia exportada: ${fechaHora(ajustes.ultimaCopia)}. ` : ''}Usa el mismo formato que la app de iPhone: se puede pasar de una a otra en los dos sentidos.</p>

      <h2 class="titulo-grupo">Copias automáticas</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Copias con el atajo<small class="secundario">Permite que tu clave de Atajos descargue tus datos</small></span>
          <input type="checkbox" class="interruptor" id="copia-atajo" ${ajustes.copiaAtajo === true ? 'checked' : ''} ${claveCreada ? '' : 'disabled'}></label>
        <button class="fila enlace-fila" id="ver-copia-atajo" type="button"><span class="acento">Cómo montar el atajo semanal</span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>
        <button class="fila enlace-fila" id="ver-copia-github" type="button"><span class="acento">Copia semanal en GitHub</span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>
      </div>
      <p class="pie">${claveCreada ? 'El atajo guarda una copia en iCloud Drive cada semana, sin hacer nada.' : 'Para usar el atajo, crea antes la clave para Atajos, aquí arriba.'} La de GitHub se hace sola los lunes.</p>`,
    cuenta: () => `
      <div class="grupo">
        ${filaMenu('#/bienvenida', 'info', '#8e8e93', 'Primeros pasos', 'Lo que conviene configurar al empezar')}
      </div>
      <div class="grupo">
        <div class="fila"><span>Correo</span><span class="valor">${esc(usuario?.email || '')}</span></div>
        <button class="fila enlace-fila peligro" id="salir"><span>Cerrar sesión</span></button>
      </div>
      <div class="grupo">
        <button class="fila enlace-fila" id="diagnostico"><span>Diagnóstico de pantalla<small class="secundario">Medidas de este dispositivo, por si algo se ve mal</small></span><span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span></button>
      </div>`
  };

  contenedor.innerHTML = apartado ? `
    <div class="pantalla vista-ajustes">
      <div class="barra-nav"><a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a></div>
      <h1>${APARTADOS[apartado]}</h1>
      ${paginas[apartado]()}
    </div>` : `
    <div class="pantalla ancha vista-ajustes">${indice()}
    </div>`;

  // Cada apartado solo tiene sus botones: los que no están se ignoran.
  const el = (selector) => $(selector, contenedor) ?? {};
  if (apartado === 'apariencia') enlazarApariencia(contenedor);

  // Objetivos
  for (const b of $$('[data-anio]', contenedor)) {
    b.onclick = () => location.replace(`#/ajustes?s=objetivos&a=${b.dataset.anio}`);
  }
  el('#form-objetivos').onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const fila = { anio: anioObjetivos };
    for (const [k, v] of datos) fila[k] = k === 'horas_anuales' ? Number(v) : Math.round(Number(v));
    const libre = ocupado($('button[type=submit]', e.target));
    try {
      await api.guardarObjetivos(fila);
      aviso('Objetivos guardados');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    } finally {
      libre();
    }
  };

  el('#cierres-cuentan').onchange = async (e) => {
    const casilla = e.target;
    try {
      await api.guardarAjustes({ cierresCuentan: casilla.checked });
      ajustes.cierresCuentan = casilla.checked;
      aviso(casilla.checked ? 'Los cierres especiales ya cuentan' : 'Los cierres especiales no cuentan');
    } catch (error) {
      casilla.checked = !casilla.checked;
      aviso(mensajeError(error), 'error');
    }
  };

  // Días libres
  el('#anadir-libres').onclick = () => anadirLibres(contenedor);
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
  el('#anadir-festivo').onclick = () => anadirFestivo(contenedor);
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
  el('#formato').onchange = async (e) => {
    try {
      await api.guardarAjustes({ formato: e.target.value });
      fijarEstiloHoras(e.target.value);
      aviso('Formato cambiado');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };

  // Atajos
  el('#crear-clave').onclick = async () => {
    if (claveCreada && !confirmar('La clave anterior dejará de funcionar en tus atajos. ¿Crear una nueva?')) return;
    try {
      const clave = await api.crearClaveAtajo();
      mostrarInstruccionesAtajo(clave, { nueva: true });
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#ver-clave', contenedor)?.addEventListener('click', () => mostrarInstruccionesAtajo(fichaClave?.clave ?? null));
  $('#borrar-clave', contenedor)?.addEventListener('click', async () => {
    if (!confirmar('Tus atajos dejarán de poder fichar y guardar horas. ¿Desactivar la clave?')) return;
    await api.borrarClaveAtajo();
    mostrar(contenedor);
  });

  // Copias
  el('#importar').onchange = (e) => importarCopia(e.target.files?.[0], () => mostrar(contenedor));
  el('#exportar').onclick = async () => {
    try {
      await exportarCopia();
      aviso('Copia exportada');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };

  el('#widget').onchange = async (e) => {
    const casilla = e.target;
    try {
      await api.guardarAjustes({ widget: casilla.checked });
      ajustes.widget = casilla.checked;
      aviso(casilla.checked ? 'El widget ya puede leer tus datos' : 'El widget ya no puede leer nada');
    } catch (error) {
      casilla.checked = !casilla.checked;
      aviso(mensajeError(error), 'error');
    }
  };
  el('#copiar-widget').onclick = async () => {
    try {
      await navigator.clipboard.writeText(scriptWidget({ url: SUPABASE_URL, apikey: SUPABASE_KEY, clave: fichaClave.clave, web: location.origin + location.pathname.replace(/index\.html$/, '') }));
      aviso('Script copiado');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  el('#copia-atajo').onchange = async (e) => {
    const activar = e.target.checked;
    try {
      await api.guardarAjustes({ copiaAtajo: activar });
      aviso(activar ? 'Copias con el atajo activadas' : 'El atajo ya no puede descargar tus datos');
    } catch (error) {
      e.target.checked = !activar;
      aviso(mensajeError(error), 'error');
    }
  };
  el('#ver-copia-atajo').onclick = () => instruccionesCopiaAtajo(fichaClave?.clave ?? null);
  el('#ver-copia-github').onclick = instruccionesCopiaGithub;

  el('#diagnostico').onclick = mostrarDiagnostico;

  el('#salir').onclick = async () => {
    const n = pendientes(usuario?.id).length;
    if (!confirmar(n ? `Hay ${n === 1 ? 'un fichaje' : `${n} fichajes`} sin enviar: se enviará${n === 1 ? '' : 'n'} cuando vuelvas a entrar en este dispositivo. ¿Cerrar sesión?` : '¿Cerrar sesión?')) return;
    await supabase.auth.signOut();
  };
}

// ---------------------------------------------------------------------
// Apariencia
// ---------------------------------------------------------------------

function seccionApariencia() {
  const a = apariencia();
  const opcion = (grupo, valor, nombre, detalle) => `
    <label class="opcion-estilo"><input type="radio" name="${grupo}" value="${valor}" ${a[grupo] === valor ? 'checked' : ''}>
      <span class="muestra-estilo ${valor}" aria-hidden="true"><i></i><i></i><b></b></span>
      <span class="nombre-estilo">${nombre}<small class="secundario">${detalle}</small></span></label>`;
  return `
      <h2 class="titulo-grupo">Apariencia</h2>
      <div class="grupo formulario" id="apariencia">
        <div class="fila columna"><span id="rotulo-estilo">Estilo visual</span>
          <div class="opciones-estilo" role="radiogroup" aria-labelledby="rotulo-estilo">
            ${opcion('estilo', 'cristal', 'Liquid Glass', 'Translúcido')}
            ${opcion('estilo', 'normal', 'Normal', 'Limpio y ligero')}
          </div></div>
        <div class="fila columna"><span id="rotulo-tema">Tema</span>
          <div class="segmentos tres" role="radiogroup" aria-labelledby="rotulo-tema">
            ${[['claro', 'Claro'], ['oscuro', 'Oscuro'], ['auto', 'Automático']].map(([v, n]) => `<button type="button" role="radio" data-tema-elegido="${v}" aria-checked="${a.tema === v}" class="${a.tema === v ? 'activo' : ''}">${n}</button>`).join('')}
          </div></div>
        <label class="fila"><span>Contraer barra de navegación al desplazarse<small class="secundario">En móvil y iPad: se encoge al bajar y vuelve al subir</small></span>
          <input type="checkbox" class="interruptor" id="contraer" ${a.contraer ? 'checked' : ''}></label>
      </div>
      <p class="pie">Se aplica al momento y se guarda en tu cuenta para todos tus dispositivos. Automático sigue el modo claro u oscuro del sistema.</p>`;
}

function enlazarApariencia(contenedor) {
  const guardar = async (cambio) => {
    try {
      await cambiarApariencia(cambio);
      aviso('Apariencia guardada');
    } catch (error) {
      aviso(`Aplicado en este dispositivo. Se guardará en tu cuenta la próxima vez que abras la app. ${mensajeError(error)}`, 'espera');
    }
  };
  for (const r of $$('input[name=estilo]', contenedor)) r.onchange = () => guardar({ estilo: r.value });
  for (const b of $$('[data-tema-elegido]', contenedor)) {
    b.onclick = () => {
      for (const x of $$('[data-tema-elegido]', contenedor)) {
        x.classList.toggle('activo', x === b);
        x.setAttribute('aria-checked', x === b);
      }
      guardar({ tema: b.dataset.temaElegido });
    };
  }
  $('#contraer', contenedor).onchange = (e) => guardar({ contraer: e.target.checked });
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
    ['Versión web', VERSION_WEB],
    ['Base de datos', SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0]]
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

/** Texto de ejemplo de la acción Texto en los atajos que se comparten. */
const HUECO = 'PEGA AQUÍ TU CONFIGURACIÓN';

/** Prompt para leer la captura de Totales con Apple Intelligence (MES = variable del atajo). */
const PROMPT_CAPTURA = `Analiza la imagen de una tarjeta de horas de trabajo (la ventana de Totales).

Las horas son del mes: MES

Devuelve SOLO filas de datos, una por código de pago, con este formato exacto:
MES;Código de pago;Horas

Reglas:
- Separa las 3 columnas con punto y coma (;).
- Pon el mes en todas las filas tal cual aparece arriba.
- Copia cada código de pago exactamente como aparece, con sus guiones y espacios.
- Horas en decimal con coma (por ejemplo 34,05). Incluye también los códigos con 0,00.
- No incluyas «Totales», encabezados, explicaciones, tablas ni formato Markdown.

Ejemplo de salida:
noviembre 2026;Regular;34,05
noviembre 2026;Festivo trabajado;7,00`;

/**
 * La configuración de los atajos: dirección del proyecto, apikey y clave
 * separadas por «|». Así el mismo atajo sirve para cualquier copia de
 * TimiCal Web y al instalarlo solo hay que pegar un texto.
 */
const configuracionAtajos = (clave) => `${SUPABASE_URL}|${SUPABASE_KEY}|${clave}`;

function mostrarInstruccionesAtajo(clave, { nueva = false } = {}) {
  const config = clave ? configuracionAtajos(clave) : null;
  const fila = (titulo, valor) => `
    <div class="fila columna copiable"><span>${titulo}</span>
      <code>${esc(valor)}</code>
      <button class="enlace" type="button" data-copiar="${esc(valor)}">Copiar</button></div>`;
  const instalar = (enlace, nombre, detalle) => enlace && config ? `
    <button class="boton principal ancho" type="button" data-instalar="${esc(enlace)}">${icono('descargar')}Copiar configuración e instalar «${nombre}»</button>
    <p class="pie">${detalle}</p>` : '';
  const bloqueConfig = `
        <li>Acción <strong>Texto</strong> con tu configuración (o <code>${HUECO}</code> si lo vas a compartir).</li>
        <li>Acción <strong>Dividir texto</strong>: separador <em>Personalizado</em> <code>|</code>.</li>
        <li><strong>Obtener elemento de lista</strong> (de <em>Texto dividido</em>), <em>Elemento en el índice</em> 1 → <strong>Definir variable</strong> <code>Proyecto</code>.</li>
        <li>Igual con el índice 2 → variable <code>Apikey</code>, y con el índice 3 → variable <code>Clave</code>.</li>`;
  const peticion = (funcion, cuerpo) => `
        <li><strong>Obtener contenido de URL</strong>. URL: la variable <code>Proyecto</code> seguida de <code>/rest/v1/rpc/${funcion}</code>.</li>
        <li>Toca la flecha de la acción: <strong>Método</strong> POST.</li>
        <li><strong>Encabezados</strong>: <code>apikey</code> = variable <code>Apikey</code>, y <code>Content-Type</code> = <code>application/json</code>.</li>
        <li><strong>Cuerpo de la solicitud</strong>: JSON. ${cuerpo}</li>
        <li><strong>Obtener valor del diccionario</strong>: clave <code>mensaje</code>, del <em>Contenido de la URL</em>.</li>
        <li><strong>Mostrar notificación</strong> con el <em>Valor del diccionario</em>.</li>`;
  const { hoja } = abrirHoja('Atajos', `
    ${config ? `
      ${nueva ? '<p class="pie">Clave nueva creada. Si tenías atajos con la anterior, pega la configuración nueva en ellos.</p>' : ''}
      <div class="grupo">${fila('Configuración de tus atajos', config)}</div>
      <p class="pie">Es lo que piden los atajos al instalarlos: la dirección de tu base de datos, su apikey y tu clave, en un solo texto. Puedes volver a verla aquí cuando quieras. Es solo tuya: quien la tenga puede fichar y guardar horas en tu cuenta.</p>`
    : `<p class="pie naranja">Tu clave se creó antes de que la web pudiera guardarla, así que no se puede mostrar. Crea una nueva (botón «Crear una clave nueva») y a partir de entonces podrás verla aquí siempre.</p>`}
    ${instalar(ATAJO_FICHAR, 'Fichar', 'Ficha la entrada o la salida. Puedes ponerlo en el botón de Acción o pedírselo a Siri.')}
    ${instalar(ATAJO_HORAS, 'Códigos de pago', 'Lee una captura de la ventana de Totales con Apple Intelligence, te pregunta de qué mes son (propone el mes pasado) y guarda las horas en Horas oficiales.')}
    ${(ATAJO_FICHAR || ATAJO_HORAS) && config ? '<p class="pie">Al instalar, Atajos pide la configuración: ya la tendrás copiada, solo hay que pegarla.</p>' : ''}

    <details class="a-mano"><summary>Atajo «Fichar», paso a paso</summary>
      <ol class="pasos">
        <li>Atajos → <strong>+</strong>.</li>
        ${bloqueConfig}
        ${peticion('fichar_con_token', 'Un campo de tipo <em>Texto</em>: <code>p_token</code> = variable <code>Clave</code>.')}
        <li>Llámalo «Fichar». Si quieres, ponlo en el botón de Acción o en la pantalla de inicio.</li>
      </ol>
    </details>

    <details class="a-mano"><summary>Atajo «Horas», paso a paso</summary>
      <ol class="pasos">
        <li>Parte de tu atajo de Safari que lee los Totales: en sus detalles, <strong>Mostrar en hoja de compartir</strong> con entrada <em>Páginas web de Safari</em>, y como primera acción <strong>Ejecutar JavaScript en la página web</strong> (entrada: <em>Entrada del atajo</em>).</li>
        ${bloqueConfig}
        ${peticion('importar_horas_con_token', 'Dos campos de tipo <em>Texto</em>: <code>p_token</code> = variable <code>Clave</code>, y <code>p_datos</code> = <em>Resultado de JavaScript</em>.')}
        <li>Uso: en Safari, abre la ventana de Totales del mes → Compartir → «Horas». El mes lo saca de la página; si no puede, guarda el mes pasado.</li>
      </ol>
    </details>

    <details class="a-mano"><summary>Atajo «Horas» desde una captura (Apple Intelligence)</summary>
      <p class="pie">Para cuando tienes una captura de la ventana de Totales en lugar de la página abierta. Te pregunta de qué mes son las horas (propone el mes pasado), así que también sirve para subir un mes olvidado.</p>
      <ol class="pasos">
        <li>Atajos → <strong>+</strong>.</li>
        ${bloqueConfig}
        <li><strong>Seleccionar fotos</strong> (o recibe la imagen desde la hoja de compartir).</li>
        <li><strong>Ajustar fecha</strong>: <em>Fecha actual</em>, <em>Restar</em> 1 meses.</li>
        <li><strong>Pedir entrada</strong> de tipo <em>Fecha</em>. Pregunta: <code>¿De qué mes son las horas?</code>. Respuesta por defecto: <em>Fecha ajustada</em>. Vale cualquier día del mes.</li>
        <li><strong>Formatear fecha</strong> (de <em>Entrada proporcionada</em>), formato <em>Personalizado</em> <code>LLLL yyyy</code> → <strong>Definir variable</strong> <code>MesTexto</code>.</li>
        <li>Otra vez <strong>Formatear fecha</strong> de <em>Entrada proporcionada</em> con <code>M</code> → variable <code>Mes</code>, y con <code>yyyy</code> → variable <code>Año</code>.</li>
        <li><strong>Usar modelo</strong> (<em>Cloud</em> o <em>En el dispositivo</em>), con la foto y este prompt. Donde pone <code>MES</code>, inserta la variable <code>MesTexto</code>:</li>
      </ol>
      <div class="grupo">${fila('Prompt', PROMPT_CAPTURA)}</div>
      <ol class="pasos" start="12">
        ${peticion('importar_horas_con_token', 'Cuatro campos: <code>p_token</code> (Texto) = variable <code>Clave</code>, <code>p_datos</code> (Texto) = <em>Respuesta</em> del modelo, <code>p_mes</code> (Número) = variable <code>Mes</code> y <code>p_anio</code> (Número) = variable <code>Año</code>.')}
      </ol>
      <p class="pie">El mes que eliges manda sobre el que escriba el modelo. Si ese mes ya tenía horas, se sustituyen. Si quieres revisar lo leído antes de guardarlo, añade <strong>Mostrar alerta</strong> con la <em>Respuesta</em> antes de «Obtener contenido de URL».</p>
    </details>

    <details class="a-mano"><summary>Para compartir tus atajos con otras personas</summary>
      <ol class="pasos">
        <li>En la acción <strong>Texto</strong> deja exactamente <code>${HUECO}</code>, nunca tu configuración: la pregunta de instalación propone lo que haya escrito.</li>
        <li>Abre el atajo → ⓘ (abajo) → pestaña <strong>Configuración</strong> → <strong>Añadir pregunta</strong> → elige el campo de esa acción Texto.</li>
        <li>Pregunta: <code>Pega tu configuración de TimiCal (Ajustes → Atajos → Ver clave e instrucciones)</code>.</li>
        <li>Es la única pregunta: el resto del atajo es igual para todos, tenga cada uno su propia base de datos o no.</li>
        <li>Compartir → <strong>Copiar enlace de iCloud</strong>. Con ese enlace en <code>js/info.js</code> sale aquí el botón de instalar.</li>
      </ol>
    </details>`);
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
  for (const b of $$('[data-instalar]', hoja)) {
    b.onclick = async () => {
      try { await navigator.clipboard.writeText(config); aviso('Configuración copiada'); } catch { /* se pega a mano */ }
      setTimeout(() => { window.location.href = b.dataset.instalar; }, 400);
    };
  }
}

function instruccionesCopiaAtajo(clave) {
  const copiar = (titulo, valor) => `
    <div class="fila columna copiable"><span>${titulo}</span><code>${esc(valor)}</code>
      <button class="enlace" type="button" data-copiar="${esc(valor)}">Copiar</button></div>`;
  const { hoja } = abrirHoja('Copia con Atajos', `
    <p class="pie">Se monta una vez, en unos 5 minutos. Antes, activa «Copias con el atajo» en la pantalla anterior.</p>
    ${clave ? `<div class="grupo">
      ${copiar('1 · Dirección', `${SUPABASE_URL}/rest/v1/rpc/copia_con_token`)}
      ${copiar('2 · apikey', SUPABASE_KEY)}
      ${copiar('3 · Tu clave (p_token)', clave)}
    </div>
    <p class="pie">La clave es solo tuya: no compartas este atajo con nadie.</p>` : '<p class="pie naranja">No se puede mostrar tu clave. Crea una nueva en Ajustes → Atajos y vuelve aquí.</p>'}
    <h2 class="titulo-grupo">El atajo</h2>
    <ol class="pasos">
      <li>Atajos → <strong>+</strong> → llámalo «Copia TimiCal».</li>
      <li>Acción <strong>Obtener contenido de URL</strong>. Pega la <strong>dirección</strong> (1).</li>
      <li>Toca su flecha: <strong>Método</strong> POST. En <strong>Encabezados</strong>, añade <code>apikey</code> con el texto 2.</li>
      <li><strong>Cuerpo de la solicitud</strong>: JSON. Añade un campo de tipo Texto: <code>p_token</code> con el texto 3.</li>
      <li>Acción <strong>Formatear fecha</strong>: <em>Fecha actual</em>, formato <em>Personalizado</em> <code>yyyy-MM-dd</code>.</li>
      <li>Acción <strong>Definir nombre</strong>: a <em>Contenido de la URL</em>, ponle <code>TimiCal-</code> seguido de la <em>Fecha formateada</em> y <code>.json</code>.</li>
      <li>Acción <strong>Guardar archivo</strong>. Toca su flecha, desactiva <strong>Preguntar dónde guardar</strong> y elige una carpeta de iCloud Drive.</li>
      <li>Pulsa ▶ una vez y acepta los permisos. Tiene que aparecer el archivo en esa carpeta.</li>
    </ol>
    <h2 class="titulo-grupo">Que se haga solo</h2>
    <ol class="pasos">
      <li>Atajos → <strong>Automatización</strong> → <strong>+</strong> → <strong>Hora del día</strong>.</li>
      <li>Elige la hora, <strong>Semanalmente</strong> y un día.</li>
      <li>Marca <strong>Ejecutar inmediatamente</strong> y elige «Copia TimiCal».</li>
    </ol>
    <p class="pie">Para restaurarla: Ajustes → Importar copia, y elige el archivo.</p>`);
  for (const b of $$('[data-copiar]', hoja)) {
    b.onclick = () => navigator.clipboard.writeText(b.dataset.copiar).then(() => aviso('Copiado'), () => aviso('No se pudo copiar: mantén pulsado el texto.', 'error'));
  }
}

function instruccionesCopiaGithub() {
  abrirHoja('Copia en GitHub', `
    <p class="pie">Se hace sola cada lunes de madrugada y se guarda 90 días. Va cifrada con la <strong>contraseña de tu base de datos</strong> de Supabase: guárdala bien, porque sin ella no se puede abrir.</p>
    <h2 class="titulo-grupo">Para restaurarla</h2>
    <ol class="pasos">
      <li>En GitHub, abre tu repositorio → <strong>Actions</strong> → <strong>Copia de seguridad semanal</strong>.</li>
      <li>Abre la última con ✓ y, abajo, en <strong>Artifacts</strong>, descarga la copia. En el iPhone, hazlo desde Safari con tu sesión iniciada.</li>
      <li>En Archivos, toca el .zip para descomprimirlo.</li>
      <li>Aquí, <strong>Importar copia</strong>: elige el archivo <code>.timical</code> y escribe la contraseña.</li>
    </ol>
    <p class="pie">Si algún día cambias la contraseña de la base de datos, las copias antiguas se abren con la de entonces.</p>`);
}

/** Pide la contraseña de una copia cifrada. Devuelve el texto de la copia o null si se cancela. */
function abrirCifrada(bytes) {
  return new Promise((resolver) => {
    const { hoja, cerrar } = abrirHoja('Copia cifrada', `
      <form id="form-clave">
        <div class="grupo formulario"><label class="fila columna"><span>Contraseña de la base de datos</span>
          <input type="password" name="clave" autocomplete="off" required></label></div>
        <p class="pie">La de tu proyecto de Supabase cuando se hizo la copia. No se guarda ni se envía a ningún sitio.</p>
        <button class="boton principal ancho" type="submit">Abrir la copia</button>
      </form>`);
    hoja.closest('.hoja-fondo').addEventListener('click', (e) => {
      if (e.target.matches('.hoja-fondo, [data-cerrar]')) resolver(null);
    });
    $('#form-clave', hoja).onsubmit = async (e) => {
      e.preventDefault();
      const libre = ocupado($('button[type=submit]', hoja));
      try {
        const texto = await descifrar(bytes, String(new FormData(e.target).get('clave')));
        cerrar();
        resolver(texto);
      } catch (error) {
        aviso(mensajeError(error), 'error');
      } finally {
        libre();
      }
    };
  });
}

/** Importa una copia (también desde Primeros pasos). */
export async function importarCopia(archivo, alTerminar) {
  if (!archivo) return;
  try {
    const bytes = new Uint8Array(await archivo.arrayBuffer());
    const contenido = estaCifrada(bytes) ? await abrirCifrada(bytes) : new TextDecoder().decode(bytes);
    if (contenido == null) return;
    const copia = leerCopia(contenido);
    const r = resumenCopia(copia);
    const fecha = r.creada ? r.creada.toLocaleString('es-ES') : 'fecha desconocida';
    if (!confirmar(`Copia del ${fecha}\n\n${r.fichajes} fichajes · ${r.jornadas} turnos · ${r.diasLibres} días libres · ${r.festivos} festivos · ${r.horas} registros de horas\n\nSe SUSTITUIRÁN todos los datos de la web por los de la copia. ¿Seguir?`)) return;
    const { hoja } = abrirHoja('Importando', '<p class="pie" id="progreso">Empezando…</p>');
    await restaurar(copia, (texto) => { $('#progreso', hoja).textContent = texto; });
    hoja.closest('.hoja-fondo').remove();
    aviso('Copia importada');
    await api.leerAjustes({ forzar: true }).then((a) => fijarEstiloHoras(a.formato));
    alTerminar?.();
  } catch (error) {
    document.querySelector('.hoja-fondo')?.remove();
    aviso(mensajeError(error), 'error');
  }
}
