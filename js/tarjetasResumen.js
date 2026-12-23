// Las tarjetas del Resumen (Services/TarjetasResumen.swift). El orden y las
// ocultas se guardan en ajustesApp con las claves de la app ("horas,dias,…"),
// así viajan en la copia de seguridad en los dos sentidos.
export const CLAVE_ORDEN = 'resumen.tarjetas.orden';
export const CLAVE_OCULTAS = 'resumen.tarjetas.ocultas';

/** Tipo de dato: da el color y la etiqueta de la tarjeta. */
export const CATEGORIAS = { horas: 'Horas', dias: 'Días y turnos', avisos: 'Avisos', objetivo: 'Objetivo del año' };

/** Todas las de la app, en su orden inicial. web: false = aún no está en la web. */
export const TARJETAS = [
  { id: 'cambiosHorario', titulo: 'Cambios de horario', icono: 'recargar',
    categoria: 'avisos', explica: 'Turnos que han cambiado, añadido o quitado en tu calendario del trabajo.' },
  { id: 'revisar', titulo: 'Para revisar', icono: 'aviso',
    categoria: 'avisos', explica: 'Días sin jornada prevista o con un fichaje sin cerrar.' },
  { id: 'horas', titulo: 'Horas y diferencia (Overtime)', icono: 'reloj',
    categoria: 'horas', explica: 'Lo que has trabajado y cuánto te sobra o falta respecto a lo previsto.' },
  { id: 'comparativa', titulo: 'Por semanas / por meses', icono: 'grafico',
    categoria: 'horas', explica: 'Horas de cada semana y su diferencia con lo previsto.' },
  { id: 'dias', titulo: 'Días y racha más larga', icono: 'calendario',
    categoria: 'dias', explica: 'Cuántos días has trabajado y cuántos seguidos sin descansar.' },
  { id: 'horario', titulo: 'Horario', icono: 'entrar',
    categoria: 'dias', explica: 'A qué hora sueles entrar y salir, de media.' },
  { id: 'turnos', titulo: 'Mañanas y tardes', icono: 'sol',
    categoria: 'dias', explica: 'Reparto de tus turnos; es tarde si empieza a las 12:00 o después.' },
  { id: 'diaSemana', titulo: 'Por día de la semana', icono: 'lista',
    categoria: 'dias', explica: 'Horas que haces de media cada día de la semana.' },
  { id: 'complementarias', titulo: 'Complementarias / extra', icono: 'mas',
    categoria: 'horas', explica: 'Horas aparte: no suman en lo fichado ni en el Overtime.' },
  { id: 'avisosDescanso', titulo: 'Avisos de descanso', icono: 'cama',
    categoria: 'avisos', explica: 'Veces que no se han cumplido tus límites de descanso o jornada.' },
  { id: 'objetivoAnual', titulo: 'Objetivo anual de horas', icono: 'check', soloAnual: true,
    categoria: 'objetivo', explica: 'Horas fichadas este año frente a tu objetivo de Ajustes.' },
  { id: 'prevision', titulo: '¿Llegarás al objetivo?', icono: 'flecha', soloAnual: true,
    categoria: 'objetivo', explica: 'Estimación de cómo acabarás el año.' },
  { id: 'festivosObjetivo', titulo: 'Festivos del objetivo', icono: 'chincheta', soloAnual: true,
    categoria: 'objetivo', explica: 'Festivos trabajados frente a tu objetivo del año.' },
  { id: 'diasLibres', titulo: 'Vacaciones y días libres', icono: 'sol', soloAnual: true,
    categoria: 'objetivo', explica: 'Días ya disfrutados del total que te corresponde.' }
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
