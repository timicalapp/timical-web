// Lector de calendarios .ics (suscripción del trabajo).
// Devuelve eventos con { uid, titulo, lugar, notas, inicio: Date, fin: Date, todoElDia }.

const ZONAS_WINDOWS = {
  'Romance Standard Time': 'Europe/Paris',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central Europe Standard Time': 'Europe/Budapest',
  'GMT Standard Time': 'Europe/London',
  'Canary Islands Standard Time': 'Atlantic/Canary',
  'UTC': 'UTC'
};

function desplegarLineas(texto) {
  return texto.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function leerPropiedad(linea) {
  // NOMBRE;PARAM=valor;PARAM2="a:b":VALOR
  let i = 0;
  let entreComillas = false;
  for (; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"') entreComillas = !entreComillas;
    else if (c === ':' && !entreComillas) break;
  }
  const cabecera = linea.slice(0, i);
  const valor = linea.slice(i + 1);
  const [nombre, ...params] = cabecera.split(';');
  const parametros = {};
  for (const p of params) {
    const [k, ...v] = p.split('=');
    parametros[k.toUpperCase()] = v.join('=').replace(/^"|"$/g, '');
  }
  return { nombre: nombre.toUpperCase(), parametros, valor };
}

function desescapar(texto) {
  return texto.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
}

/** Diferencia (ms) entre la hora de una zona y UTC en un instante. */
function desfaseZona(zona, instante) {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zona, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit'
  }).formatToParts(new Date(instante));
  const v = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  const comoUtc = Date.UTC(+v.year, +v.month - 1, +v.day, +v.hour % 24, +v.minute, +v.second);
  return comoUtc - instante;
}

/** Hora "de reloj" en una zona → instante real. */
function horaEnZona(a, m, d, h, mi, s, zona) {
  const supuesto = Date.UTC(a, m - 1, d, h, mi, s);
  let instante = supuesto - desfaseZona(zona, supuesto);
  // Segunda vuelta por si cae en un cambio de hora.
  instante = supuesto - desfaseZona(zona, instante);
  return new Date(instante);
}

function leerFecha(valor, parametros) {
  const v = valor.trim();
  if (parametros.VALUE === 'DATE' || /^\d{8}$/.test(v)) {
    const a = +v.slice(0, 4), m = +v.slice(4, 6), d = +v.slice(6, 8);
    return { fecha: new Date(a, m - 1, d), todoElDia: true };
  }
  const r = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/.exec(v);
  if (!r) return null;
  const [, a, m, d, h, mi, s = '0', z] = r;
  if (z) return { fecha: new Date(Date.UTC(+a, +m - 1, +d, +h, +mi, +s)), todoElDia: false };
  let zona = parametros.TZID ? (ZONAS_WINDOWS[parametros.TZID] || parametros.TZID) : null;
  if (zona) {
    try {
      return { fecha: horaEnZona(+a, +m, +d, +h, +mi, +s, zona), todoElDia: false };
    } catch {
      // Zona desconocida: se usa la hora local del dispositivo.
    }
  }
  return { fecha: new Date(+a, +m - 1, +d, +h, +mi, +s), todoElDia: false };
}

function leerDuracion(texto) {
  const r = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(texto.trim());
  if (!r) return 0;
  const [, signo, w = 0, d = 0, h = 0, m = 0, s = 0] = r;
  const ms = ((((+w * 7 + +d) * 24 + +h) * 60 + +m) * 60 + +s) * 1000;
  return signo === '-' ? -ms : ms;
}

const DIAS_RRULE = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

