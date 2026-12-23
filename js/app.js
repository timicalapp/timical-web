// Arranque, sesión y navegación entre pestañas.
import * as api from './api.js';
import { supabase, configurado } from './api.js';
import { sincronizarSiToca } from './calendario.js';
import { fijarEstiloHoras, aviso, esc, mensajeError, $ } from './util.js';
import * as apariencia from './apariencia.js';
import { iniciar as iniciarBarra, globo } from './barra.js';
import { sinVer } from './cambiosHorario.js';
import * as login from './vistas/login.js';
import * as fichar from './vistas/fichar.js';
import * as listado from './vistas/listado.js';
import * as resumen from './vistas/resumen.js';
import * as ajustes from './vistas/ajustes.js';
import * as revisarVista from './vistas/revisar.js';
import * as jornada from './vistas/jornada.js';
import * as calendarios from './vistas/calendarios.js';
import * as vacaciones from './vistas/vacaciones.js';
import * as planificador from './vistas/planificador.js';
import * as horas from './vistas/horas.js';
import * as datos from './vistas/datos.js';
import * as colores from './vistas/colores.js';
import * as bienvenida from './vistas/bienvenida.js';

const VISTAS = { fichar, listado, resumen, ajustes, revisar: revisarVista, jornada, calendarios, vacaciones, planificador, horas, datos, colores, bienvenida };
// Pantallas que cuelgan de otra pestaña.
const PESTANA = { revisar: 'ajustes', jornada: 'ajustes', calendarios: 'ajustes', vacaciones: 'ajustes', planificador: 'ajustes', horas: 'ajustes', datos: 'ajustes', colores: 'ajustes', bienvenida: 'ajustes' };
const contenido = $('#contenido');
const barra = $('#pestanas');

const movimientoBarra = iniciarBarra(contenido, barra);

// Globo en «Resumen» mientras haya cambios de turnos sin ver. Se actualiza
// cada vez que se leen o se guardan los ajustes, vengan de donde vengan.
document.addEventListener('ajustes', (e) => {
  const n = sinVer(e.detail).length;
  globo(barra.querySelector('[data-vista=resumen]'), n, n === 1 ? '1 cambio de turno sin ver' : `${n} cambios de turno sin ver`);
});

let sesionLista = false;
let pantalla = null; // el hueco de la pantalla que se ve
let navegacion = 0;

function vistaActual() {
  const nombre = location.hash.replace('#/', '').split('?')[0];
  return VISTAS[nombre] ? nombre : 'fichar';
}

async function mostrar() {
  const usuario = await api.usuarioActual();
  if (!usuario) {
    navegacion++;
    contenido.classList.remove('cargando');
    barra.hidden = true;
    document.body.classList.add('sin-sesion');
    login.mostrar(contenido, mostrar);
    return;
  }
  document.body.classList.remove('sin-sesion');
  barra.hidden = false;

  if (!sesionLista) {
    sesionLista = true;
    await prepararSesion();
    // Cuenta nueva: primero, los primeros pasos.
    if (vistaActual() === 'fichar' && await bienvenida.tocaMostrar().catch(() => false)) {
      location.hash = '#/bienvenida';
      return;
    }
  }

  // Al cambiar de pantalla se cierra cualquier ventana que siga abierta.
  for (const hoja of document.querySelectorAll('.hoja-fondo')) hoja.remove();

  const nombre = vistaActual();
  let enHerramienta = false;
  for (const boton of barra.querySelectorAll('a')) {
    const suya = boton.dataset.vista === nombre;
    boton.classList.toggle('activa', suya || boton.dataset.vista === PESTANA[nombre]);
    if (suya) boton.setAttribute('aria-current', 'page'); else boton.removeAttribute('aria-current');
    if (suya && boton.classList.contains('herramienta')) enHerramienta = true;
  }
  // En el ordenador, la barra lateral marca la herramienta y no «Ajustes».
  barra.classList.toggle('en-herramienta', enHerramienta);

  // Cada pantalla se prepara aparte y sustituye a la anterior cuando está
  // lista: si tarda se ve que está cargando, y si se cambia de pantalla antes
  // de que acabe, no pisa a la nueva.
  const esta = ++navegacion;
  const nueva = document.createElement('div');
  const espera = setTimeout(() => contenido.classList.add('cargando'), 200);
  try {
    await VISTAS[nombre].mostrar(nueva);
  } catch (error) {
    console.error(error);
    nueva.innerHTML = `<div class="pantalla"><div class="tarjeta error">${esc(mensajeError(error))}</div></div>`;
  }
  clearTimeout(espera);
  if (esta !== navegacion) return;
  contenido.classList.remove('cargando');
  contenido.dataset.vista = nombre;
  contenido.replaceChildren(nueva);
  pantalla = nueva;
  contenido.scrollTop = 0;
  window.scrollTo(0, 0);
  movimientoBarra.extender();
}

