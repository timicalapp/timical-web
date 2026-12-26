// Medidas de la pantalla, para el diagnóstico de Ajustes.
//
// El alto de la app lo pone el CSS (css/app.css): 100vh cuando está en la
// pantalla de inicio. No se fija desde aquí con window.innerHeight, porque en
// iOS 18 eso deja la app con la ventana corta del arranque y una franja abajo.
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
