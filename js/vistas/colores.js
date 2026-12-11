// Colores del calendario (Ajustes → Colores), como en la app.
import * as api from '../api.js';
import { ELEMENTOS, color } from '../colores.js';
import { icono } from '../iconos.js';
import { $, $$, esc, aviso, mensajeError } from '../util.js';

export async function mostrar(contenedor) {
  const ajustes = await api.leerAjustes({ forzar: true });
  const fila = (e) => `
    <label class="fila fila-color"><span>${esc(e.titulo)}</span>
      <span class="valor"><span class="muestra-color ${e.fondo ? 'fondo' : 'punto'}" data-muestra="${e.id}" style="--c:${color(ajustes, e.id)}">${e.fondo ? '15' : ''}</span>
      <input type="color" data-color="${e.id}" value="${color(ajustes, e.id).toLowerCase()}"></span></label>`;
  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav"><a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a></div>
      <h1>Colores</h1>
      <h2 class="titulo-grupo">Fondo del día</h2>
      <div class="grupo formulario">${ELEMENTOS.filter((e) => e.fondo).map(fila).join('')}</div>
      <h2 class="titulo-grupo">Puntos</h2>
      <div class="grupo formulario">${ELEMENTOS.filter((e) => !e.fondo).map(fila).join('')}</div>
      <p class="pie">Los colores del calendario del Listado. Toca un color para cambiarlo; se guardan solos y viajan en la copia de seguridad.</p>
      <button class="boton ancho" id="restablecer">${icono('deshacer')}Volver a los colores de serie</button>
    </div>`;

  const guardar = async (cambios) => {
    try {
      const ajustesApp = { ...(ajustes.ajustesApp ?? {}), ...cambios };
      for (const [k, v] of Object.entries(cambios)) if (v == null) delete ajustesApp[k];
      ajustes.ajustesApp = ajustesApp;
      await api.guardarAjustes({ ajustesApp });
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  for (const input of $$('[data-color]', contenedor)) {
    input.oninput = () => { $(`[data-muestra="${input.dataset.color}"]`, contenedor).style.setProperty('--c', input.value); };
    input.onchange = () => guardar({ [`color.${input.dataset.color}`]: input.value.toUpperCase() });
  }
  $('#restablecer', contenedor).onclick = async () => {
    await guardar(Object.fromEntries(ELEMENTOS.map((e) => [`color.${e.id}`, null])));
    aviso('Colores de serie');
    mostrar(contenedor);
  };
}
