// Utilidades comunes: fechas, formato de horas, HTML y avisos en pantalla.
import { icono } from './iconos.js';

/** La flechita gris del final de una fila que abre algo. */
export const chevron = () => icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' });

// ---------------------------------------------------------------------
// Fechas. En la base de datos los días son 'AAAA-MM-DD' (hora local).
// ---------------------------------------------------------------------

export function isoDia(fecha) {
  const a = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

export function deIsoDia(texto) {
  const [a, m, d] = texto.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function hoyIso() {
  return isoDia(new Date());
}

export function sumarDias(fecha, dias) {
  const r = new Date(fecha);
  r.setDate(r.getDate() + dias);
  return r;
}

export function inicioDia(fecha) {
  return new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
}

/** Minutos enteros entre dos fechas, sin segundos (como la app). */
export function minutosEntre(inicio, fin) {
  const a = sinSegundos(inicio);
  const b = sinSegundos(fin);
  return Math.round((b - a) / 60000);
}

export function sinSegundos(fecha) {
  const r = new Date(fecha);
  r.setSeconds(0, 0);
  return r;
}

export function horaTexto(fecha) {
  if (!fecha) return '–';
  const f = fecha instanceof Date ? fecha : new Date(fecha);
  return f.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

/** "HH:MM" para un <input type="time">. */
export function horaInput(fecha) {
  if (!fecha) return '';
  const f = fecha instanceof Date ? fecha : new Date(fecha);
  return `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}`;
}

/** Une un día 'AAAA-MM-DD' y una hora 'HH:MM' en una fecha local. */
export function unirDiaHora(dia, hora) {
  const [h, m] = hora.split(':').map(Number);
  const f = deIsoDia(dia);
  f.setHours(h, m, 0, 0);
  return f;
}

export const NOMBRES_MES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export function diaLargo(dia) {
  const f = typeof dia === 'string' ? deIsoDia(dia) : dia;
  const texto = f.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function diaCorto(dia) {
  const f = typeof dia === 'string' ? deIsoDia(dia) : dia;
  const texto = f.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

// ---------------------------------------------------------------------
// Horas (Services/FormatoHoras.swift)
// ---------------------------------------------------------------------

export function minutosDeHoras(horas) {
  return Math.round((horas || 0) * 60);
}

let estiloHoras = 'horasMinutos';
export function fijarEstiloHoras(estilo) {
  estiloHoras = estilo === 'decimal' ? 'decimal' : 'horasMinutos';
}

/** 450 → "7h 30min" o "7,50 h" según el formato elegido. */
export function textoHoras(minutos, { conSigno = false } = {}) {
  const signo = minutos < 0 ? '−' : (conSigno && minutos > 0 ? '+' : '');
  const abs = Math.abs(minutos);
  if (estiloHoras === 'decimal') {
    return signo + (abs / 60).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' h';
  }
  return `${signo}${Math.floor(abs / 60)}h ${String(abs % 60).padStart(2, '0')}min`;
}

/** Minutos desde las 00:00 → "8:05". */
export function textoReloj(minutos) {
  if (minutos == null) return '–';
  const n = ((minutos % 1440) + 1440) % 1440;
  return `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
}

// ---------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------

export function esc(texto) {
  return String(texto ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function $(selector, raiz = document) {
  return raiz.querySelector(selector);
}

export function $$(selector, raiz = document) {
  return [...raiz.querySelectorAll(selector)];
}

// ---------------------------------------------------------------------
// Avisos y hojas
// ---------------------------------------------------------------------

let temporizadorAviso;
export function aviso(texto, tipo = 'ok') {
  let el = document.getElementById('aviso');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso';
    document.body.appendChild(el);
  }
  el.textContent = texto;
  el.className = `aviso visible ${tipo}`;
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { el.className = 'aviso'; }, tipo === 'error' ? 6000 : 3000);
}

/** Abre una hoja desde abajo. Devuelve el elemento y una función para cerrarla. */
export function abrirHoja(titulo, html) {
  const fondo = document.createElement('div');
  fondo.className = 'hoja-fondo';
  fondo.innerHTML = `
    <div class="hoja" role="dialog" aria-modal="true">
      <div class="hoja-cabecera">
        <button class="enlace" data-cerrar>Cancelar</button>
        <strong>${esc(titulo)}</strong>
        <span class="hueco"></span>
      </div>
      <div class="hoja-cuerpo">${html}</div>
    </div>`;
  document.body.appendChild(fondo);
  requestAnimationFrame(() => fondo.classList.add('visible'));
  const cerrar = () => {
    fondo.classList.remove('visible');
    setTimeout(() => fondo.remove(), 250);
  };
  fondo.addEventListener('click', (e) => {
    if (e.target === fondo || e.target.closest('[data-cerrar]')) cerrar();
  });
  return { hoja: fondo.querySelector('.hoja'), cerrar };
}

export function confirmar(texto) {
  return window.confirm(texto);
}

export function mensajeError(error) {
  const texto = error?.message || String(error);
  if (/Failed to fetch|NetworkError|Load failed/i.test(texto)) {
    return 'Sin conexión. Comprueba internet e inténtalo de nuevo.';
  }
  return texto;
}
