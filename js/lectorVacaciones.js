// Lee el PDF anual de vacaciones de la empresa (Services/LectorPDFVacaciones.swift).
//
// Es un calendario con un bloque por mes: un título ("Enero 2026",
// "February 2027"), una fila de días de la semana (Lun…Dom o Mon…Sun) y,
// debajo de cada número de día, el tipo de día libre ("Vac.", "Holiday",
// "Fin sem."…). No depende del formato exacto de un año: cada texto se
// asigna a la columna (día de la semana) más cercana y a la fila de números
// que tiene encima. Funciona con PDF que tengan texto (los generados por
// ordenador), no con fotos o escaneos: para eso están los días a mano.
import { isoDia } from './util.js';

const PDFJS = new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href;
const PDFJS_WORKER = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

export class ErrorLectura extends Error {}

/** Tipo de día libre según el texto de la casilla (o null). */
export function tipoSugerido(etiqueta) {
  const t = sinTildes(etiqueta.toLowerCase());
  if (t.includes('weekend') || t.includes('fin sem') || t.includes('fin de semana')) return 'finDeSemana';
  if (t.includes('shutdown') || t.includes('cierre') || t.includes('permiso')) return 'cierreEspecial';
  // "Bank Holiday" antes que "Holiday": son cosas distintas.
  if (t.includes('bank') || t.startsWith('fest') || t.includes('compens')) return 'festivo';
  if (t.includes('holiday') || t.startsWith('vac') || t.includes('vacation') || t.includes('leave')) return 'vacaciones';
  return null;
}

function sinTildes(t) {
  return t.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

function normalizada(texto) {
  return sinTildes(texto.toLowerCase()).replace(/^[.,:;]+|[.,:;]+$/g, '');
}

const MESES = (() => {
  const m = {};
  ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
    .forEach((n, i) => { m[n] = i + 1; });
  ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
    .forEach((n, i) => { m[n] = i + 1; });
  m.setiembre = 9;
  return m;
})();

/** 0 = lunes … 6 = domingo (sin tildes). */
const DIAS_SEMANA = {
  lun: 0, mar: 1, mie: 2, jue: 3, vie: 4, sab: 5, dom: 6,
  lunes: 0, martes: 1, miercoles: 2, jueves: 3, viernes: 4, sabado: 5, domingo: 6,
  mon: 0, tue: 1, wed: 2, thu: 3, fri: 4, sat: 5, sun: 6,
  monday: 0, tuesday: 1, wednesday: 2, thursday: 3, friday: 4, saturday: 5, sunday: 6
};

// ---------------------------------------------------------------------
// Palabras con su posición (y creciendo hacia abajo)
// ---------------------------------------------------------------------

function palabra(texto, x, y, w, h) {
  return { texto, x, y, w, h, cx: x + w / 2, cy: y + h / 2, n: normalizada(texto) };
}

/** Las palabras de una página con pdf.js. Cada trozo de texto se parte por espacios. */
async function palabrasDePagina(pagina, pdfjs) {
  const vista = pagina.getViewport({ scale: 1 });
  const contenido = await pagina.getTextContent();
  const resultado = [];
  for (const item of contenido.items) {
    const texto = item.str ?? '';
    if (!texto.trim()) continue;
    const t = pdfjs.Util.transform(vista.transform, item.transform);
    const alto = Math.hypot(t[2], t[3]) || item.height || 1;
    const ancho = (item.width || 0) * vista.scale;
    const x0 = t[4];
    const y0 = t[5] - alto;
    // Reparto del ancho por número de letras.
    const total = texto.length || 1;
    let i = 0;
    for (const trozo of texto.split(/(\s+)/)) {
      if (trozo && !/^\s+$/.test(trozo)) {
        resultado.push(palabra(trozo, x0 + (ancho * i) / total, y0, (ancho * trozo.length) / total, alto));
      }
      i += trozo.length;
    }
  }
  return resultado;
}

function volteadas(palabras) {
  const alto = Math.max(0, ...palabras.map((p) => p.y + p.h));
  return palabras.map((p) => palabra(p.texto, p.x, alto - p.y - p.h, p.w, p.h));
}

/** Agrupa por líneas (misma altura) y ordena de izquierda a derecha. */
function lineas(palabras) {
  const grupos = [];
  for (const p of [...palabras].sort((a, b) => a.cy - b.cy)) {
    const primera = grupos.length ? grupos[grupos.length - 1][0] : null;
    if (primera && Math.abs(primera.cy - p.cy) < Math.max(2, p.h * 0.4)) grupos[grupos.length - 1].push(p);
    else grupos.push([p]);
  }
  return grupos.map((g) => g.sort((a, b) => a.x - b.x));
}

/** Recta y = origen + pendiente · x por mínimos cuadrados. */
function ajustar(puntos) {
  if (!puntos.length) return null;
  const n = puntos.length;
  const mx = puntos.reduce((s, p) => s + p[0], 0) / n;
  const my = puntos.reduce((s, p) => s + p[1], 0) / n;
  const sxx = puntos.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  if (sxx <= 0) return null;
  const sxy = puntos.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0);
  const pendiente = sxy / sxx;
  return { origen: my - pendiente * mx, pendiente };
}

