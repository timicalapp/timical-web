// Pantalla principal: fichar entrada y salida.
import * as api from '../api.js';
import { icono } from '../iconos.js';
import {
  $, esc, aviso, hoyIso, isoDia, sumarDias, diaLargo, horaTexto, textoHoras,
  minutosEntre, minutosDeHoras, mensajeError, chevron
} from '../util.js';

let reloj;

export async function mostrar(contenedor) {
  clearInterval(reloj);
  const hoy = hoyIso();
  const ahora = new Date();
  const lunes = isoDia(sumarDias(ahora, -((ahora.getDay() + 6) % 7)));

  const [fichajes, jornadas, ajustes] = await Promise.all([
    api.fichajesEntre(lunes, hoy),
    api.jornadasEntre(lunes, isoDia(sumarDias(new Date(lunes), 6))),
    api.leerAjustes()
  ]);

  const deHoy = fichajes.filter((f) => f.fecha === hoy);
  const abierto = deHoy.find((f) => f.hora_inicio && !f.hora_fin);
  const jornadaHoy = jornadas.find((j) => j.fecha === hoy);

  const cerradosHoy = deHoy.filter((f) => f.hora_fin);
  const minutosHoyCerrados = cerradosHoy.reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);

  const semanaFichado = fichajes
    .filter((f) => f.tipo !== 'Complementarias' && f.hora_fin)
    .reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);
  const semanaPrevisto = jornadas.reduce((s, j) => s + j.minutos_trabajo, 0);

  const turno = jornadaHoy
    ? (jornadaHoy.inicio
        ? `${horaTexto(jornadaHoy.inicio)} – ${horaTexto(jornadaHoy.fin)} · ${textoHoras(jornadaHoy.minutos_trabajo)} a trabajar`
        : `${textoHoras(jornadaHoy.minutos_trabajo)} a trabajar`)
    : (ajustes.icsUrl ? 'Hoy no tienes turno en el calendario' : 'Añade tu calendario del trabajo en Ajustes');

  const errorCalendario = ajustes.calendarioError
    ? `<a class="tarjeta aviso-tarjeta" href="#/calendarios">${icono('aviso')}<span>No se pudo actualizar el calendario. Si la URL ha caducado, pega la nueva en Ajustes › Calendarios.</span></a>`
    : '';

  contenedor.innerHTML = `
    <div class="pantalla">
      <header class="cabecera">
        <p class="secundario">${esc(diaLargo(hoy))}</p>
        <h1>Fichar</h1>
      </header>
      ${errorCalendario}
      <div class="tarjeta turno">
        <span class="etiqueta">Turno de hoy</span>
        <strong>${esc(turno)}</strong>
      </div>

      <div class="zona-fichar">
        <button class="boton-fichar ${abierto ? 'salida' : 'entrada'}" id="boton-fichar">
          ${icono(abierto ? 'salir' : 'entrar', { grosor: 2.2 })}
          <span>${abierto ? 'Fichar salida' : 'Fichar entrada'}</span>
        </button>
        <p class="estado" id="estado">${abierto
          ? `Dentro desde las <strong>${horaTexto(abierto.hora_inicio)}</strong>${abierto.es_festivo ? ' · festivo' : ''}`
          : (cerradosHoy.length ? `Hoy llevas <strong>${textoHoras(minutosHoyCerrados)}</strong>` : 'Aún no has fichado hoy')}</p>
      </div>

      ${deHoy.length ? `
        <h2 class="titulo-grupo">Hoy</h2>
        <div class="grupo">
          ${deHoy.map((f) => `
            <a class="fila enlace-fila" href="#/listado?dia=${f.fecha}">
              <span>${horaTexto(f.hora_inicio)} – ${f.hora_fin ? horaTexto(f.hora_fin) : '…'}
                <small class="secundario">${esc(f.periodo || f.tipo)}</small></span>
              <span class="valor">${f.hora_fin ? textoHoras(minutosDeHoras(f.horas_trabajadas)) : 'abierto'}${chevron()}</span>
            </a>`).join('')}
        </div>` : ''}

      <h2 class="titulo-grupo">Esta semana</h2>
      <div class="grupo">
        <div class="fila"><span>Fichado</span><span class="valor">${textoHoras(semanaFichado)}</span></div>
        <div class="fila"><span>Previsto en el calendario</span><span class="valor">${textoHoras(semanaPrevisto)}</span></div>
      </div>
    </div>`;

  if (abierto) {
    const estado = $('#estado', contenedor);
    const actualizar = () => {
      const llevas = minutosEntre(new Date(abierto.hora_inicio), new Date()) + minutosHoyCerrados;
      estado.innerHTML = `Dentro desde las <strong>${horaTexto(abierto.hora_inicio)}</strong> · hoy llevas <strong>${textoHoras(llevas)}</strong>`;
    };
    actualizar();
    reloj = setInterval(() => {
      if (!document.body.contains(estado)) { clearInterval(reloj); return; }
      actualizar();
    }, 30000);
  }

  $('#boton-fichar', contenedor).onclick = async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    try {
      const r = await api.fichar();
      if (navigator.vibrate) navigator.vibrate(30);
      aviso(r.mensaje);
      await mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
      boton.disabled = false;
    }
  };
}
