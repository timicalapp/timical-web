// PDF de una revisión de turnos (como el informe de la app), generado en
// el propio dispositivo y compartido con la hoja de compartir.
import { CATEGORIAS, idAviso, textoDia, textoTramo, textoMomento, textoHorasAviso, rachaMaxima, diaDe } from './revision.js';
import { textoHoras } from './util.js';

const JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm';

// Las fuentes estándar del PDF solo tienen caracteres latinos básicos.
const limpio = (t) => String(t ?? '')
  .replace(/[−–—]/g, '-').replace(/→/g, '->').replace(/…/g, '...')
  .replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x20-\xff\n]/g, '');

export async function pdfRevision(r, revisados) {
  const { jsPDF } = await import(JSPDF);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const ancho = 210, margen = 16, util = ancho - margen * 2;
  let y = 18;

  const azul = [43, 59, 178], gris = [110, 110, 115], negro = [20, 20, 20];
  const salto = (alto) => {
    if (y + alto > 282) { doc.addPage(); y = 18; }
  };
  const texto = (t, { tam = 10, color = negro, negrita = false, sangria = 0, despues = 1.5 } = {}) => {
    doc.setFont('helvetica', negrita ? 'bold' : 'normal');
    doc.setFontSize(tam);
    doc.setTextColor(...color);
    const lineas = doc.splitTextToSize(limpio(t), util - sangria);
    const alto = lineas.length * tam * 0.42;
    salto(alto);
    doc.text(lineas, margen + sangria, y + tam * 0.35);
    y += alto + despues;
  };
  const seccion = (t, color = azul) => {
    y += 4;
    salto(12);
    texto(t.toUpperCase(), { tam: 9, color, negrita: true, despues: 1 });
    doc.setDrawColor(220, 220, 225);
    doc.line(margen, y, ancho - margen, y);
    y += 2.5;
  };
  const fila = (izq, der) => {
    salto(6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(...negro);
    doc.text(limpio(izq), margen, y + 3.5);
    doc.setFont('helvetica', 'bold');
    doc.text(limpio(String(der)), ancho - margen, y + 3.5, { align: 'right' });
    y += 6;
  };

  const d = r.detalle;
  const pendientes = d.avisos.filter((a) => !revisados.has(idAviso(a)));

  texto('TimiCal · Revisión de turnos', { tam: 9, color: gris });
  texto(r.titulo, { tam: 20, negrita: true, despues: 1 });
  if (r.subtitulo) texto(r.subtitulo, { tam: 10, color: gris, despues: 0.5 });
  texto(`${(r.turnos ?? []).length} turnos · revisado el ${textoMomento(r.hecha)}`, { tam: 10, color: gris });
  y += 2;
  texto(pendientes.length ? `${pendientes.length} cosa${pendientes.length === 1 ? '' : 's'} que revisar` : 'Todo correcto',
    { tam: 13, negrita: true, color: pendientes.length ? [200, 110, 0] : [31, 140, 80] });

  if (d.anterior) {
    seccion(`Cambios desde la revisión del ${textoMomento(d.anterior)}`);
    if (!d.cambios.length) texto('Ningún cambio en tus turnos.');
    for (const c of d.cambios) {
      const antes = c.antesInicio ? textoTramo(c.antesInicio, c.antesFin) : 'sin turno';
      const despues = c.despuesInicio ? textoTramo(c.despuesInicio, c.despuesFin) : 'sin turno';
      fila(textoDia(c.dia), `${antes} -> ${despues}`);
    }
  }

  for (const c of CATEGORIAS) {
    const lista = pendientes.filter((a) => a.categoria === c.id).sort((a, b) => a.dia.localeCompare(b.dia));
    if (!lista.length) continue;
    const hex = c.color.replace('#', '');
    seccion(`${c.titulo} (${lista.length})`, [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)));
    for (const a of lista) texto(`- ${a.texto}`, { sangria: 2 });
  }

  seccion('Turnos del periodo');
  fila('Horas de trabajo planificadas', textoHoras(d.minutosPlanificados));
  fila('Turnos', (r.turnos ?? []).length);
  fila('Días con ticket restaurant', d.diasConTicket);
  fila('Máximo de días seguidos trabajando', d.maxDiasSeguidos);
  fila('Festivos trabajados', `${d.festivosTrabajados.length} (${d.festivosEnFestivo} en festivo, ${d.domingosTrabajados} en domingo)`);

  if (d.festivosDelPeriodo.length) {
    seccion('Festivos del periodo');
    for (const f of d.festivosDelPeriodo) {
      const trabajas = (r.turnos ?? []).some((t) => diaDe(t.dia) === diaDe(f.dia));
      fila(`${textoDia(f.dia)} · ${f.nombre}`, trabajas ? 'Trabajas' : 'Libre');
    }
  }

  seccion('Mañanas y tardes');
  fila('Días de mañana / de tarde', `${d.diasManana} / ${d.diasTarde}`);
  fila('Semanas de mañana / de tarde / mixtas', `${d.semanasManana} / ${d.semanasTarde} / ${d.semanasMixtas}`);
  fila('Más semanas seguidas de mañana / de tarde', `${rachaMaxima(d, true)} / ${rachaMaxima(d, false)}`);

  seccion('Semana a semana');
  for (const s of d.semanas) {
    const partes = [`${s.diasTrabajo} días`];
    if (s.diasLibresCalendario) partes.push(`${s.diasLibresCalendario} libres`);
    if (!s.completa) partes.push('sin publicar entera');
    else if (s.comparable && s.minutosJornada != null) partes.push(`jornada ${textoHorasAviso(s.minutosJornada)}`);
    fila(`Semana del ${textoDia(s.lunes).toLowerCase()} · ${partes.join(' · ')}`, textoHoras(s.minutosTrabajo));
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...gris);
    doc.text(`${i} / ${paginas}`, ancho - margen, 291, { align: 'right' });
  }
  return doc.output('blob');
}