// ---------------------------------------------------------------------
// Una página
// ---------------------------------------------------------------------

function leerPagina(palabras) {
  const resultado = [];

  // 1. Títulos de mes: nombre del mes seguido de un año.
  const titulos = [];
  for (const linea of lineas(palabras)) {
    for (let i = 0; i + 1 < linea.length; i++) {
      const mes = MESES[linea[i].n];
      const anio = Number(linea[i + 1].texto);
      if (mes && Number.isInteger(anio) && anio >= 2000 && anio <= 2100) {
        const cx = (linea[i].x + linea[i + 1].x + linea[i + 1].w) / 2;
        titulos.push({ y: linea[i].cy, h: linea[i].h, cx, mes, anio });
      }
    }
  }
  titulos.sort((a, b) => a.y - b.y || a.cx - b.cx);

  // Meses en la misma fila (uno al lado de otro): a cada uno le toca el
  // trozo de página de su grupo de columnas (Lun…Dom) más cercano.
  const mismaFila = (a, b) => Math.abs(a.y - b.y) < Math.max(4, a.h);
  const rangoX = new Map();
  for (const t of titulos) {
    const companeros = titulos.filter((o) => mismaFila(o, t));
    if (companeros.length < 2) { rangoX.set(t, [-Infinity, Infinity]); continue; }
    const yFinFila = Math.min(...titulos.filter((o) => o.y > t.y && !mismaFila(o, t)).map((o) => o.y), Infinity);
    const semana = palabras.filter((p) => p.cy > t.y && p.cy < yFinFila && DIAS_SEMANA[p.n] !== undefined)
      .sort((a, b) => a.cx - b.cx);
    const huecos = semana.slice(1).map((p, i) => p.cx - semana[i].cx).filter((g) => g > 0.5).sort((a, b) => a - b);
    const paso = huecos.length ? huecos[Math.floor(huecos.length / 2)] : 0;
    // Un grupo nuevo cuando la semana vuelve a empezar (… Sáb, Dom | Lun …)
    // o cuando hay un hueco claramente mayor que entre columnas.
    const grupos = [];
    for (const p of semana) {
      const g = grupos[grupos.length - 1];
      const anterior = g ? g[g.length - 1] : null;
      const sigue = anterior && DIAS_SEMANA[p.n] > DIAS_SEMANA[anterior.n] && p.cx - anterior.cx < paso * 2.5;
      if (sigue) g.push(p); else grupos.push([p]);
    }
    if (grupos.length < 2) { rangoX.set(t, [-Infinity, Infinity]); continue; }
    const centro = (g) => (g[0].cx + g[g.length - 1].cx) / 2;
    const suyo = grupos.reduce((a, g) => (Math.abs(centro(g) - t.cx) < Math.abs(centro(a) - t.cx) ? g : a));
    rangoX.set(t, [suyo[0].cx - paso * 0.75, suyo[suyo.length - 1].cx + paso * 0.75]);
  }

  titulos.forEach((titulo) => {
    const siguientes = titulos.filter((o) => o.y > titulo.y && !mismaFila(o, titulo)
      && (rangoX.get(titulo)[0] === -Infinity || Math.abs(o.cx - titulo.cx) < 30 || rangoX.get(o)[0] === -Infinity
        || (o.cx > rangoX.get(titulo)[0] && o.cx < rangoX.get(titulo)[1])));
    const yFin = siguientes.length ? Math.min(...siguientes.map((o) => o.y)) : Infinity;
    const [xIni, xFin] = rangoX.get(titulo);
    const bloque = palabras.filter((p) => p.cy > titulo.y && p.cy < yFin && p.cx >= xIni && p.cx <= xFin);

    // 2. Fila de días de la semana: la línea con más días distintos (con 3
    //    basta: las columnas están a la misma distancia).
    const candidatas = bloque.filter((p) => DIAS_SEMANA[p.n] !== undefined);
    const distintos = (l) => new Set(l.map((p) => DIAS_SEMANA[p.n])).size;
    const cabeceras = lineas(candidatas);
    if (!cabeceras.length) return;
    const cabecera = cabeceras.reduce((a, b) => (distintos(b) > distintos(a) ? b : a));
    const encontradas = {};
    for (const p of cabecera) {
      const d = DIAS_SEMANA[p.n];
      if (encontradas[d] === undefined) encontradas[d] = p.cx;
    }
    const pares = Object.entries(encontradas).map(([d, x]) => [Number(d), x]);
    const recta = pares.length >= 3 ? ajustar(pares) : null;
    if (!recta || recta.pendiente <= 0) return;
    const columnas = Array.from({ length: 7 }, (_, d) => encontradas[d] ?? recta.origen + recta.pendiente * d);
    const anchoColumna = recta.pendiente;
    const yCabecera = cabecera.reduce((s, p) => s + p.cy, 0) / cabecera.length;

    // 3. Las semanas (filas), a partir de los números de día.
    const primerDia = new Date(titulo.anio, titulo.mes - 1, 1);
    const diasMes = new Date(titulo.anio, titulo.mes, 0).getDate();
    const desfase = (primerDia.getDay() + 6) % 7; // 0 = lunes
    const numeros = bloque.filter((p) => {
      if (p.cy <= yCabecera || p.texto.length > 2 || !/^\d+$/.test(p.texto)) return false;
      const n = Number(p.texto);
      return n >= 1 && n <= diasMes;
    });
    const puntos = numeros.map((p) => [Math.floor((desfase + Number(p.texto) - 1) / 7), p.cy]);
    if (new Set(puntos.map((p) => p[0])).size < 2) return;
    const filas = ajustar(puntos);
    if (!filas || filas.pendiente <= 0) return;
    const lunesPrimeraSemana = new Date(titulo.anio, titulo.mes - 1, 1 - desfase);

    // 4. Los textos: cada frase a su columna y a su semana.
    const usados = new Set([...numeros, ...cabecera]);
    const textos = bloque.filter((p) => p.cy > yCabecera && !usados.has(p));
    for (const linea of lineas(textos)) {
      const frases = [];
      for (const p of linea) {
        const ultima = frases.length ? frases[frases.length - 1][frases[frases.length - 1].length - 1] : null;
        if (ultima && p.x - (ultima.x + ultima.w) < anchoColumna * 0.15) frases[frases.length - 1].push(p);
        else frases.push([p]);
      }
      // Dos casillas seguidas con la misma etiqueta pueden quedar pegadas
      // ("Weekend Off Weekend Off"): se separan en sus partes iguales.
      const separadas = [];
      for (const frase of frases) {
        const n = frase.length;
        let partes = 1;
        for (let k = n; k >= 2; k--) {
          if (n % k) continue;
          const largo = n / k;
          const trozo = frase.slice(0, largo).map((p) => p.n).join(' ');
          if (Array.from({ length: k }, (_, j) => frase.slice(j * largo, (j + 1) * largo).map((p) => p.n).join(' ')).every((t) => t === trozo)) {
            partes = k;
            break;
          }
        }
        for (let j = 0; j < partes; j++) separadas.push(frase.slice((j * n) / partes, ((j + 1) * n) / partes));
      }
      for (const frase of separadas) {
        const texto = frase.map((p) => p.texto).join(' ');
        if (/^\d+$/.test(texto.replace(/\s/g, ''))) continue; // un número suelto no es una etiqueta
        const primera = frase[0], ultima = frase[frase.length - 1];
        const centroX = (primera.x + ultima.x + ultima.w) / 2;
        let columna = 0;
        columnas.forEach((x, i) => { if (Math.abs(x - centroX) < Math.abs(columnas[columna] - centroX)) columna = i; });
        const semana = Math.floor((primera.cy - filas.origen) / filas.pendiente + 0.05);
        if (semana < 0) continue;
        const fecha = new Date(lunesPrimeraSemana);
        fecha.setDate(lunesPrimeraSemana.getDate() + semana * 7 + columna);
        if (fecha.getMonth() !== titulo.mes - 1) continue;
        resultado.push({ fecha: isoDia(fecha), etiqueta: texto });
      }
    }
  });
  return { dias: resultado, meses: titulos.length };
}

