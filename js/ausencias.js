// Permisos y ausencias justificadas: días enteros (inicio y fin vacíos) o un
// rato de un turno. Son cosa de pocas veces al año: la app no avisa de nada.
import * as api from './api.js';
import {
  $, esc, aviso, abrirHoja, confirmar, isoDia, deIsoDia, sumarDias, hoyIso,
  horaTexto, horaInput, textoHoras, mensajeError
} from './util.js';

export const COLOR_AUSENCIA = '#A2845E';

// Motivo y si cuenta como horas trabajadas (de serie). Se pueden añadir más.
const MOTIVOS = [
  { nombre: 'Visita médica', cuenta: true },
  { nombre: 'Enfermedad de corta duración', cuenta: true },
  { nombre: 'Enfermedad de larga duración', cuenta: true },
  { nombre: 'Duelo', cuenta: true },
  { nombre: 'Otro permiso', cuenta: true }
];

export const motivos = (ajustes) => [...MOTIVOS, ...(ajustes?.motivosAusencia ?? [])];
export const diaEntero = (a) => !a.inicio;
export const enDia = (ausencias, dia) => ausencias.filter((a) => a.desde <= dia && a.hasta >= dia);

const minutosRato = (a) => Math.max(Math.round((new Date(a.fin) - new Date(a.inicio)) / 60000), 0);

/**
 * Minutos de permiso de un día. previsto: del turno (null si no había);
 * fichado: lo ya trabajado, para no contar dos veces. Lo futuro aún no cuenta.
 */
export function minutosPermiso({ ausencias, dia, previsto, fichado = 0, abierto = false, ahora = new Date() }) {
  const activas = enDia(ausencias, dia).filter((a) => (diaEntero(a) ? dia <= isoDia(ahora) : new Date(a.fin) <= ahora));
  let hueco = previsto == null || abierto ? Infinity : Math.max(previsto - fichado, 0);
  let minutos = 0;
  // Primero los ratos, con su duración; un día entero cubre lo que quede.
  for (const a of [...activas].sort((x, y) => diaEntero(x) - diaEntero(y))) {
    const suyos = Math.min(diaEntero(a) ? (previsto == null ? 0 : hueco) : minutosRato(a), hueco);
    if (!Number.isFinite(suyos)) continue;
    hueco -= suyos;
    if (a.cuenta) minutos += suyos;
  }
  return { minutos, hay: activas.length > 0 && previsto != null || activas.some((a) => !diaEntero(a)) };
}

/** «Visita médica · 10:00 – 12:00» o «Duelo · 3–4 dic». */
export function textoCuando(a) {
  if (!diaEntero(a)) return `${horaTexto(a.inicio)} – ${horaTexto(a.fin)} · ${textoHoras(minutosRato(a))}`;
  const corto = (d) => deIsoDia(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '');
  return a.desde === a.hasta ? 'Día completo' : `Del ${corto(a.desde)} al ${corto(a.hasta)}`;
}

export function filaAusencia(a, { conDia = false } = {}) {
  const cuando = conDia && !diaEntero(a)
    ? `${deIsoDia(a.desde).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')} · ${textoCuando(a)}`
    : textoCuando(a);
  return `<button type="button" class="fila enlace-fila" data-ausencia="${a.id}">
    <span><span><i class="marca-ausencia"></i>${esc(a.motivo)}</span><small class="secundario">${esc(cuando)}${a.nota ? ` · ${esc(a.nota)}` : ''}${a.cuenta ? '' : ' · no cuenta como trabajado'}</small></span>
    <span class="valor acento">Editar</span></button>`;
}

/** El hueco más largo entre una salida y la entrada siguiente del día. */
function huecoDe(fichajes) {
  const tramos = fichajes.filter((f) => f.hora_inicio && f.tipo !== 'Complementarias')
    .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));
  let mejor = null;
  for (let i = 1; i < tramos.length; i++) {
    const inicio = tramos[i - 1].hora_fin, fin = tramos[i].hora_inicio;
    if (inicio && (!mejor || new Date(fin) - new Date(inicio) > new Date(mejor.fin) - new Date(mejor.inicio))) mejor = { inicio, fin };
  }
  return mejor;
}

