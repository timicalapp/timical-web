// Apariencia: estilo visual, tema y barra de navegación. Primero se guarda en
// el dispositivo (al instante) y después en Supabase, en ajustes.apariencia,
// para que llegue a los demás dispositivos. index.html aplica lo guardado
// antes de pintar nada, para que no parpadee: usa las mismas claves.
import * as api from './api.js';

const CLAVE = 'timical.apariencia';
const CLAVE_PENDIENTE = 'timical.apariencia.pendiente';
export const DE_SERIE = { estilo: 'cristal', tema: 'auto', contraer: false };
const oscuroSistema = window.matchMedia('(prefers-color-scheme: dark)');

function limpiar(a) {
  return {
    estilo: ['cristal', 'normal'].includes(a?.estilo) ? a.estilo : DE_SERIE.estilo,
    tema: ['auto', 'claro', 'oscuro'].includes(a?.tema) ? a.tema : DE_SERIE.tema,
    contraer: typeof a?.contraer === 'boolean' ? a.contraer : DE_SERIE.contraer
  };
}

const leerLocal = (clave) => { try { return localStorage.getItem(clave); } catch { return null; } };
const ponerLocal = (clave, valor) => {
  try { if (valor == null) localStorage.removeItem(clave); else localStorage.setItem(clave, valor); } catch { /* sin almacenamiento */ }
};

let actual;
try { actual = limpiar(JSON.parse(leerLocal(CLAVE) || 'null')); } catch { actual = limpiar(null); }
let cambios = 0;

export const apariencia = () => ({ ...actual });

export function aplicar() {
  const raiz = document.documentElement;
  const oscuro = actual.tema === 'oscuro' || (actual.tema === 'auto' && oscuroSistema.matches);
  raiz.dataset.estilo = actual.estilo;
  raiz.dataset.tema = oscuro ? 'oscuro' : 'claro';
  document.getElementById('color-barra')?.setAttribute('content', getComputedStyle(raiz).getPropertyValue('--fondo').trim());
  document.dispatchEvent(new CustomEvent('apariencia'));
}
oscuroSistema.addEventListener('change', aplicar);

function fijar(nueva) {
  actual = limpiar(nueva);
  ponerLocal(CLAVE, JSON.stringify(actual));
  aplicar();
}

async function subir() {
  const n = cambios;
  await api.guardarAjustes({ apariencia: actual });
  if (n === cambios) ponerLocal(CLAVE_PENDIENTE, null);
}

/** Cambia algo: se ve al momento y se guarda en segundo plano. */
export function cambiar(cambio) {
  cambios++;
  ponerLocal(CLAVE_PENDIENTE, '1');
  fijar({ ...actual, ...cambio });
  return subir();
}

/** Al abrir la app: manda lo de Supabase, salvo que aquí quede algo por subir. */
export async function sincronizar(ajustes) {
  if (leerLocal(CLAVE_PENDIENTE)) { await subir(); return; }
  if (ajustes?.apariencia) fijar(ajustes.apariencia);
}