function mejorLectura(palabras) {
  const normal = leerPagina(palabras);
  if (normal.dias.length || !palabras.length) return normal;
  const alReves = leerPagina(volteadas(palabras));
  return alReves.dias.length > normal.dias.length ? alReves : normal;
}

// ---------------------------------------------------------------------
// Uso
// ---------------------------------------------------------------------

/** Lee un PDF (ArrayBuffer) y devuelve [{ fecha: 'AAAA-MM-DD', etiqueta }]. */
export async function leerPdf(datos) {
  const pdfjs = await import(PDFJS);
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(datos), isEvalSupported: false });
  let documento;
  try {
    documento = await tarea.promise;
  } catch {
    throw new ErrorLectura('No se ha podido abrir el PDF.');
  }

  let hayTexto = false, hayMeses = false;
  const resultado = [];
  for (let i = 1; i <= documento.numPages; i++) {
    const pagina = await documento.getPage(i);
    const palabras = await palabrasDePagina(pagina, pdfjs);
    if (palabras.length) hayTexto = true;
    const { dias, meses } = mejorLectura(palabras);
    if (meses) hayMeses = true;
    resultado.push(...dias);
  }
  await tarea.destroy();

  if (!hayTexto) throw new ErrorLectura('El PDF no tiene texto (parece una foto o un escaneo). Pide el PDF original o añade los días a mano.');
  if (!hayMeses) throw new ErrorLectura('No he encontrado ningún mes (títulos tipo «Enero 2026» o «January 2027»).');

  const vistos = new Set();
  return resultado
    .filter((d) => { const k = `${d.fecha}|${d.etiqueta}`; if (vistos.has(k)) return false; vistos.add(k); return true; })
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// Para las pruebas.
export const _interno = { leerPagina, tipoSugerido };
