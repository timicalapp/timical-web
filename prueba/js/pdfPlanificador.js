// PDF de la propuesta de vacaciones (Views/Vacaciones/PlanificadorInforme.swift):
// A4 apaisado con los 12 meses, como el calendario de la empresa.
import { mesesDelAnio, colorHex, usoDe, limite, NIVELES } from './planificador.js';
import { deIsoDia } from './util.js';

const JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm';
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const limpio = (t) => String(t ?? '')
  .replace(/[−–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\xff]/g, '');

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
/** Color sobre blanco con esa opacidad (el PDF no necesita transparencias). */
const sobreBlanco = (hex, a) => rgb(hex).map((c) => Math.round(255 - a * (255 - c)));

function coloresDia(plan, semana) {
  const t = plan.tipo(semana);
  if (!t) return Array(7).fill(null);
  return Array.from({ length: 7 }, (_, i) => {
    const u = usoDe(t.dias[i]);
    if (u.tipo === 'trabajo') return null;
    if (u.tipo === 'libre') return sobreBlanco(colorHex(t.color), 0.14);
    const b = plan.d.bolsas.find((x) => x.id === u.id);
    return sobreBlanco(colorHex(b?.color ?? t.color), 0.34);
  });
}

const fechaLarga = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });

/** Devuelve el PDF como Blob. festivos: Map 'aaaa-mm-dd' → nombre. */
export async function pdfPlanificador(plan, festivos = new Map(), sinCole = new Map()) {
  const { jsPDF } = await import(JSPDF);
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
  const W = 842, H = 595, M = 28;
  const negro = [20, 20, 20], gris = [142, 142, 147], rojo = [255, 59, 48];

  // Cabecera
  doc.setFont('helvetica', 'bold'); doc.setFontSize(22); doc.setTextColor(...negro);
  doc.text(`Vacaciones ${plan.anio}`, M, M + 16);
  const p = plan.propuesta;
  const estados = { borrador: 'Borrador', enviada: 'Enviada a la empresa', respondida: 'La empresa ha respondido' };
  const partes = [`Estado: ${estados[p.estado] ?? p.estado}`];
  if (p.enviada) partes.push(`enviada el ${fechaLarga(deIsoDia(p.enviada))}`);
  partes.push(`creado el ${fechaLarga(new Date())}`);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...gris);
  doc.text(limpio(partes.join(' · ')), W - M, M + 16, { align: 'right' });

  // Meses: 3 filas × 4 columnas
  const meses = mesesDelAnio(plan.anio);
  const top = M + 34, altoLeyenda = 34, separacion = 16;
  const colW = (W - 2 * M - 3 * separacion) / 4;
  const filaH = (H - top - M - altoLeyenda) / 3;
  const celdaW = colW / 7, celdaH = 15;

  meses.forEach((mes) => {
    const fila = Math.floor((mes.numero - 1) / 4), col = (mes.numero - 1) % 4;
    const x0 = M + col * (colW + separacion);
    let y = top + fila * filaH;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(11); doc.setTextColor(...rojo);
    doc.text(limpio(mes.nombre), x0, y + 10);
    y += 16;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(6.5); doc.setTextColor(...gris);
    LETRAS.forEach((l, i) => doc.text(l, x0 + celdaW * (i + 0.5), y + 5, { align: 'center' }));
    y += 9;

    for (const semana of mes.semanas) {
      const colores = coloresDia(plan, semana);
      const nivel = plan.restriccion(semana);
      if (nivel) {
        doc.setDrawColor(...sobreBlanco(NIVELES[nivel].color, 0.7)); doc.setLineWidth(0.8);
        doc.roundedRect(x0 - 0.5, y - 0.5, colW + 1, celdaH + 1, 4, 4, 'S');
      }
      semana.dias.forEach((iso, i) => {
        const cx = x0 + i * celdaW;
        if (colores[i]) {
          doc.setFillColor(...colores[i]);
          doc.roundedRect(cx + 0.5, y + 0.5, celdaW - 1, celdaH - 1, 3, 3, 'F');
        }
        const d = deIsoDia(iso);
        const fuera = d.getMonth() + 1 !== mes.numero || d.getFullYear() !== plan.anio;
        doc.setFont('helvetica', fuera ? 'normal' : 'bold'); doc.setFontSize(7.5);
        doc.setTextColor(...(festivos.has(iso) ? rojo : fuera ? [190, 190, 195] : negro));
        doc.text(String(d.getDate()), cx + celdaW / 2, y + celdaH / 2 + 1.8, { align: 'center' });
        if (sinCole.has(iso)) { doc.setFillColor(48, 176, 199); doc.circle(cx + celdaW / 2, y + celdaH - 2.6, 1.3, 'F'); }
      });
      y += celdaH + 2;
    }
  });

  // Leyenda
  let y = H - M - altoLeyenda + 12, x = M;
  doc.setFontSize(8); doc.setFont('helvetica', 'normal'); doc.setTextColor(...negro);
  const elemento = (dibujar, texto) => {
    dibujar(x, y);
    doc.setTextColor(...negro); doc.setFont('helvetica', 'normal');
    doc.text(limpio(texto), x + 16, y + 6.5);
    x += 16 + doc.getTextWidth(limpio(texto)) + 14;
  };
  for (const t of plan.d.tipos) {
    elemento((ex, ey) => { doc.setFillColor(...sobreBlanco(colorHex(t.color), 0.35)); doc.roundedRect(ex, ey, 12, 8, 2, 2, 'F'); }, t.nombre);
  }
  elemento((ex, ey) => { doc.setTextColor(...rojo); doc.setFont('helvetica', 'bold'); doc.text('7', ex + 3, ey + 6.5); }, 'Festivo');
  if (sinCole.size) elemento((ex, ey) => { doc.setFillColor(48, 176, 199); doc.circle(ex + 6, ey + 4, 2, 'F'); }, 'Sin cole');
  elemento((ex, ey) => { doc.setDrawColor(...sobreBlanco('#FF3B30', 0.7)); doc.setLineWidth(0.8); doc.roundedRect(ex, ey, 12, 8, 2, 2, 'S'); }, 'Fechas con aviso');

  y += 16; x = M;
  doc.setFont('helvetica', 'bold'); doc.setTextColor(...negro);
  for (const b of plan.d.bolsas) {
    const usado = b.eliges != null ? plan.usadoMio(b) : plan.usado(b);
    const t = limpio(`${b.nombre}: ${usado}/${limite(b)}`);
    doc.text(t, x, y + 6.5);
    x += doc.getTextWidth(t) + 14;
  }

  return doc.output('blob');
}
