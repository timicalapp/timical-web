// El script del widget de Scriptable, con los datos de esta copia puestos.
export function scriptWidget({ url, apikey, clave }) {
  const conf = JSON.stringify({ url: `${url}/rest/v1/rpc/widget_con_token`, apikey, clave }, null, 2);
  return `// TimiCal · widget para Scriptable. No lo compartas: lleva tu clave.
const CONF = ${conf};
// Nombres de tus atajos. El de abrir solo lleva «Abrir URL» con la web app.
const ATAJO = 'Fichar';
const ATAJO_ABRIR = 'Abrir TimiCal';
` + CUERPO;
}

const CUERPO = String.raw`
const color = (claro, oscuro) => Color.dynamic(new Color(claro), new Color(oscuro));
const FONDO = color('#ffffff', '#12141f');
const TEXTO = color('#0d1020', '#f5f6fb');
const SUAVE = color('#565a6b', '#a5a9ba');
const AZUL = new Color('#2b3bb2');
const ROJO = new Color('#b8391f');
const AVISO = color('#9a4b00', '#ffb454');

const lanzar = (nombre) => 'shortcuts://run-shortcut?name=' + encodeURIComponent(nombre);

const fm = FileManager.local();
const guardado = fm.joinPath(fm.documentsDirectory(), 'timical-widget.json');

async function leer() {
  try {
    const r = new Request(CONF.url);
    r.method = 'POST';
    r.headers = { apikey: CONF.apikey, 'Content-Type': 'application/json' };
    r.body = JSON.stringify({ p_token: CONF.clave });
    r.timeoutInterval = 15;
    const d = await r.loadJSON();
    if (!d.semana) return { error: d.message || 'Respuesta inesperada' };
    fm.writeString(guardado, JSON.stringify(d));
    return d;
  } catch (e) {
    if (fm.fileExists(guardado)) return { ...JSON.parse(fm.readString(guardado)), viejo: true };
    return { error: 'Sin conexión' };
  }
}

const dos = (n) => String(n).padStart(2, '0');
const hora = (x) => { const f = new Date(x); return f.getHours() + ':' + dos(f.getMinutes()); };
const horas = (m) => Math.floor(m / 60) + 'h ' + dos(Math.round(m % 60)) + 'm';
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const cuando = (x) => {
  const f = new Date(x), hoy = new Date();
  const dias = Math.round((new Date(f.getFullYear(), f.getMonth(), f.getDate()) - new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) / 86400000);
  return dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : DIAS[f.getDay()] + ' ' + f.getDate();
};

function estado(d) {
  if (d.entrada) {
    const fin = d.turno && d.turno.fin;
    return { titulo: fin ? 'Sales a las' : 'Fichando desde', grande: hora(fin || d.entrada), pie: fin ? 'Entraste a las ' + hora(d.entrada) : 'Sin turno en el calendario', dentro: true };
  }
  const t = d.turno && new Date(d.turno.fin) > new Date() ? d.turno : d.proximo;
  if (!t) return { titulo: 'Sin turnos', grande: 'Libre', pie: 'No hay ninguno a la vista' };
  return { titulo: cuando(t.inicio) + ' entras', grande: hora(t.inicio), pie: 'Hasta las ' + hora(t.fin) };
}

function texto(donde, valor, tam, tinta = TEXTO, negrita = false) {
  const t = donde.addText(valor);
  t.font = negrita ? Font.boldRoundedSystemFont(tam) : Font.systemFont(tam);
  t.textColor = tinta;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.6;
  return t;
}

function boton(donde, rotulo, fondo, enlace) {
  const b = donde.addStack();
  b.backgroundColor = fondo;
  b.cornerRadius = 12;
  b.setPadding(7, 10, 7, 10);
  if (enlace) b.url = enlace;
  b.addSpacer();
  texto(b, rotulo, 13, Color.white(), true);
  b.addSpacer();
}

function informacion(donde, d, pequeno) {
  if (d.error) {
    texto(donde, 'TimiCal', 13, SUAVE, true);
    const t = texto(donde, d.error, 13);
    t.lineLimit = 3;
    return;
  }
  const e = estado(d);
  texto(donde, e.titulo + (d.viejo ? ' · sin conexión' : ''), 12, SUAVE, true);
  texto(donde, e.grande, 30, e.dentro ? ROJO : TEXTO, true);
  texto(donde, e.pie, 11, SUAVE);
  donde.addSpacer(4);
  const s = d.semana;
  const ahora = d.entrada ? Math.max(0, (new Date() - new Date(d.entrada)) / 60000) : 0;
  texto(donde, 'Semana ' + horas(s.fichado + ahora) + (pequeno ? '' : ' de ' + horas(s.previsto)), 11);
  if (d.cambios) texto(donde, '⚠︎ ' + d.cambios + (d.cambios === 1 ? ' cambio de turno' : ' cambios de turno'), 11, AVISO, true);
}

const d = await leer();
const tam = config.widgetFamily || 'medium';
const w = new ListWidget();
w.backgroundColor = FONDO;
w.setPadding(12, 14, 12, 14);
w.url = lanzar(ATAJO_ABRIR);
w.refreshAfterDate = new Date(Date.now() + 15 * 60000);

if (tam === 'small') {
  // El widget pequeño solo admite un toque: todo él abre la app.
  informacion(w, d, true);
  w.addSpacer();
  boton(w, 'Abrir TimiCal', AZUL);
} else {
  const fila = w.addStack();
  const izquierda = fila.addStack();
  izquierda.layoutVertically();
  informacion(izquierda, d, false);
  fila.addSpacer();
  const derecha = fila.addStack();
  derecha.layoutVertically();
  derecha.size = new Size(112, 0);
  boton(derecha, d.entrada ? 'Fichar salida' : 'Fichar entrada', d.entrada ? ROJO : AZUL, lanzar(ATAJO));
  derecha.addSpacer(8);
  boton(derecha, 'Abrir TimiCal', new Color('#565a6b'), lanzar(ATAJO_ABRIR));
}

if (config.runsInWidget) Script.setWidget(w);
else await w.presentMedium();
Script.complete();
`;
