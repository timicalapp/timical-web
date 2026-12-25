// Primeros pasos: lo que conviene configurar en una cuenta nueva. Sale solo
// la primera vez (cuenta sin datos) y luego desde Ajustes → Primeros pasos.
import * as api from '../api.js';
import { icono, iconoCirculo } from '../iconos.js';
import { importarCopia } from './ajustes.js';
import { $, aviso } from '../util.js';

const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

/** ¿Hay que enseñar los primeros pasos al entrar? (cuenta sin datos y sin haberlos cerrado) */
export async function tocaMostrar() {
  const ajustes = await api.leerAjustes();
  if (ajustes.primerosPasosHecho) return false;
  if (ajustes.icsUrl) return false;
  const [hay, objetivos] = await Promise.all([api.hayFichajes().catch(() => true), api.objetivosDe(new Date().getFullYear()).catch(() => ({}))]);
  return !hay && !(objetivos?.horas_anuales > 0);
}

export async function mostrar(contenedor) {
  const anio = new Date().getFullYear();
  const [ajustes, objetivos, clave, fichajes] = await Promise.all([
    api.leerAjustes({ forzar: true }), api.objetivosDe(anio).catch(() => ({})),
    api.claveAtajo().catch(() => null), api.fichajesEntre(`${anio - 1}-01-01`, `${anio}-12-31`).catch(() => [])
  ]);
  const pasos = [
    { hecho: fichajes.length > 0, icono: 'descargar', color: '#5856d6', titulo: 'Trae tus datos de la app', detalle: 'Si usabas la app de iPhone: en la app, Ajustes → Copia de seguridad → exportar. Aquí eliges ese archivo. Si empiezas de cero, sáltalo.', accion: '<label class="boton ancho" for="copia-app">Elegir la copia (.json)</label><input type="file" id="copia-app" accept=".json,application/json" hidden>' },
    { hecho: !!ajustes.icsUrl, icono: 'calendario', color: '#007aff', titulo: 'Tu calendario del trabajo', detalle: 'Pega la dirección de suscripción de tus turnos: así la web sabe lo que tocaba trabajar cada día y calcula el Overtime.', accion: '<a class="boton ancho" href="#/calendarios">Ir a Calendarios</a>' },
    { hecho: !!ajustes.localidad, icono: 'chincheta', color: '#ff3b30', titulo: 'Tu localidad', detalle: 'Para los festivos (y los días sin cole del planificador). Está en Calendarios, debajo de las direcciones.', accion: '<a class="boton ancho" href="#/calendarios">Elegir localidad</a>' },
    { hecho: objetivos?.horas_anuales > 0, icono: 'check', color: '#34c759', titulo: 'Tus objetivos del año', detalle: 'Horas anuales, vacaciones, fines de semana libres y festivos. Están en Ajustes.', accion: '<a class="boton ancho" href="#/ajustes?s=objetivos">Ir a Objetivos</a>' },
    { hecho: !!clave, icono: 'enlace', color: '#ff9500', titulo: 'Fichar con un toque', detalle: 'Crea tu clave e instala el atajo «Fichar» para fichar con Siri, el botón de Acción o un icono. Con la misma clave, el atajo «Códigos de pago» guarda tus horas oficiales desde una captura.', accion: '<a class="boton ancho" href="#/ajustes?s=atajos">Ajustes → Atajos</a>' },
    { hecho: instalada(), icono: 'mas', color: '#8e8e93', titulo: 'Añádela a la pantalla de inicio', detalle: 'En Safari: botón Compartir → Añadir a pantalla de inicio. Se abre como una app, a pantalla completa. En el Mac: Archivo → Añadir al Dock.', accion: '' }
  ];
  const hechos = pasos.filter((p) => p.hecho).length;

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav"><a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a></div>
      <h1>Primeros pasos</h1>
      <p class="pie">Unos minutos y TimiCal queda lista. Puedes hacerlos en cualquier orden y volver aquí cuando quieras desde Ajustes. Llevas ${hechos} de ${pasos.length}.</p>
      <div class="barra"><div style="width:${Math.round(hechos / pasos.length * 100)}%"></div></div>
      ${pasos.map((p, i) => `
        <section class="paso-inicial ${p.hecho ? 'hecho' : ''}">
          <div class="grupo">
            <div class="fila con-icono">${iconoCirculo(p.hecho ? 'correcto' : p.icono, p.hecho ? '#34c759' : p.color)}
              <span><strong>${i + 1}. ${p.titulo}</strong><small class="secundario">${p.detalle}</small></span></div>
          </div>
          ${p.hecho ? '' : p.accion}
        </section>`).join('')}
      <button class="boton principal ancho" id="listo">${icono('check')}${hechos === pasos.length ? 'Todo listo: empezar' : 'Empezar a usar TimiCal'}</button>
    </div>`;

  $('#copia-app', contenedor)?.addEventListener('change', (e) => importarCopia(e.target.files?.[0], () => mostrar(contenedor)));
  $('#listo', contenedor).onclick = async () => {
    await api.guardarAjustes({ primerosPasosHecho: true });
    aviso('¡A fichar!');
    location.hash = '#/fichar';
  };
}
