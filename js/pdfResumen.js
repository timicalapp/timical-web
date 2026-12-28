// Informe del Resumen en PDF (Services/InformePDF.swift): una página de
// resumen y después la lista de fichajes del periodo.
import { textoHoras, textoReloj, deIsoDia, diaCorto, minutosDeHoras } from './util.js';
import { TIPOS_DIA_LIBRE } from './calculos.js';
import { diaEntero, textoCuando } from './ausencias.js';
import { minutosComp } from './complementarias.js';

const JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/+esm';
const limpio = (t) => String(t ?? '').replace(/[−–—]/g, '-').replace(/…/g, '...').replace(/[^\x20-\xff]/g, '');
const W = 595.28, H = 841.89, M = 40;
const NEGRO = [20, 20, 20], GRIS = [128, 128, 133], LINEA = [214, 214, 218];

const hora = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
const fecha = (iso) => { const d = deIsoDia(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`; };
const diaSemana = (iso) => { const t = deIsoDia(iso).toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', ''); return t[0].toUpperCase() + t.slice(1); };
const generado = () => { const d = new Date(); return `Generado el ${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '')} a las ${hora(d.toISOString())}`; };

export async function pdfResumen({ titulo, subtitulo, modo, desde, hasta, fichajes, jornadas, datos, ausencias = [] }) {
  const { jsPDF } = await import(JSPDF);
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const { e, anual, racha, turnos } = datos;
  const periodo = limpio(titulo + (subtitulo ? ` · ${subtitulo}` : ''));
  const paginas = [];

  const cabecera = (texto) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.setTextColor(...NEGRO);
    doc.text(limpio(texto), M, M + 14);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10.5); doc.setTextColor(...GRIS);
    doc.text(periodo, M, M + 30);
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.8); doc.line(M, M + 40, W - M, M + 40);
    paginas.push(doc.getCurrentPageInfo().pageNumber);
    return M + 62;
  };
  const seccion = (y, texto) => {
    doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...NEGRO);
    doc.text(limpio(texto), M, y);
    return y + 14;
  };
  const tabla = (y, filas, anchos, { alinear = [], negritaPrimera = true, tam = 9 } = {}) => {
    for (const [i, f] of filas.entries()) {
      let x = M;
      doc.setFont('helvetica', negritaPrimera && i === 0 ? 'bold' : 'normal'); doc.setFontSize(tam);
      f.forEach((c, k) => {
        const der = alinear[k] === 'r';
        doc.setTextColor(...(c?.color ?? NEGRO));
        doc.text(limpio(c?.texto ?? c), der ? x + anchos[k] - 2 : x, y, der ? { align: 'right' } : undefined);
        x += anchos[k];
      });
      doc.setDrawColor(...LINEA); doc.setLineWidth(0.4); doc.line(M, y + 4, M + anchos.reduce((a, b) => a + b, 0), y + 4);
      y += tam + 6.5;
    }
    return y + 6;
  };
  const parrafo = (y, texto, { tam = 8.5, color = GRIS } = {}) => {
    doc.setFont('helvetica', 'normal'); doc.setFontSize(tam); doc.setTextColor(...color);
    const lineas = doc.splitTextToSize(limpio(texto), W - 2 * M);
    doc.text(lineas, M, y);
    return y + lineas.length * (tam + 2.5) + 6;
  };
  const conSigno = (m) => ({ texto: textoHoras(m, { conSigno: true }), color: m > 0 ? [36, 138, 61] : m < 0 ? [215, 0, 21] : NEGRO });

  // --- Página 1: resumen ---
  let y = cabecera('Resumen de jornada');
  const cifras = [
    ['Horas fichadas', textoHoras(e.minutosFichados)],
    [`Previstas (${e.diasComparados} días)`, textoHoras(e.minutosPrevistos)],
    ['Diferencia (Overtime)', textoHoras(e.minutosDiferencia, { conSigno: true })],
    ['Días trabajados', String(e.diasTrabajados)],
    ['Media por día', e.mediaPorDia != null ? textoHoras(e.mediaPorDia) : '-'],
    ['Festivos trabajados', String(e.festivosTrabajados)],
    ['Entrada media', textoReloj(e.mediaEntrada)],
    ['Salida media', textoReloj(e.mediaSalida)],
    ['Complementarias / extra', textoHoras(e.minutosComplementarias)]
  ];
  const colW = (W - 2 * M) / 3;
  cifras.forEach(([t, v], i) => {
    const x = M + (i % 3) * colW, yy = y + Math.floor(i / 3) * 34;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...GRIS); doc.text(limpio(t), x, yy);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(...(i === 2 ? conSigno(e.minutosDiferencia).color : NEGRO)); doc.text(limpio(v), x, yy + 15);
  });
  y += 3 * 34 + 4;
  const extras = [];
  if (racha) extras.push(`Más días seguidos sin descanso: ${racha.dias} (${racha.dias === 1 ? diaCorto(racha.inicio) : `${diaCorto(racha.inicio)} - ${diaCorto(racha.fin)}`})`);
  if (turnos.hayDatos) extras.push(`Mañanas: ${turnos.diasManana} días (${turnos.semanasManana} semanas) · Tardes: ${turnos.diasTarde} días (${turnos.semanasTarde} semanas)${turnos.semanasMixtas ? ` · ${turnos.semanasMixtas} semanas mixtas` : ''}`);
  for (const t of extras) y = parrafo(y, t, { tam: 9.5, color: NEGRO }) - 2;
  y = parrafo(y + 4, `En esos ${e.diasComparados} días fichaste ${textoHoras(e.minutosFichadosComparados)}: ${textoHoras(e.minutosFichadosComparados)}${e.minutosPermisos ? ` + ${textoHoras(e.minutosPermisos)} de permisos` : ''} - ${textoHoras(e.minutosPrevistos)} = ${textoHoras(e.minutosDiferencia, { conSigno: true })}. Solo se comparan los días con jornada prevista y todos sus fichajes cerrados. Las horas complementarias / extra van aparte.`);
  const avisos = [];
  if (e.diasSinPrevista) avisos.push(`${e.diasSinPrevista} día(s) sin jornada prevista no entran en la diferencia`);
  if (e.fichajesAbiertos) avisos.push(`${e.fichajesAbiertos} fichaje(s) sin cerrar`);
  if (avisos.length) y = parrafo(y, avisos.join(' · ') + '.', { color: [200, 110, 0] });

  y = seccion(y + 6, modo === 'anio' ? 'Por meses' : 'Por semanas');
  const comp = e.comparativa.filter((c) => c.minutosFichados || c.minutosPrevistos);
  y = tabla(y, [['', 'Fichadas*', 'Previstas', 'Diferencia'],
    ...comp.map((c) => [c.titulo, textoHoras(c.minutosFichados), c.minutosPrevistos ? textoHoras(c.minutosPrevistos) : '-', c.minutosPrevistos ? conSigno(c.minutosDiferencia) : '-'])],
    [150, 110, 110, 110], { alinear: ['l', 'r', 'r', 'r'] });
  y = parrafo(y - 2, '* Todas las horas fichadas; la diferencia solo cuenta los días con jornada prevista.', { tam: 7.5 });

  const enPeriodo = ausencias.filter((a) => a.desde <= hasta && a.hasta >= desde);
  if (enPeriodo.length) {
    if (y > H - 80 - 16 * (enPeriodo.length + 2)) { doc.addPage(); y = cabecera('Permisos y ausencias'); }
    y = seccion(y + 4, `Permisos y ausencias${e.minutosPermisos ? ` (cuentan ${textoHoras(e.minutosPermisos)})` : ''}`);
    y = tabla(y, [['Día', 'Motivo', 'Cuándo', 'Cuenta'],
      ...enPeriodo.map((a) => [fecha(a.desde), a.motivo, diaEntero(a) && a.desde === a.hasta ? 'Día completo' : textoCuando(a), a.cuenta ? 'Sí' : 'No'])],
      [70, 190, 180, 40], { alinear: ['l', 'l', 'l', 'r'] });
  }

  const semana = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const porDia = e.porDiaSemana.filter((d) => d.dias);
  if (porDia.length) {
    y = seccion(y + 4, 'Por día de la semana');
    y = tabla(y, [['', 'Días trabajados', 'Media por día', 'Total'],
      ...porDia.map((d) => [semana[d.indice], String(d.dias), textoHoras(Math.round(d.minutos / d.dias)), textoHoras(d.minutos)])],
      [150, 110, 110, 110], { alinear: ['l', 'r', 'r', 'r'] });
  }

  if (anual && y < H - 200) {
    y = seccion(y + 4, 'Objetivos del año');
    const filas = [['', 'Llevas', 'Objetivo', 'Te queda']];
    if (anual.minutosObjetivo) filas.push(['Horas', textoHoras(anual.minutosReales), textoHoras(anual.minutosObjetivo), textoHoras(anual.minutosRestantes)]);
    if (anual.objetivoFestivos) filas.push(['Festivos trabajados', String(anual.festivosTrabajados), String(anual.objetivoFestivos), String(Math.max(anual.objetivoFestivos - anual.festivosTrabajados, 0))]);
    for (const [tipo, r] of [['vacaciones', anual.vacaciones], ['finDeSemana', anual.finesDeSemana], ['festivo', anual.compensacionFestivos], ['cierreEspecial', anual.cierreEspecial]]) {
      if (r.objetivo || r.disfrutados) filas.push([TIPOS_DIA_LIBRE[tipo], `${r.disfrutados}${r.planificados ? ` (+${r.planificados})` : ''}`, String(r.objetivo), String(r.restantes)]);
    }
    if (filas.length > 1) y = tabla(y, filas, [150, 110, 110, 110], { alinear: ['l', 'r', 'r', 'r'] });
    if (anual.minutosObjetivo && anual.minutosCierres) y = parrafo(y - 2, `Las horas incluyen ${textoHoras(anual.minutosCierres)} de cierres especiales.`, { tam: 7.5 });
  }

  // --- Fichajes ---
  const previstas = new Map(jornadas.map((j) => [j.fecha, j.minutos_trabajo]));
  const lista = fichajes.filter((f) => f.fecha >= desde && f.fecha <= hasta)
    .sort((a, b) => (a.fecha + (a.hora_inicio ?? '')).localeCompare(b.fecha + (b.hora_inicio ?? '')));
  if (lista.length) {
    const anchos = [62, 34, 82, 112, 48, 48, 64, 65];
    const titulos = ['Fecha', 'Día', 'Tipo', 'Tramo', 'Entrada', 'Salida', 'Horas', 'Prevista día'];
    const alinear = ['l', 'l', 'l', 'l', 'r', 'r', 'r', 'r'];
    let anterior = null;
    const filas = lista.map((f) => {
      const empieza = f.fecha !== anterior;
      anterior = f.fecha;
      return {
        empieza,
        celdas: [empieza ? fecha(f.fecha) : '', empieza ? diaSemana(f.fecha) : '',
          f.tipo !== 'Complementarias' && minutosComp(f) ? `${f.tipo} (${textoHoras(minutosComp(f))} compl.)` : f.tipo, f.periodo ?? '', hora(f.hora_inicio), hora(f.hora_fin),
          f.hora_fin ? textoHoras(minutosDeHoras(f.horas_trabajadas)) : 'abierto',
          empieza && previstas.has(f.fecha) ? textoHoras(previstas.get(f.fecha)) : '']
      };
    });
    const porPagina = 46;
    for (let i = 0; i < filas.length; i += porPagina) {
      doc.addPage();
      let yy = cabecera('Fichajes');
      yy = tabla(yy, [titulos], anchos, { alinear, tam: 8.5 });
      yy -= 6;
      for (const f of filas.slice(i, i + porPagina)) {
        yy = tabla(yy, [f.celdas], anchos, { alinear, negritaPrimera: false, tam: 8.5 }) - 6;
      }
    }
  }

  // Pies de página
  const total = doc.getNumberOfPages();
  for (let n = 1; n <= total; n++) {
    doc.setPage(n);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(...GRIS);
    doc.text(limpio(`TimiCal · ${generado()}`), M, H - 24);
    doc.text(`Página ${n} de ${total}`, W - M, H - 24, { align: 'right' });
  }
  doc.setProperties({ title: limpio(`Resumen ${periodo}`) });
  return doc.output('blob');
}