/** Repeticiones sencillas (diarias y semanales), que es lo habitual en turnos. */
function expandir(evento, regla, exdates, hasta) {
  const partes = Object.fromEntries(regla.split(';').map((p) => p.split('=')));
  const frecuencia = partes.FREQ;
  if (frecuencia !== 'DAILY' && frecuencia !== 'WEEKLY') return [evento];
  const intervalo = Math.max(parseInt(partes.INTERVAL || '1', 10), 1);
  const cuenta = partes.COUNT ? parseInt(partes.COUNT, 10) : Infinity;
  const limite = partes.UNTIL ? leerFecha(partes.UNTIL, {})?.fecha ?? hasta : hasta;
  const fin = new Date(Math.min(limite.getTime(), hasta.getTime()));
  const dias = partes.BYDAY
    ? partes.BYDAY.split(',').map((d) => DIAS_RRULE[d.slice(-2)]).filter((d) => d != null)
    : [evento.inicio.getDay()];
  const duracion = evento.fin - evento.inicio;
  const excluidos = new Set(exdates.map((f) => f.getTime()));

  const resultado = [];
  let n = 0;
  const base = new Date(evento.inicio);
  // Semana (o día) de partida.
  for (let paso = 0; paso < 3000 && n < cuenta; paso++) {
    const candidatos = [];
    if (frecuencia === 'DAILY') {
      const f = new Date(base);
      f.setDate(base.getDate() + paso * intervalo);
      candidatos.push(f);
    } else {
      const lunes = new Date(base);
      lunes.setDate(base.getDate() - ((base.getDay() + 6) % 7) + paso * 7 * intervalo);
      for (const dia of [...dias].sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7))) {
        const f = new Date(lunes);
        f.setDate(lunes.getDate() + ((dia + 6) % 7));
        f.setHours(base.getHours(), base.getMinutes(), base.getSeconds(), 0);
        candidatos.push(f);
      }
    }
    let pasado = false;
    for (const f of candidatos) {
      if (f < evento.inicio) continue;
      if (f > fin) { pasado = true; break; }
      if (n >= cuenta) break;
      n++;
      if (!excluidos.has(f.getTime())) {
        resultado.push({ ...evento, inicio: f, fin: new Date(f.getTime() + duracion) });
      }
    }
    if (pasado) break;
  }
  return resultado;
}

export function leerIcs(texto, { hasta = new Date(new Date().getFullYear() + 2, 0, 1) } = {}) {
  if (!/BEGIN:VCALENDAR/i.test(texto)) {
    throw new Error('Lo descargado no parece un calendario (.ics). Revisa la URL.');
  }
  const lineas = desplegarLineas(texto);
  const brutos = [];
  let actual = null;
  for (const linea of lineas) {
    if (/^BEGIN:VEVENT$/i.test(linea)) { actual = { exdates: [] }; continue; }
    if (/^END:VEVENT$/i.test(linea)) { if (actual) brutos.push(actual); actual = null; continue; }
    if (!actual || !linea) continue;
    const { nombre, parametros, valor } = leerPropiedad(linea);
    switch (nombre) {
      case 'UID': actual.uid = valor; break;
      case 'SUMMARY': actual.titulo = desescapar(valor); break;
      case 'LOCATION': actual.lugar = desescapar(valor); break;
      case 'DESCRIPTION': actual.notas = desescapar(valor); break;
      case 'STATUS': actual.estado = valor.toUpperCase(); break;
      case 'DTSTART': actual.dtstart = leerFecha(valor, parametros); break;
      case 'DTEND': actual.dtend = leerFecha(valor, parametros); break;
      case 'DURATION': actual.duracion = leerDuracion(valor); break;
      case 'RRULE': actual.rrule = valor; break;
      case 'RECURRENCE-ID': actual.recurrencia = leerFecha(valor, parametros)?.fecha; break;
      case 'EXDATE':
        for (const v of valor.split(',')) {
          const f = leerFecha(v, parametros);
          if (f) actual.exdates.push(f.fecha);
        }
        break;
      default: break;
    }
  }

  // Ocurrencias cambiadas a mano (RECURRENCE-ID) sustituyen a la original.
  const cambiadas = new Set(
    brutos.filter((b) => b.recurrencia).map((b) => `${b.uid}|${b.recurrencia.getTime()}`)
  );

  const eventos = [];
  for (const b of brutos) {
    if (!b.dtstart || b.estado === 'CANCELLED') continue;
    const inicio = b.dtstart.fecha;
    const todoElDia = b.dtstart.todoElDia;
    let fin;
    if (b.dtend) fin = b.dtend.fecha;
    else if (b.duracion) fin = new Date(inicio.getTime() + b.duracion);
    else fin = todoElDia ? new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + 1) : inicio;

    const evento = {
      uid: b.uid || '', titulo: b.titulo || '', lugar: b.lugar || '', notas: b.notas || '',
      inicio, fin, todoElDia
    };
    if (b.rrule && !b.recurrencia) {
      for (const e of expandir(evento, b.rrule, b.exdates, hasta)) {
        if (!cambiadas.has(`${e.uid}|${e.inicio.getTime()}`)) eventos.push(e);
      }
    } else {
      eventos.push(evento);
    }
  }
  return eventos.sort((a, b) => a.inicio - b.inicio);
}
