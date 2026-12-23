// La barra de navegación: contraerla al bajar por la pantalla (si está
// activado en Ajustes) y extenderla al subir o al llegar al final. En el
// ordenador es una barra lateral y no se contrae (css/disposicion.css).
import { apariencia } from './apariencia.js';

const UMBRAL = 10; // px, para no saltar con movimientos pequeños ni rebotes

export function iniciar(contenido, barra) {
  let ultimo = 0;
  let enEspera = false;
  const poner = (compacta) => barra.classList.toggle('compacta', compacta);
  const revisar = () => {
    enEspera = false;
    if (!apariencia().contraer) { poner(false); return; }
    const y = Math.max(0, contenido.scrollTop);
    const final = y + contenido.clientHeight >= contenido.scrollHeight - 4;
    if (y < 24 || final) { poner(false); ultimo = y; return; }
    if (Math.abs(y - ultimo) < UMBRAL) return;
    poner(y > ultimo);
    ultimo = y;
  };
  contenido.addEventListener('scroll', () => {
    if (enEspera) return;
    enEspera = true;
    requestAnimationFrame(revisar);
  }, { passive: true });
  document.addEventListener('apariencia', revisar);
  return { extender() { ultimo = 0; poner(false); } };
}
