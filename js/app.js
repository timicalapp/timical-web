// Arranque, sesión y navegación entre pestañas.
import * as api from './api.js';
import { supabase, configurado } from './api.js';
import { sincronizarSiToca } from './calendario.js';
import { fijarEstiloHoras, aviso, esc, $ } from './util.js';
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

let sesionLista = false;

function vistaActual() {
  const nombre = location.hash.replace('#/', '').split('?')[0];
  return VISTAS[nombre] ? nombre : 'fichar';
}

async function mostrar() {
  const usuario = await api.usuarioActual();
  if (!usuario) {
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
  for (const boton of barra.querySelectorAll('a')) {
    boton.classList.toggle('activa', boton.dataset.vista === (PESTANA[nombre] ?? nombre));
  }
  contenido.scrollTop = 0;
  window.scrollTo(0, 0);
  try {
    await VISTAS[nombre].mostrar(contenido);
  } catch (error) {
    console.error(error);
    contenido.innerHTML = `<div class="pantalla"><div class="tarjeta error">${esc(error.message || error)}</div></div>`;
  }
}

/** Una vez por sesión: zona horaria, formato y calendario. */
async function prepararSesion() {
  try {
    const datos = await api.leerAjustes({ forzar: true });
    fijarEstiloHoras(datos.formato);
    const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zona && datos.zona !== zona) await api.guardarAjustes({ zona });
    sincronizarSiToca().then((r) => {
      if (!r) return;
      if (r.errores?.trabajo) aviso('No se pudo leer el calendario del trabajo. Revisa la URL en Ajustes › Calendarios.', 'error');
      if (vistaActual() === 'fichar') fichar.mostrar(contenido);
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
      api.olvidarCache();
      mostrar();
    }
  });

  window.addEventListener('hashchange', mostrar);
  // Al volver a la app (desde otra app o al desbloquear), se refresca.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && vistaActual() === 'fichar' && sesionLista) {
      fichar.mostrar(contenido);
      sincronizarSiToca().catch(() => {});
    }
  });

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
      if (document.visibilityState === 'visible') registro.update().catch(() => {});
    });
  }).catch((e) => console.warn('Sin modo sin conexión', e));
}

arrancar();
