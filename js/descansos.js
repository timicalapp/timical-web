// Descanso de cada turno: lo que se resta a la duración del turno para saber
// las horas a trabajar. Va por fechas: cada cambio vale desde su día, y los
// turnos anteriores se siguen contando con la regla que tenían.
//
// Se guarda en ajustesApp (como texto), así viaja en las copias de seguridad.
export const CLAVE = 'jornada.descansos';

export const TIPOS = [
  { id: 'corto', titulo: 'Turnos de hasta 6 h' },
  { id: 'medio', titulo: 'De más de 6 h y hasta 8 h' },
  { id: 'largo', titulo: 'De más de 8 h' }
];
export const DE_SERIE = { corto: 0, medio: 30, largo: 60 };
export const MAXIMO = 240;

const tipoDe = (duracion) => (duracion <= 360 ? 'corto' : duracion <= 480 ? 'medio' : 'largo');
const valido = (n) => Number.isInteger(n) && n >= 0 && n <= MAXIMO;

/** Los cambios guardados, por fecha: [{ desde: 'AAAA-MM-DD', corto, medio, largo }] (minutos). */
export function reglas(ajustes) {
  let lista;
  try { lista = JSON.parse(ajustes?.ajustesApp?.[CLAVE] ?? '[]'); } catch { lista = []; }
  return (Array.isArray(lista) ? lista : [])
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r?.desde) && TIPOS.every((t) => valido(r[t.id])))
    .sort((a, b) => a.desde.localeCompare(b.desde));
}

/** La regla que vale un día. */
export function reglaPara(dia, lista) {
  let r = DE_SERIE;
  for (const x of lista) if (x.desde <= dia) r = x;
  return r;
}

/** Minutos a trabajar de un turno, ya sin el descanso. */
export function minutosTrabajo(duracion, dia, lista) {
  return Math.max(0, duracion - reglaPara(dia, lista)[tipoDe(duracion)]);
}

/** Las jornadas guardadas que cambian con estas reglas, ya corregidas. */
export function recalcular(jornadas, lista) {
  const r = [];
  for (const j of jornadas) {
    if (j.minutos_evento == null) continue; // importada solo con las horas a trabajar
    const minutos = minutosTrabajo(j.minutos_evento, j.fecha, lista);
    if (minutos !== j.minutos_trabajo) r.push({ ...j, minutos_trabajo: minutos });
  }
  return r;
}
