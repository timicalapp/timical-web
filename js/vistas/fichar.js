// Pantalla principal: fichar entrada y salida.
import * as api from '../api.js';
import * as cola from '../cola.js';
import { diaTurno } from '../turnoNoche.js';
import { exportarCopia } from '../copia.js';
import { icono } from '../iconos.js';
import {
  $, esc, aviso, hoyIso, isoDia, deIsoDia, sumarDias, diaLargo, horaTexto, textoHoras,
  minutosDeHoras, mensajeError, chevron, textoCronometro, ocupado
} from '../util.js';

const DIAS_COPIA = 30; // aviso si hace más que no se exporta una copia
let reloj;
let vez = 0;

const lunesDe = (dia) => { const f = deIsoDia(dia); return isoDia(sumarDias(f, -((f.getDay() + 6) % 7))); };
const enPantalla = (contenedor) => contenedor.isConnected && !!$('.vista-fichar', contenedor);
const sinPrefijo = (t) => { const s = String(t).replace(/^No coincide: /, ''); return s.charAt(0).toUpperCase() + s.slice(1) + (/[.!?]$/.test(s) ? '' : '.'); };

// Lo último que se vio, para poder abrir y fichar sin conexión.
const claveVisto = (usuario) => `timical.fichar.${usuario}`;
function leerVisto(usuario) {
  try { return JSON.parse(localStorage.getItem(claveVisto(usuario)) || 'null'); } catch { return null; }
}
export function olvidarVisto() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('timical.fichar.')) localStorage.removeItem(k); } catch { /* sin almacenamiento */ }
}

async function cargar(usuario) {
  const hoy = hoyIso();
  const ayer = isoDia(sumarDias(new Date(), -1));
  if (navigator.onLine !== false) {
    let espera;
    try {
      const datos = Promise.all([
        api.fichajesEntre(lunesDe(ayer), hoy),
        api.jornadasEntre(lunesDe(ayer), isoDia(sumarDias(new Date(), 7))),
        api.leerAjustes()
      ]);
      const limite = new Promise((_, no) => { espera = setTimeout(() => no(new Error('TimeoutError')), 12000); });
      const [fichajes, jornadas, ajustes] = await Promise.race([datos, limite]);
      const visto = {
        fichajes, jornadas,
        ajustes: { icsUrl: !!ajustes.icsUrl, calendarioError: !!ajustes.calendarioError, ultimaCopia: ajustes.ultimaCopia ?? null, copiaPospuesta: ajustes.copiaPospuesta ?? null }
      };
      try { localStorage.setItem(claveVisto(usuario), JSON.stringify(visto)); } catch { /* sin almacenamiento */ }
      return { ...visto, conexion: true };
    } catch (error) {
      if (!cola.esFalloDeRed(error)) throw error;
    } finally {
      clearTimeout(espera);
    }
  }
  return { fichajes: [], jornadas: [], ajustes: { icsUrl: true }, ...leerVisto(usuario), conexion: false };
}

/** Envía lo fichado sin conexión y, si algo cambia, refresca la pantalla. */
export async function enviarPendientes() {
  const usuario = (await api.usuarioActual())?.id;
  if (!usuario || !cola.pendientes(usuario).length || navigator.onLine === false) return;
  const { enviados, error } = await cola.enviar(usuario, api.fichar);
  if (enviados) aviso(enviados === 1 ? 'Enviado el fichaje que estaba pendiente' : `Enviados ${enviados} fichajes que estaban pendientes`);
  const visible = $('.vista-fichar');
  if ((enviados || error) && visible) await mostrar(visible.parentElement);
}

let hayAntiguos = null; // ¿lleva más de 30 días fichando? (se pregunta una vez)
async function tocaCopia(ajustes) {
  const limite = Date.now() - DIAS_COPIA * 86400000;
  if (ajustes.copiaPospuesta && new Date(ajustes.copiaPospuesta) > new Date()) return null;
  if (ajustes.ultimaCopia) {
    const cuando = new Date(ajustes.ultimaCopia).getTime();
    return cuando < limite ? `Hace ${Math.floor((Date.now() - cuando) / 86400000)} días que no exportas una copia de tus datos.` : null;
  }
  hayAntiguos ??= await api.hayFichajesAntes(isoDia(new Date(limite))).catch(() => null);
  return hayAntiguos ? 'Todavía no has exportado ninguna copia de tus datos desde esta versión.' : null;
}

