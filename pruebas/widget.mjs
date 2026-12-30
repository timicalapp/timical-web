// Ejecuta el script del widget con un imitador de Scriptable y lo dibuja en HTML.
import { writeFileSync } from 'node:fs';
import { scriptWidget } from '../js/widget.js';

const h = (x) => new Date(Date.now() + x * 3600000).toISOString();
const CASOS = {
  dentro: { entrada: h(-2), turno: { inicio: h(-2), fin: h(4) }, semana: { fichado: 720, previsto: 1800 }, cambios: 1 },
  fuera: { entrada: null, turno: null, proximo: { inicio: h(20), fin: h(26) }, semana: { fichado: 1080, previsto: 1800 }, cambios: 0 },
  error: { message: 'Activa antes el widget en Ajustes > Atajos' }
};
const script = scriptWidget({ url: 'https://ejemplo.supabase.co', apikey: 'a', clave: 'b', app: 'https://ejemplo.github.io/timical-web/' });
if (!script.includes('webapp://ejemplo.github.io/timical-web/')) throw new Error('Falta el enlace de la app');

const css = (c) => c?.claro ?? '';
class Pila {
  constructor(v) { this.hijos = []; this.v = v; }
  addStack() { const p = new Pila(false); this.hijos.push(p); return p; }
  addText(t) { const x = { texto: t }; this.hijos.push(x); return x; }
  addSpacer(n) { this.hijos.push({ hueco: n ?? null }); }
  layoutVertically() { this.v = true; }
  setPadding(a, b, c, d) { this.relleno = `${a}px ${b}px ${c}px ${d}px`; }
  html(estilo = '') {
    const dentro = this.hijos.map((x) => x instanceof Pila ? x.html() : 'hueco' in x
      ? `<i style="${x.hueco == null ? 'flex:1' : `flex:0 0 ${x.hueco}px`}"></i>`
      : `<span style="font-size:${x.font.tam}px;font-weight:${x.font.negrita ? 700 : 400};color:${css(x.textColor)};white-space:${x.lineLimit === 1 ? 'nowrap' : 'normal'}">${x.texto}</span>`).join('');
    return `<div style="display:flex;flex-direction:${this.v ? 'column' : 'row'};${this.size ? `width:${this.size.w}px;` : ''}padding:${this.relleno ?? 0};border-radius:${this.cornerRadius ?? 0}px;background:${css(this.backgroundColor)};${estilo}" data-url="${this.url ?? ''}">${dentro}</div>`;
  }
}
const Color = function (c) { this.claro = c; };
Color.dynamic = (a) => a; Color.white = () => new Color('#fff');
const Font = { boldRoundedSystemFont: (tam) => ({ tam, negrita: true }), systemFont: (tam) => ({ tam }) };
const Size = function (w) { this.w = w; };

let pagina = '<body style="margin:0;padding:20px;background:#c9d0ee;font-family:system-ui;display:flex;flex-direction:column;gap:18px;align-items:center">';
for (const [caso, datos] of Object.entries(CASOS)) {
  for (const [tam, ancho] of [['small', 158], ['medium', 338]]) {
    let widget;
    const ListWidget = class extends Pila { constructor() { super(true); widget = this; } };
    const FileManager = { local: () => ({ documentsDirectory: () => '', joinPath: () => 'x', writeString() {}, fileExists: () => false }) };
    const Request = class { async loadJSON() { return datos; } };
    const Script = { setWidget() {}, complete() {} };
    await new (async () => {}).constructor('Color', 'Font', 'Size', 'ListWidget', 'FileManager', 'Request', 'Script', 'config', script)(
      Color, Font, Size, ListWidget, FileManager, Request, Script, { widgetFamily: tam, runsInWidget: true });
    pagina += widget.html(`width:${ancho}px;height:158px;box-sizing:border-box;border-radius:24px;overflow:hidden`);
  }
}
writeFileSync(process.argv[2] ?? 'widget.html', pagina);
console.log('✓ el script se ejecuta en los dos tamaños');