/** Vuelve a pintar la pantalla actual si es una de estas y no hay nada abierto. */
function refrescar(...vistas) {
  const nombre = vistaActual();
  if (!sesionLista || !pantalla?.isConnected || !vistas.includes(nombre) || document.querySelector('.hoja-fondo')) return;
  VISTAS[nombre].mostrar(pantalla).catch((error) => console.error(error));
}

/** Una vez por sesión: zona horaria, formato y calendario. */
async function prepararSesion() {
  try {
    const datos = await api.leerAjustes({ forzar: true });
    fijarEstiloHoras(datos.formato);
    apariencia.sincronizar(datos).catch((error) => console.warn('Apariencia sin guardar', error));
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zona && datos.zona !== zona) await api.guardarAjustes({ zona });
    sincronizarSiToca().then((r) => {
      if (!r) return;
      if (r.errores?.trabajo) aviso('No se pudo leer el calendario del trabajo. Revisa la URL en Ajustes › Calendarios.', 'error');
      refrescar('fichar', 'resumen');
    }).catch((error) => aviso(error.message, 'error'));
  } catch (error) {
    console.error(error);
  }
}

function pantallaSinConfigurar() {
  barra.hidden = true;
  contenido.innerHTML = `
    <div class="pantalla centrada">
      <img src="icons/icon-192.png" alt="" class="logo">
      <h1>TimiCal</h1>
      <p class="secundario">Falta poner los datos de Supabase en <code>js/config.js</code>.
      Sigue los pasos de GUIA.md (paso 6).</p>
    </div>`;
}

async function arrancar() {
  if (!configurado) {
    pantallaSinConfigurar();
    return;
  }

  supabase.auth.onAuthStateChange((evento) => {
    if (evento === 'PASSWORD_RECOVERY') {
      barra.hidden = true;
      login.mostrarNuevaContrasena(contenido, () => { location.hash = '#/fichar'; mostrar(); });
      return;
    }
    if (evento === 'SIGNED_OUT') {
      sesionLista = false;
      navegacion++;
      fichar.olvidarVisto();
      api.olvidarCache();
      mostrar();
    }
  });

  window.addEventListener('hashchange', mostrar);
  // Al volver a la app (desde otra app o al desbloquear), se refresca.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || !sesionLista) return;
    // Puede haber cambios hechos desde otro dispositivo.
    api.leerAjustes({ forzar: true }).then((datos) => {
      fijarEstiloHoras(datos.formato);
      return apariencia.sincronizar(datos);
    }).catch(() => {}).finally(() => refrescar('fichar', 'resumen', 'planificador'));
    fichar.enviarPendientes().catch(() => {});
    sincronizarSiToca().then((r) => { if (r) refrescar('fichar', 'resumen'); }).catch(() => {});
  });
  window.addEventListener('online', () => { if (sesionLista) fichar.enviarPendientes().catch(() => {}); });

  await mostrar();
}

// Actualizaciones: cuando hay una versión nueva de la web, se instala sola
// y la app se recarga una vez para usarla (sin borrar nada).
if ('serviceWorker' in navigator) {
  const habiaControlador = !!navigator.serviceWorker.controller;
  let recargada = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!habiaControlador || recargada) return;
    recargada = true;
    location.reload();
  });
  navigator.serviceWorker.register('./sw.js').then((registro) => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registro?.update().catch(() => {});
    });
  }).catch((e) => console.warn('Sin modo sin conexión', e));
}

arrancar();
