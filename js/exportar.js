// Exportar a la app Calendario: un archivo .ics para importarlo una vez.
// (La suscripción que se actualiza sola la sirve la base de datos:
// función calendario_ics en supabase/schema.sql.)
import * as api from './api.js';
import { mapaFestivos } from './calendario.js';
import { isoDia, deIsoDia, sumarDias } from './util.js';
import { TIPOS_DIA_LIBRE } from './calculos.js';

const utc = (f) => new Date(f).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const fechaIcs = (dia) => dia.replaceAll('-', '');
const texto = (t) => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/** Corta las líneas largas como pide el formato (75 bytes). */
function doblar(linea) {
  const bytes = new TextEncoder().encode(linea);
  if (bytes.length <= 75) return linea;
  const partes = [];
  let actual = '';
  let largo = 0;
  for (const c of linea) {
    const n = new TextEncoder().encode(c).length;
    if (largo + n > (partes.length ? 74 : 75)) {
      partes.push(actual);
      actual = '';
      largo = 0;
    }
    actual += c;
    largo += n;
  }
  partes.push(actual);
  return partes.join('\r\n ');
}

export async function crearIcs(opciones) {
  const hoy = new Date();
  const desde = isoDia(new Date(hoy.getFullYear() - 1, hoy.getMonth(), 1));
  const hasta = isoDia(new Date(hoy.getFullYear() + 1, 11, 31));
  const [jornadas, libres, personalizados, fichajes, ajustes] = await Promise.all([
    opciones.turnos ? api.jornadasEntre(desde, hasta) : [],
    opciones.libres ? api.diasLibresEntre(desde, hasta) : [],
    opciones.festivos ? api.festivosEntre(desde, hasta) : [],
    opciones.fichajes ? api.fichajesEntre(desde, hasta) : [],
    api.leerAjustes()
  ]);
  const sello = utc(new Date());
  const l = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TimiCal//Web//ES', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', 'X-WR-CALNAME:TimiCal'];
  const todoElDia = (uid, dia, titulo) => l.push('BEGIN:VEVENT', `UID:${uid}@timical`, `DTSTAMP:${sello}`,
    `DTSTART;VALUE=DATE:${fechaIcs(dia)}`, `DTEND;VALUE=DATE:${fechaIcs(isoDia(sumarDias(deIsoDia(dia), 1)))}`,
    `SUMMARY:${texto(titulo)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');

  for (const j of jornadas) {
    if (!j.inicio || !j.fin) continue;
    l.push('BEGIN:VEVENT', `UID:turno-${j.fecha}@timical`, `DTSTAMP:${sello}`,
      `DTSTART:${utc(j.inicio)}`, `DTEND:${utc(j.fin)}`, 'SUMMARY:Turno', 'END:VEVENT');
  }
  for (const d of libres) todoElDia(`libre-${d.tipo}-${d.fecha}`, d.fecha, TIPOS_DIA_LIBRE[d.tipo]);
  if (opciones.festivos) {
    for (const [dia, nombre] of mapaFestivos(ajustes, personalizados)) {
      if (dia >= desde && dia <= hasta) todoElDia(`festivo-${dia}`, dia, nombre);
    }
  }
  for (const f of fichajes) {
    if (!f.hora_inicio || !f.hora_fin) continue;
    l.push('BEGIN:VEVENT', `UID:fichaje-${f.id}@timical`, `DTSTAMP:${sello}`,
      `DTSTART:${utc(f.hora_inicio)}`, `DTEND:${utc(f.hora_fin)}`,
      `SUMMARY:${texto(`Fichado · ${f.periodo || f.tipo}`)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  }
  l.push('END:VCALENDAR');
  return l.map(doblar).join('\r\n') + '\r\n';
}

/** Comparte o descarga un archivo (en el iPhone abre la hoja de compartir). */
export async function compartirArchivo(contenido, nombre, tipo) {
  const archivo = new File([contenido], nombre, { type: tipo });
  if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: nombre });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
