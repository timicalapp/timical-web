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

const VISTAS = { fichar, listado, resumen, ajustes, revisar: revisarVista, jornada };
// Pantallas que cuelgan de otra pestaña.
const PESTANA = { revisar: 'ajustes', jornada: 'ajustes' };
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
  }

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
      if (r && !r.sinUrl && vistaActual() === 'fichar') fichar.mostrar(contenido);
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
      Sigue los pasos del archivo LEEME.md.</p>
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

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Sin modo sin conexión', e));
}

arrancar();
