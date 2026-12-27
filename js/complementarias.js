// Horas complementarias: la parte de un turno que la empresa paga aparte. Se
// apunta cuántas, no cuáles. Un fichaje de tipo «Complementarias» lo es entero.
import * as api from './api.js';
import { $, esc, aviso, abrirHoja, diaCorto, textoHoras, minutosDeHoras, mensajeError } from './util.js';

const cerrado = (f) => !(f.hora_inicio && !f.hora_fin);
const total = (f) => (cerrado(f) ? minutosDeHoras(f.horas_trabajadas) : 0);

/** Minutos complementarios de un fichaje cerrado. */
export const minutosComp = (f) => (f.tipo === 'Complementarias' ? total(f) : Math.min(f.minutos_complementarios || 0, total(f)));

/** Minutos que sí cuentan como horas normales. */
export const minutosOrdinarios = (f) => total(f) - minutosComp(f);

/**
 * Lo previsto de un día, sin las horas complementarias que iban dentro del
 * turno. Las que se han hecho además del turno no le restan nada.
 */
export function previstoOrdinario(previsto, delDia) {
  if (previsto == null) return null;
  const normales = delDia.filter((f) => f.tipo !== 'Complementarias' && cerrado(f));
  const comp = normales.reduce((s, f) => s + minutosComp(f), 0);
  const fichado = normales.reduce((s, f) => s + total(f), 0);
  const dentro = Math.max(0, Math.min(comp, comp - Math.max(0, fichado - previsto)));
  return Math.max(0, previsto - dentro);
}

/** Los fichajes de un día a los que se les puede apuntar una parte. */
export const conParte = (delDia) => delDia.filter((f) => f.tipo !== 'Complementarias' && f.hora_fin);

/** Hoja para decir cuántas horas de un día son complementarias. */
export function hojaComplementarias({ dia, fichajes, alGuardar }) {
  const lista = conParte(fichajes).sort((a, b) => String(b.hora_inicio).localeCompare(String(a.hora_inicio)));
  const fichado = lista.reduce((s, f) => s + total(f), 0);
  const actual = lista.reduce((s, f) => s + minutosComp(f), 0);
  const { hoja, cerrar } = abrirHoja('Horas complementarias', `
    <form id="form-comp">
      <div class="grupo formulario">
        <div class="fila"><span>${esc(diaCorto(dia))}</span><span class="valor">${textoHoras(fichado)} fichadas</span></div>
        <label class="fila"><span>Horas</span><input type="number" class="numero" name="horas" min="0" max="24" step="any" inputmode="decimal" value="${Math.floor(actual / 60)}"></label>
        <label class="fila"><span>Minutos</span><input type="number" class="numero" name="minutos" min="0" max="59" inputmode="numeric" value="${actual % 60}"></label>
      </div>
      <p class="pie">Cuántas de las horas fichadas ese día son complementarias. Se cuentan aparte: no suman a las horas reales.</p>
      <button type="button" class="boton ancho" id="todas">Todas las del día</button>
      <button class="boton principal ancho" type="submit">Guardar</button>
    </form>`);

  const poner = (m) => {
    $('input[name=horas]', hoja).value = Math.floor(m / 60);
    $('input[name=minutos]', hoja).value = m % 60;
  };
  $('#todas', hoja).onclick = () => poner(fichado);

  $('#form-comp', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = new FormData(e.target);
    const pedido = Math.round(Number(datos.get('horas') || 0) * 60 + Number(datos.get('minutos') || 0));
    if (pedido < 0 || pedido > fichado) return aviso(`Ese día hay ${textoHoras(fichado)} fichadas.`, 'error');
    let quedan = pedido;
    try {
      // Se reparten empezando por el último tramo.
      for (const f of lista) {
        const parte = Math.min(quedan, total(f));
        quedan -= parte;
        if (parte !== (f.minutos_complementarios || 0)) await api.guardarFichaje({ id: f.id, minutos_complementarios: parte });
      }
      cerrar();
      aviso('Guardado');
      alGuardar();
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}
