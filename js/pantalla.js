// Alto de la app (ver css/app.css).
//
// La estructura ocupa exactamente la ventana que da el sistema
// (window.innerHeight) y solo se desplaza el contenido, con la barra de
// pestañas como última fila.
//
// Fallo de iOS en las apps de la pantalla de inicio (WebKit 301994, sin
// arreglar en iOS 26 y 27): a veces la ventana mide la pantalla MENOS la
// barra de estado y debajo queda una franja que la web no puede dibujar.
// Cuando pasa, se marca <html class="ventana-corta">: la barra de pestañas
// no deja hueco para la raya de inicio (ya está en esa franja) y la franja
// toma el color de la barra (el fondo de la página), así parece una sola.

function independiente() {
  return navigator.standalone === true
    || window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches;
}

export function medidas() {
  const vertical = window.matchMedia('(orientation: portrait)').matches;
  const corto = Math.min(screen.width, screen.height);
  const largo = Math.max(screen.width, screen.height);
  return {
    ventana: window.innerHeight,
    anchoVentana: window.innerWidth,
    visible: window.visualViewport ? Math.round(window.visualViewport.height) : window.innerHeight,
    anchoPantalla: vertical ? corto : largo,
    altoPantalla: vertical ? largo : corto,
    independiente: independiente()
  };
}

function aplicar() {
  const m = medidas();
  const raiz = document.documentElement;
  raiz.style.setProperty('--alto-app', `${m.ventana}px`);
  const pantallaEntera = m.independiente && Math.abs(m.anchoVentana - m.anchoPantalla) <= 2;
  const teclado = m.visible < m.ventana - 120;
  const falta = m.altoPantalla - m.ventana;
  raiz.classList.toggle('ventana-corta', pantallaEntera && !teclado && falta > 20 && falta < 120);
}

aplicar();
for (const evento of ['resize', 'orientationchange', 'pageshow']) {
  window.addEventListener(evento, () => requestAnimationFrame(aplicar));
}
window.visualViewport?.addEventListener('resize', () => requestAnimationFrame(aplicar));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') requestAnimationFrame(aplicar);
});
window.addEventListener('orientationchange', () => setTimeout(aplicar, 350));
