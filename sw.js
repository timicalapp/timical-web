// Guarda la app en el dispositivo para que abra rápido y sin conexión.
// Los datos (Supabase) siempre se piden a internet.
const VERSION = 'timical-web-0.23.0';
const ARCHIVOS = [
  './', './index.html', './manifest.webmanifest', './css/temas.css', './css/app.css', './css/disposicion.css', './css/recap.css', './js/recap.js', './js/recapDatos.js', './js/widget.js',
  './js/app.js', './js/api.js', './js/config.js', './js/info.js', './js/util.js', './js/ics.js',
  './js/calendario.js', './js/ausencias.js', './js/complementarias.js', './js/calculos.js', './js/copia.js', './js/periodo.js', './js/revision.js', './js/iconos.js', './js/apariencia.js', './js/barra.js', './js/cola.js', './js/turnoNoche.js', './js/pantalla.js', './js/exportar.js', './js/pdf.js', './js/lectorVacaciones.js', './js/planificador.js', './js/pdfPlanificador.js', './js/escolar.js', './js/horas.js', './js/vistas/horas.js', './js/portal.js', './js/tarjetasResumen.js', './js/pdfResumen.js', './js/colores.js', './js/descanso.js', './js/descansos.js', './js/cambiosHorario.js', './js/csvFichajes.js', './js/vistas/datos.js', './js/vistas/colores.js', './js/vistas/bienvenida.js',
  './js/vistas/login.js', './js/vistas/fichar.js', './js/vistas/listado.js',
  './js/vistas/resumen.js', './js/vistas/ajustes.js', './js/vistas/revisar.js', './js/vistas/jornada.js', './js/vistas/calendarios.js', './js/vistas/vacaciones.js', './js/vistas/planificador.js',
  './icons/apple-touch-icon.png', './icons/icon-192.png', './icons/icon-512.png', './icons/favicon-32.png'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero internet (para recibir siempre la última versión); si no hay, lo guardado.
self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;
  const url = new URL(peticion.url);
  const propia = url.origin === self.location.origin;
  const libreria = url.hostname === 'cdn.jsdelivr.net';
  if (!propia && !libreria) return;

  evento.respondWith(
    fetch(peticion)
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(VERSION).then((c) => c.put(peticion, copia));
        }
        return respuesta;
      })
      .catch(() => caches.match(peticion, { ignoreSearch: propia })
        .then((r) => r || (peticion.mode === 'navigate' ? caches.match('./index.html') : Response.error())))
  );
});