export async function hojaAusencia({ ausencia = null, dia = hoyIso(), fichajes = [], jornada = null, alGuardar }) {
  const ajustes = await api.leerAjustes();
  const lista = motivos(ajustes);
  const hueco = ausencia ? null : huecoDe(fichajes);
  const a = ausencia ?? { desde: dia, hasta: dia, motivo: lista[0].nombre, cuenta: lista[0].cuenta, ...(hueco ?? {}) };
  if (!lista.some((m) => m.nombre === a.motivo)) lista.push({ nombre: a.motivo, cuenta: a.cuenta });
  let rato = !!a.inicio;

  const { hoja, cerrar } = abrirHoja(ausencia ? 'Editar permiso' : 'Permiso o ausencia', `
    <form id="form-ausencia">
      <div class="segmentos">
        <button type="button" data-clase="rato">Unas horas</button>
        <button type="button" data-clase="dias">Días completos</button>
      </div>
      <div class="grupo formulario">
        <label class="fila"><span>Motivo</span><select name="motivo">
          ${lista.map((m) => `<option ${m.nombre === a.motivo ? 'selected' : ''}>${esc(m.nombre)}</option>`).join('')}
          <option value="">Añadir motivo…</option></select></label>
        <label class="fila" id="fila-nuevo" hidden><span>Nombre</span><input type="text" name="nuevo" placeholder="Motivo nuevo"></label>
        <label class="fila"><span id="rotulo-desde"></span><input type="date" name="desde" value="${a.desde}" required></label>
        <label class="fila" data-solo="dias"><span>Hasta</span><input type="date" name="hasta" value="${a.hasta}"></label>
        <label class="fila" data-solo="rato"><span>Desde las</span><input type="time" name="inicio" value="${horaInput(a.inicio)}"></label>
        <label class="fila" data-solo="rato"><span>Hasta las</span><input type="time" name="fin" value="${horaInput(a.fin)}"></label>
        <label class="fila"><span>Cuenta como trabajado</span><input type="checkbox" class="interruptor" name="cuenta" ${a.cuenta ? 'checked' : ''}></label>
        <label class="fila columna"><span>Nota</span><textarea name="nota" rows="2">${esc(a.nota || '')}</textarea></label>
      </div>
      ${hueco ? '<p class="pie">He puesto las horas del hueco que hay entre tus fichajes. Cámbialas si no son esas.</p>' : ''}
      <button class="boton principal ancho" type="submit">Guardar</button>
      ${ausencia ? '<button class="boton peligro ancho" type="button" id="quitar">Quitar</button>' : ''}
    </form>`);

  const f = $('#form-ausencia', hoja);
  const pintarClase = () => {
    for (const b of f.querySelectorAll('[data-clase]')) b.classList.toggle('activo', (b.dataset.clase === 'rato') === rato);
    for (const x of f.querySelectorAll('[data-solo]')) x.hidden = (x.dataset.solo === 'rato') !== rato;
    $('#rotulo-desde', f).textContent = rato ? 'Día' : 'Desde';
  };
  for (const b of f.querySelectorAll('[data-clase]')) b.onclick = () => { rato = b.dataset.clase === 'rato'; pintarClase(); };
  pintarClase();
  f.elements.motivo.onchange = (e) => {
    $('#fila-nuevo', f).hidden = !!e.target.value;
    const m = lista.find((x) => x.nombre === e.target.value);
    if (m) f.elements.cuenta.checked = m.cuenta;
  };

  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = f.elements;
    const motivo = (v.motivo.value || v.nuevo.value).trim();
    if (!motivo) return aviso('Escribe el nombre del motivo.', 'error');
    const desde = v.desde.value;
    let hasta = rato ? desde : v.hasta.value || desde;
    if (hasta < desde) hasta = desde;
    let inicio = null, fin = null;
    if (rato) {
      if (!v.inicio.value || !v.fin.value) return aviso('Pon las dos horas.', 'error');
      const hora = (texto) => new Date(`${desde}T${texto}:00`);
      inicio = hora(v.inicio.value);
      fin = hora(v.fin.value);
      // Turnos de noche: las horas de madrugada son del día siguiente.
      if (jornada?.inicio && new Date(jornada.inicio) - inicio > 4 * 3600000) { inicio = sumarDias(inicio, 1); fin = sumarDias(fin, 1); }
      if (fin <= inicio) fin = sumarDias(fin, 1);
    }
    try {
      const cuenta = v.cuenta.checked;
      if (!v.motivo.value && !lista.some((m) => m.nombre === motivo)) {
        await api.guardarAjustes({ motivosAusencia: [...(ajustes.motivosAusencia ?? []), { nombre: motivo, cuenta }] });
      }
      await api.guardarAusencia({
        ...(ausencia ? { id: ausencia.id } : {}), desde, hasta, motivo, cuenta,
        inicio: inicio?.toISOString() ?? null, fin: fin?.toISOString() ?? null,
        nota: v.nota.value.trim() || null
      });
      cerrar();
      aviso('Guardado');
      alGuardar?.(desde);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#quitar', f)?.addEventListener('click', async () => {
    if (!confirmar('¿Quitar este permiso?')) return;
    try {
      await api.borrarAusencia(ausencia.id);
      cerrar();
      aviso('Quitado');
      alGuardar?.(ausencia.desde);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  });
}
