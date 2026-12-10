// Alto real de la pantalla para la estructura de la app (ver css/app.css).
//
// En la app añadida a la pantalla de inicio del iPhone (con la barra de
// estado transparente), el sistema da como alto de la ventana el de la
// pantalla MENOS la barra de estado, pero dibuja la página desde arriba del
// todo: queda un hueco de ese tamaño bajo la barra de pestañas. Cuando la
// app ocupa la pantalla entera, se usa el alto de la pantalla del
// dispositivo, que es exacto en cualquier modelo. En el navegador, en Split
// View del iPad o con el teclado, se usa el alto de la ventana.

function altoApp() {
  const ventana = window.innerHeight;
  const independiente = navigator.standalone === true
    || window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches;
  if (!independiente) return ventana;

  const vertical = window.matchMedia('(orientation: portrait)').matches;
  const corto = Math.min(screen.width, screen.height);
  const largo = Math.max(screen.width, screen.height);
  const anchoPantalla = vertical ? corto : largo;
  const altoPantalla = vertical ? largo : corto;

  // Solo si la app ocupa todo el ancho (no en Split View ni Slide Over).
  if (Math.abs(window.innerWidth - anchoPantalla) > 2) return ventana;
  // Con el teclado abierto, el alto visible es menor: se respeta.
  const visible = window.visualViewport ? window.visualViewport.height : ventana;
  if (visible < ventana - 120) return ventana;
  return Math.max(ventana, altoPantalla);
}

function aplicar() {
  document.documentElement.style.setProperty('--alto-app', `${altoApp()}px`);
}

aplicar();
for (const evento of ['resize', 'orientationchange', 'pageshow']) {
  window.addEventListener(evento, () => requestAnimationFrame(aplicar));
}
window.visualViewport?.addEventListener('resize', () => requestAnimationFrame(aplicar));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') requestAnimationFrame(aplicar);
});
// Tras girar, iOS a veces actualiza las medidas un poco después.
window.addEventListener('orientationchange', () => setTimeout(aplicar, 350));