export async function mostrar(contenedor) {
  const esta = ++vez;
  const usuario = (await api.usuarioActual())?.id;
  const { fichajes: guardados, jornadas, ajustes, conexion } = await cargar(usuario);
  if (esta !== vez) return;
  clearInterval(reloj);

  const hoy = hoyIso();
  const porEnviar = cola.pendientes(usuario);
  const fichajes = cola.aplicar(guardados, porEnviar, (x) => diaTurno({ ...x, jornadas }));
  // Pasada la medianoche puede seguir siendo el turno que empezó ayer.
  const dia = diaTurno({ fichajes, jornadas });
  const deNoche = dia !== hoy;
  const lunes = lunesDe(dia);
  const domingo = isoDia(sumarDias(deIsoDia(lunes), 6));

  const deHoy = fichajes.filter((f) => f.fecha === dia);
  const abierto = deHoy.filter((f) => f.hora_inicio && !f.hora_fin).sort((a, b) => new Date(b.hora_inicio) - new Date(a.hora_inicio))[0];
  const jornadaHoy = jornadas.find((j) => j.fecha === dia);
  const cerradosHoy = deHoy.filter((f) => f.hora_fin);
  const minutosHoyCerrados = cerradosHoy.reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);

  const deSemana = (x) => x.fecha >= lunes && x.fecha <= domingo;
  const semanaFichado = fichajes
    .filter((f) => deSemana(f) && f.tipo !== 'Complementarias' && f.hora_fin)
    .reduce((s, f) => s + minutosDeHoras(f.horas_trabajadas), 0);
  const semanaPrevisto = jornadas.filter(deSemana).reduce((s, j) => s + j.minutos_trabajo, 0);

  const turno = jornadaHoy
    ? (jornadaHoy.inicio
        ? `<strong class="cifra">${horaTexto(jornadaHoy.inicio)} – ${horaTexto(jornadaHoy.fin)}</strong><small class="secundario">${textoHoras(jornadaHoy.minutos_trabajo)} a trabajar</small>`
        : `<strong class="cifra">${textoHoras(jornadaHoy.minutos_trabajo)}</strong><small class="secundario">a trabajar</small>`)
    : `<strong>${ajustes.icsUrl ? 'Sin turno en el calendario' : 'Añade tu calendario del trabajo en Ajustes'}</strong>`;

  const conError = porEnviar.find((t) => t.error);
  const avisos = [
    ajustes.calendarioError ? `<a class="tarjeta aviso-tarjeta" href="#/calendarios">${icono('aviso')}<span>No se pudo actualizar el calendario. Si la URL ha caducado, pega la nueva en Ajustes › Calendarios.</span></a>` : '',
    conError ? `<div class="tarjeta aviso-tarjeta con-botones">${icono('aviso')}<span><strong>No se ha podido enviar un fichaje</strong>
        ${conError.accion === 'entrada' ? 'Entrada' : 'Salida'} del ${esc(diaLargo(isoDia(new Date(conError.momento))).toLowerCase())} a las ${horaTexto(conError.momento)}. ${esc(sinPrefijo(conError.error))} Si falta, añádelo a mano en el Listado.
        <span class="botones-aviso"><button class="enlace" id="reintentar">Reintentar</button><button class="enlace peligro" id="descartar">Descartar</button></span></span></div>`
      : porEnviar.length ? `<div class="tarjeta aviso-tarjeta">${icono('recargar')}<span>${porEnviar.length === 1 ? 'Hay 1 fichaje guardado' : `Hay ${porEnviar.length} fichajes guardados`} en este dispositivo. Se enviará${porEnviar.length === 1 ? '' : 'n'} al recuperar la conexión.</span></div>`
      : conexion ? '' : `<div class="tarjeta aviso-tarjeta">${icono('info')}<span>Sin conexión. Ves lo último que se cargó y puedes fichar igualmente: se enviará después.</span></div>`
  ].join('');

  contenedor.innerHTML = `
    <div class="pantalla ancha vista-fichar">
      <header class="cabecera">
        <p class="secundario">${esc(diaLargo(dia))}${deNoche ? ' · turno de noche' : ''}</p>
        <h1>Fichar</h1>
      </header>
      ${avisos}
      <div class="panel-fichar">
        <section class="tarjeta turno">
          <span class="etiqueta">${deNoche ? 'Tu turno' : 'Turno de hoy'}</span>
          ${turno}
        </section>

        <section class="zona-fichar ${abierto ? 'en-curso' : ''}">
          <div class="burbuja-marco">
            <svg class="anillo" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="57"/><circle class="avance" cx="60" cy="60" r="57" pathLength="100" stroke-dasharray="0 100"/></svg>
            <button class="boton-fichar ${abierto ? 'salida' : 'entrada'}" id="boton-fichar">
              ${icono(abierto ? 'salir' : 'entrar', { grosor: 2.2 })}
              <span>${abierto ? 'Fichar salida' : 'Fichar entrada'}</span>
            </button>
          </div>
          <p class="situacion"><i></i>${abierto ? 'Turno en curso' : (cerradosHoy.length ? 'Fuera · listo para volver a entrar' : 'Listo para fichar la entrada')}</p>
          ${abierto ? '<p class="cronometro" id="cronometro" role="timer"></p>' : ''}
          <p class="estado">${abierto
            ? `Dentro desde las <strong>${horaTexto(abierto.hora_inicio)}</strong>${abierto.es_festivo ? ' · festivo' : ''}`
            : (cerradosHoy.length ? `${deNoche ? 'En este turno' : 'Hoy'} llevas <strong>${textoHoras(minutosHoyCerrados)}</strong>` : 'Aún no has fichado hoy')}</p>
        </section>

        <div class="lado-fichar">
          ${deHoy.length ? `
            <section><h2 class="titulo-grupo">${deNoche ? 'Este turno' : 'Hoy'}</h2>
            <div class="grupo">
              ${deHoy.map((f) => `
                <a class="fila enlace-fila" href="#/listado?dia=${f.fecha}">
                  <span>${horaTexto(f.hora_inicio)} – ${f.hora_fin ? horaTexto(f.hora_fin) : '…'}
                    <small class="secundario">${f.pendiente ? 'Pendiente de enviar' : esc(f.periodo || f.tipo)}</small></span>
                  <span class="valor">${f.hora_fin ? textoHoras(minutosDeHoras(f.horas_trabajadas)) : 'abierto'}${chevron()}</span>
                </a>`).join('')}
            </div></section>` : ''}

          <section><h2 class="titulo-grupo">Esta semana</h2>
          <div class="grupo">
            <div class="fila columna">
              <div class="fila-interior"><span>Fichado</span><span class="valor"><strong class="cifra">${textoHoras(semanaFichado)}</strong></span></div>
              ${semanaPrevisto ? `<div class="barra"><div style="width:${Math.min(100, Math.round(semanaFichado / semanaPrevisto * 100))}%"></div></div>` : ''}
            </div>
            <div class="fila"><span>Previsto en el calendario</span><span class="valor">${textoHoras(semanaPrevisto)}</span></div>
          </div></section>
          <div id="recordatorio-copia"></div>
        </div>
      </div>
    </div>`;

  if (abierto) {
    const cronometro = $('#cronometro', contenedor);
    const avance = $('.avance', contenedor);
    const objetivo = (jornadaHoy?.minutos_trabajo || 480) * 60;
    const actualizar = () => {
      const segundos = Math.max(0, Math.floor((Date.now() - new Date(abierto.hora_inicio)) / 1000)) + minutosHoyCerrados * 60;
      cronometro.textContent = textoCronometro(segundos);
      avance.setAttribute('stroke-dasharray', `${Math.min(100, segundos / objetivo * 100).toFixed(2)} 100`);
    };
    actualizar();
    reloj = setInterval(() => {
      if (!document.body.contains(cronometro)) { clearInterval(reloj); return; }
      actualizar();
    }, 1000);
  }

  $('#boton-fichar', contenedor).onclick = (e) => pulsar(contenedor, usuario, abierto ? 'salida' : 'entrada', e.currentTarget);
  $('#reintentar', contenedor)?.addEventListener('click', () => enviarPendientes());
  $('#descartar', contenedor)?.addEventListener('click', () => {
    const siguientes = porEnviar.length - porEnviar.indexOf(conError) - 1;
    if (!window.confirm(`Se descartará este fichaje${siguientes ? ` y ${siguientes === 1 ? 'el que hiciste' : `los ${siguientes} que hiciste`} después` : ''}. ¿Seguir?`)) return;
    cola.descartarDesde(usuario, conError.id);
    mostrar(contenedor);
  });

  if (porEnviar.length && !conError) enviarPendientes().catch(() => {});
  if (conexion) recordarCopia(contenedor, ajustes);
}

