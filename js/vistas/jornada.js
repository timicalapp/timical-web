// Jornada y normas (Views/Ajustes/JornadaLaboralView.swift): tu jornada
// semanal con su historial, tus días libres fijos y las normas que comprueba
// «Revisar turnos». También cómo son los trimestres.
import * as api from '../api.js';
import { icono } from '../iconos.js';
import { tramosDe, nombresDias, DIAS_SEMANA, nombreDia, textoHorasAviso, isoApp } from '../revision.js';
import { CALENDARIO_SEMANAS } from '../periodo.js';
import { $, $$, esc, aviso, abrirHoja, confirmar, hoyIso, deIsoDia, mensajeError } from '../util.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre'];

function fechaLarga(dia) {
  return deIsoDia(dia).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
}

const horasTexto = (h) => textoHorasAviso(Math.round(h * 60));

export async function mostrar(contenedor) {
  const ajustes = await api.leerAjustes({ forzar: true });
  const tramos = tramosDe(ajustes);
  const descanso = ajustes.descansoMinimoHoras ?? 12;
  const turnoMinimo = ajustes.turnoMinimoHoras ?? 5;
  const fiscal = ajustes.mesInicioFiscal ?? CALENDARIO_SEMANAS;

  contenedor.innerHTML = `
    <div class="pantalla">
      <div class="barra-nav"><a class="volver" href="javascript:history.back()">${icono('izquierda', { tam: 22, grosor: 2.4 })}Atrás</a></div>
      <h1>Jornada y normas</h1>

      <h2 class="titulo-grupo">Tu jornada</h2>
      <div class="grupo">
        ${tramos.length ? [...tramos].reverse().map((t) => `
          <button class="fila enlace-fila" data-tramo="${esc(t.id)}">
            <span><strong>${horasTexto(t.horasSemanales)} a la semana</strong>
              <small class="secundario">Desde el ${esc(fechaLarga(t.dia))}</small>
              <small class="secundario">Libre fijo: ${esc(nombresDias(t.diasFijos ?? []))} · ${t.diasLibresSemana} días libres por semana</small></span>
            <span class="valor">${icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' })}</span>
          </button>`).join('') : '<div class="fila"><span class="secundario">Todavía no has puesto tu jornada.</span></div>'}
      </div>
      <button class="boton ancho" id="nuevo-tramo">${icono('mas')}${tramos.length ? 'Mi jornada cambia desde…' : 'Poner mi jornada'}</button>
      <p class="pie">Si te cambian la jornada o te dan horas, añade una nueva desde ese día: las semanas anteriores se siguen revisando con la que tenías.</p>

      <h2 class="titulo-grupo">Normas que se comprueban</h2>
      <div class="grupo formulario">
        <div class="fila"><span>Descanso entre turnos</span>
          <span class="paso"><button type="button" data-paso="descanso" data-delta="-0.5" aria-label="Menos">${icono('menos')}</button>
          <strong id="v-descanso">${horasTexto(descanso)}</strong>
          <button type="button" data-paso="descanso" data-delta="0.5" aria-label="Más">${icono('mas')}</button></span></div>
        <div class="fila"><span>Turno mínimo</span>
          <span class="paso"><button type="button" data-paso="turno" data-delta="-0.5" aria-label="Menos">${icono('menos')}</button>
          <strong id="v-turno">${horasTexto(turnoMinimo)}</strong>
          <button type="button" data-paso="turno" data-delta="0.5" aria-label="Más">${icono('mas')}</button></span></div>
      </div>
      <p class="pie">Descanso: horas mínimas desde que acaba un turno hasta que empieza el siguiente. Turno mínimo: los turnos más cortos se avisan (por ejemplo, porque no dan derecho a ticket restaurant).</p>

      <h2 class="titulo-grupo">Trimestres</h2>
      <div class="grupo formulario">
        <label class="fila"><span>Cómo son</span>
          <select id="fiscal">
            <option value="0" ${fiscal === 0 ? 'selected' : ''}>Fiscal por semanas</option>
            ${MESES.map((m, i) => `<option value="${i + 1}" ${fiscal === i + 1 ? 'selected' : ''}>${i === 0 ? 'Naturales' : `Desde ${m}`}</option>`).join('')}
          </select></label>
      </div>
      <p class="pie">El año fiscal por semanas termina el último sábado de septiembre y cada trimestre tiene 13 semanas.</p>
    </div>`;

  const valores = { descanso, turno: turnoMinimo };
  const limites = { descanso: [6, 24], turno: [0.5, 12] };
  for (const b of $$('[data-paso]', contenedor)) {
    b.onclick = async (e) => {
      e.preventDefault();
      const k = b.dataset.paso;
      const [min, max] = limites[k];
      valores[k] = Math.min(max, Math.max(min, valores[k] + Number(b.dataset.delta)));
      $(`#v-${k}`, contenedor).textContent = horasTexto(valores[k]);
      await api.guardarAjustes(k === 'descanso' ? { descansoMinimoHoras: valores[k] } : { turnoMinimoHoras: valores[k] });
    };
  }
  $('#fiscal', contenedor).onchange = async (e) => {
    await api.guardarAjustes({ mesInicioFiscal: Number(e.target.value) });
    aviso('Guardado');
  };

  $('#nuevo-tramo', contenedor).onclick = () => {
    const ultimo = tramos[tramos.length - 1];
    editarTramo(contenedor, {
      id: crypto.randomUUID().toUpperCase(), dia: hoyIso(),
      horasSemanales: ultimo?.horasSemanales ?? 30,
      diasFijos: [...(ultimo?.diasFijos ?? [])],
      diasLibresSemana: ultimo?.diasLibresSemana ?? 2
    }, true);
  };
  for (const b of $$('[data-tramo]', contenedor)) {
    b.onclick = () => editarTramo(contenedor, { ...tramos.find((t) => t.id === b.dataset.tramo) }, false);
  }
}

function editarTramo(contenedor, tramo, nuevo) {
  const { hoja, cerrar } = abrirHoja(nuevo ? 'Nueva jornada' : 'Jornada', `
    <form id="form-tramo">
      <div class="grupo formulario">
        <label class="fila"><span>Desde</span><input type="date" name="desde" value="${tramo.dia}" required></label>
        <label class="fila"><span>Horas a la semana</span><input type="number" inputmode="decimal" name="horas" value="${tramo.horasSemanales}" min="1" max="60" step="0.5" class="numero"></label>
        <label class="fila"><span>Días libres por semana</span><input type="number" inputmode="numeric" name="libres" value="${tramo.diasLibresSemana}" min="0" max="7" step="1" class="numero"></label>
      </div>
      <h2 class="titulo-grupo">Días libres fijos (0, 1 o 2)</h2>
      <div class="grupo formulario">
        ${DIAS_SEMANA.map((d) => `
          <label class="fila"><span>${nombreDia(d)[0].toUpperCase()}${nombreDia(d).slice(1)}</span>
            <input type="checkbox" class="interruptor" name="fijo" value="${d}" ${(tramo.diasFijos ?? []).includes(d) ? 'checked' : ''}></label>`).join('')}
      </div>
      <button class="boton principal ancho" type="submit">Guardar</button>
      ${nuevo ? '' : '<button class="boton peligro ancho" type="button" id="borrar-tramo">Borrar esta jornada</button>'}
    </form>`);

  const casillas = $$('input[name=fijo]', hoja);
  for (const c of casillas) {
    c.onchange = () => {
      if (casillas.filter((x) => x.checked).length > 2) {
        c.checked = false;
        aviso('Como mucho 2 días libres fijos.', 'error');
      }
    };
  }

  const guardarLista = async (cambiar) => {
    const ajustes = await api.leerAjustes({ forzar: true });
    const lista = cambiar(ajustes.jornadaTramos ?? []);
    lista.sort((a, b) => String(a.desde).localeCompare(String(b.desde)));
    await api.guardarAjustes({ jornadaTramos: lista });
  };

  $('#form-tramo', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const dia = String(datos.get('desde'));
    const guardado = {
      id: tramo.id,
      desde: isoApp(dia),
      horasSemanales: Number(datos.get('horas')) || 30,
      diasFijos: datos.getAll('fijo').map(Number),
      diasLibresSemana: Math.round(Number(datos.get('libres')) || 0)
    };
    try {
      // Un solo tramo por día de inicio.
      await guardarLista((lista) => [
        ...lista.filter((t) => t.id !== guardado.id && new Date(t.desde).toDateString() !== deIsoDia(dia).toDateString()),
        guardado
      ]);
      cerrar();
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  $('#borrar-tramo', hoja)?.addEventListener('click', async () => {
    if (!confirmar('¿Borrar esta jornada?')) return;
    await guardarLista((lista) => lista.filter((t) => t.id !== tramo.id));
    cerrar();
    mostrar(contenedor);
  });
}
