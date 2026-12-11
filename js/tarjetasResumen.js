// Las tarjetas del Resumen (Services/TarjetasResumen.swift). El orden y las
// ocultas se guardan en ajustesApp con las claves de la app ("horas,dias,…"),
// así viajan en la copia de seguridad en los dos sentidos.
export const CLAVE_ORDEN = 'resumen.tarjetas.orden';
export const CLAVE_OCULTAS = 'resumen.tarjetas.ocultas';

/** Todas las de la app, en su orden inicial. web: false = aún no está en la web. */
export const TARJETAS = [
  { id: 'cambiosHorario', titulo: 'Cambios de horario', icono: 'recargar', web: false },
  { id: 'revisar', titulo: 'Para revisar', icono: 'aviso' },
  { id: 'horas', titulo: 'Horas y diferencia (Overtime)', icono: 'reloj' },
  { id: 'comparativa', titulo: 'Por semanas / por meses', icono: 'grafico' },
  { id: 'dias', titulo: 'Días y racha más larga', icono: 'calendario' },
  { id: 'horario', titulo: 'Horario', icono: 'entrar' },
  { id: 'turnos', titulo: 'Mañanas y tardes', icono: 'sol' },
  { id: 'diaSemana', titulo: 'Por día de la semana', icono: 'lista' },
  { id: 'complementarias', titulo: 'Complementarias / extra', icono: 'mas' },
  { id: 'avisosDescanso', titulo: 'Avisos de descanso', icono: 'cama', web: false },
  { id: 'objetivoAnual', titulo: 'Objetivo anual de horas', icono: 'check', soloAnual: true },
  { id: 'prevision', titulo: '¿Llegarás al objetivo?', icono: 'flecha', soloAnual: true },
  { id: 'festivosObjetivo', titulo: 'Festivos del objetivo', icono: 'chincheta', soloAnual: true },
  { id: 'diasLibres', titulo: 'Vacaciones y días libres', icono: 'sol', soloAnual: true }
];

const porId = new Map(TARJETAS.map((t) => [t.id, t]));

/** El orden guardado; las que falten van detrás de la que tienen delante en el orden inicial. */
export function ordenadas(texto = '') {
  const r = [];
  for (const id of String(texto).split(',')) if (porId.has(id) && !r.includes(id)) r.push(id);
  TARJETAS.forEach((t, i) => {
    if (r.includes(t.id)) return;
    if (i === 0) r.unshift(t.id);
    else {
      const ant = r.indexOf(TARJETAS[i - 1].id);
      if (ant >= 0) r.splice(ant + 1, 0, t.id); else r.push(t.id);
    }
  });
  return r.map((id) => porId.get(id));
}

export const ocultas = (texto = '') => new Set(String(texto).split(',').filter((id) => porId.has(id)));

export function deAjustes(ajustes) {
  const app = ajustes.ajustesApp ?? {};
  return { orden: ordenadas(app[CLAVE_ORDEN]), ocultas: ocultas(app[CLAVE_OCULTAS]) };
}