async function pulsar(contenedor, usuario, accion, boton) {
  const libre = ocupado(boton);
  if (navigator.vibrate) navigator.vibrate(30);
  const toque = { id: crypto.randomUUID(), accion, momento: new Date().toISOString() };
  const refrescar = () => { if (enPantalla(contenedor)) return mostrar(contenedor); };
  const guardarAqui = async () => {
    cola.anadir(usuario, toque);
    aviso(`${accion === 'entrada' ? 'Entrada' : 'Salida'} guardada a las ${horaTexto(toque.momento)}. Se enviará al recuperar la conexión.`, 'espera');
    await refrescar();
  };
  try {
    // Si hay toques pendientes, este va detrás para que lleguen en orden.
    if (cola.pendientes(usuario).length || navigator.onLine === false) { await guardarAqui(); return; }
    let r;
    try {
      r = await api.fichar({ id: toque.id, esperado: accion });
    } catch (error) {
      if (!cola.esFalloDeRed(error)) throw error;
      await guardarAqui();
      return;
    }
    aviso(r.mensaje, 'ok', {
      texto: 'Deshacer',
      hacer: async () => {
        try {
          await api.deshacerFichar(r);
          aviso(r.accion === 'entrada' ? 'Entrada deshecha' : 'Salida deshecha: sigues dentro');
        } catch (error) {
          aviso(mensajeError(error), 'error');
        }
        await refrescar();
      }
    });
    await refrescar();
  } catch (error) {
    aviso(sinPrefijo(mensajeError(error)), 'error');
    if (/^No coincide/.test(error?.message || '')) await refrescar();
  } finally {
    libre();
  }
}

async function recordarCopia(contenedor, ajustes) {
  const texto = await tocaCopia(ajustes);
  const hueco = $('#recordatorio-copia', contenedor);
  if (!texto || !hueco) return;
  hueco.innerHTML = `<div class="tarjeta aviso-tarjeta con-botones suave">${icono('descargar')}<span><strong>Haz una copia de seguridad</strong>${texto}
    <span class="botones-aviso"><button class="enlace" id="copia-ahora">Exportar ahora</button><button class="enlace secundario" id="copia-luego">En una semana</button></span></span></div>`;
  $('#copia-ahora', hueco).onclick = async (e) => {
    const libre = ocupado(e.currentTarget);
    try {
      await exportarCopia();
      aviso('Copia exportada');
      hueco.innerHTML = '';
    } catch (error) {
      aviso(mensajeError(error), 'error');
    } finally {
      libre();
    }
  };
  $('#copia-luego', hueco).onclick = async () => {
    hueco.innerHTML = '';
    await api.guardarAjustes({ copiaPospuesta: new Date(Date.now() + 7 * 86400000).toISOString() }).catch(() => {});
  };
}
