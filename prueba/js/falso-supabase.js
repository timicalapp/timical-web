// Base de datos inventada para la versión de prueba: todo vive en memoria.
const isoDia = (f) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`;
const mas = (f, n) => { const r = new Date(f); r.setDate(r.getDate() + n); return r; };
const id = () => crypto.randomUUID();
const USUARIO = { id: '00000000-0000-4000-8000-000000000001', email: 'prueba@ejemplo.com' };
let azar = 7; const al = (n) => { azar = (azar * 16807) % 2147483647; return azar % n; };
const T = { fichajes: [], jornadas_previstas: [], dias_libres: [], festivos_personalizados: [], objetivos: [], registros_horas: [], ajustes: [], revisiones_turnos: [], tokens_atajo: [], tokens_calendario: [], ausencias: [] };
const CLAVES = { jornadas_previstas: ['fecha'], dias_libres: ['fecha', 'tipo'], objetivos: ['anio'], ajustes: ['user_id'], tokens_atajo: ['user_id'], tokens_calendario: ['user_id'] };

function sembrar() {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const anio = hoy.getFullYear();
  const a = (d, h, m = 0) => { const r = new Date(d); r.setHours(h, m, 0, 0); return r; };
  const tramo = (dia, i, f, periodo, extra = {}) => T.fichajes.push({ id: id(), user_id: USUARIO.id, fecha: isoDia(dia), tipo: 'Turno', hora_inicio: i.toISOString(), hora_fin: f ? f.toISOString() : null, horas_trabajadas: f ? Math.round((f - i) / 60000) / 60 : 0, periodo, es_festivo: false, notas: null, importado_en: null, ...extra });
  const libre = (d, tipo) => T.dias_libres.push({ user_id: USUARIO.id, fecha: isoDia(d), tipo, origen: 'manual' });
  const vac = new Set();
  for (let i = 0; i < 14; i++) { const d = new Date(anio, 7, 3 + i); vac.add(isoDia(d)); if (d.getDay() % 6) libre(d, 'vacaciones'); }
  for (const n of [28, 29]) { const d = new Date(anio, 11, n); vac.add(isoDia(d)); libre(d, 'vacaciones'); }
  for (const m of [1, 3, 5, 8, 10]) { const d = new Date(anio, m, 1); while (d.getDay() !== 6) d.setDate(d.getDate() + 1); libre(d, 'finDeSemana'); libre(mas(d, 1), 'finDeSemana'); vac.add(isoDia(d)); vac.add(isoDia(mas(d, 1))); }
  const noches = new Set([8, 9, 36].map((n) => isoDia(mas(hoy, -n))));
  const festivos = new Set([`${anio}-10-12`, `${anio}-12-08`, `${anio}-05-01`]);
  for (let d = new Date(anio, 0, 2); d < mas(hoy, 24); d = mas(d, 1)) {
    const dia = isoDia(d);
    const semana = Math.floor((d - new Date(anio, 0, 5)) / 604800000);
    const libraEntre = [3, 0], ds = d.getDay();
    const esHoy = dia === isoDia(hoy);
    if (!esHoy && !noches.has(dia) && (vac.has(dia) || ds === libraEntre[0] || (ds === 0 && semana % 2) || (ds === 2 && !(semana % 2)))) continue;
    const tarde = semana % 2 === 1;
    let i = a(d, tarde ? 13 : 7), f = a(d, tarde ? 21 : 15), noche = noches.has(dia);
    if (noche) { i = a(d, 22); f = a(mas(d, 1), 7); }
    const ev = (f - i) / 60000;
    T.jornadas_previstas.push({ user_id: USUARIO.id, fecha: dia, minutos_trabajo: ev > 480 ? ev - 60 : ev - 30, minutos_evento: ev, importado_en: null, inicio: i.toISOString(), fin: f.toISOString() });
    if (d >= hoy) continue;
    const des = [0, 3, -4, 6, 11, -2][al(6)], des2 = [0, 8, 14, 2, 25, -6][al(6)], fest = festivos.has(dia) ? { es_festivo: true, tipo: 'Festivo' } : {};
    const x = (h, m) => new Date(h.getTime() + m * 60000);
    if (noche) { tramo(d, i, x(i, 240), 'Noche'); tramo(d, x(i, 300), x(f, des2 % 9), 'Noche'); }
    else { tramo(d, x(i, des), x(i, 240 + des), tarde ? 'Tarde' : 'Mañana', fest); tramo(d, x(i, 270 + des), x(f, des2), 'Tarde', fest); }
    if (al(40) === 1) tramo(d, a(d, tarde ? 9 : 17), a(d, tarde ? 11 : 19), 'Extra', { tipo: 'Complementarias' });
  }
  if (!globalThis.__sinTurnoHoy) {
    const ahora = new Date(); ahora.setSeconds(0, 0);
    const i1 = new Date(ahora - 322 * 60000), f1 = new Date(ahora - 118 * 60000), i2 = new Date(ahora - 88 * 60000);
    tramo(i1, i1, f1, 'Mañana'); tramo(i1, i2, null, 'Tarde');
  }
  for (const y of [anio, anio + 1]) T.objetivos.push({ user_id: USUARIO.id, anio: y, horas_anuales: 1560, objetivo_festivos: 7, objetivo_dias_vacaciones: 25, objetivo_fines_de_semana: 10, objetivo_compensacion_festivos: 7, objetivo_cierre_especial: 3 });
  for (const m of [9, 10, 11]) for (const [c, h] of [['ES Regular', 128.5 + m], ['ES Festivo trabajado', m === 10 ? 7.5 : 0], ['ES Vacaciones - Away', 0]]) T.registros_horas.push({ id: id(), user_id: USUARIO.id, anio, mes: m, codigo: c, horas_decimales: h, importado_en: new Date().toISOString() });
  const enDos = isoDia(mas(hoy, 5));
  T.ajustes.push({ user_id: USUARIO.id, datos: {
    primerosPasosHecho: true, icsUrl: 'https://ejemplo.com/turnos.ics', ultimaSincronizacion: new Date().toISOString(), zona: Intl.DateTimeFormat().resolvedOptions().timeZone,
    festivosLocalidad: [['01-01', 'Año Nuevo'], ['01-06', 'Día de Reyes'], ['05-01', 'Día del Trabajo'], ['10-12', 'Día de la Hispanidad'], ['12-08', 'La Inmaculada'], ['12-25', 'Navidad']].flatMap(([d, n]) => [anio, anio + 1].map((y) => ({ fecha: `${y}-${d}`, nombre: n }))),
    cambiosHorario: [{ id: id(), dia: mas(hoy, 5).toISOString(), detectado: new Date().toISOString(), antesInicio: a(mas(hoy, 5), 7).toISOString(), antesFin: a(mas(hoy, 5), 15).toISOString(), despuesInicio: a(mas(hoy, 5), 13).toISOString(), despuesFin: a(mas(hoy, 5), 21).toISOString(), visto: false }],
    ...(globalThis.__ajustes ?? {})
  } });
}
sembrar();

class Consulta {
  constructor(tabla) { this.t = tabla; this.f = []; this.o = []; this.op = 'select'; }
  select(c, o) { if (this.op !== 'select') this.devuelve = true; return this; }
  insert(v) { this.op = 'insert'; this.v = v; return this; }
  upsert(v, o = {}) { this.op = 'upsert'; this.v = v; this.ign = o.ignoreDuplicates; return this; }
  update(v) { this.op = 'update'; this.v = v; return this; }
  delete() { this.op = 'delete'; return this; }
  eq(c, v) { this.f.push((x) => x[c] === v || (c.startsWith('hora') && x[c] && v && +new Date(x[c]) === +new Date(v))); return this; }
  is(c, v) { this.f.push((x) => (x[c] ?? null) === v); return this; }
  gte(c, v) { this.f.push((x) => x[c] >= v); return this; }
  lte(c, v) { this.f.push((x) => x[c] <= v); return this; }
  lt(c, v) { this.f.push((x) => x[c] < v); return this; }
  in(c, v) { this.f.push((x) => v.includes(x[c])); return this; }
  not(c) { this.f.push((x) => x[c] != null); return this; }
  like(c, v) { this.f.push((x) => String(x[c] ?? '').startsWith(v.replace('%', ''))); return this; }
  order(c, o = {}) { this.o.push([c, o.ascending === false ? -1 : 1]); return this; }
  range(a, b) { this.r = [a, b]; return this; }
  limit(n) { this.r = [0, n - 1]; return this; }
  single() { this.uno = true; return this; }
  maybeSingle() { this.uno = true; return this; }
  abortSignal() { return this; }
  ejecutar() {
    if (globalThis.__sinRed) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
    const filas = T[this.t]; let r = filas.filter((x) => this.f.every((g) => g(x)));
    const lista = [].concat(this.v ?? []).map((v) => ({ ...v }));
    if (this.op === 'delete') { T[this.t] = filas.filter((x) => !r.includes(x)); }
    else if (this.op === 'update') r.forEach((x) => Object.assign(x, structuredClone(this.v)));
    else if (this.op === 'insert' || this.op === 'upsert') {
      r = lista.map((v) => {
        v.user_id ??= USUARIO.id;
        const ks = CLAVES[this.t];
        const ya = this.op === 'upsert' && ks && filas.find((x) => ks.every((k) => x[k] === v[k]));
        if (ya) { if (!this.ign) Object.assign(ya, structuredClone(v)); return ya; }
        const n = { ...(ks ? {} : { id: id() }), origen: 'manual', ...structuredClone(v) }; filas.push(n); return n;
      });
    }
    for (const [c, s] of [...this.o].reverse()) r = [...r].sort((a, b) => (a[c] > b[c] ? s : a[c] < b[c] ? -s : 0));
    if (this.r) r = r.slice(this.r[0], this.r[1] + 1);
    return { data: structuredClone(this.uno ? r[0] ?? null : r), error: null };
  }
  then(si, no) { return new Promise((r) => setTimeout(r, globalThis.__retraso ?? 15)).then(() => this.ejecutar()).then(si, no); }
}

import { diaTurno } from './turnoNoche.js';
globalThis.__diaTurno = diaTurno;
const recibidos = new Map();
const RPC = {
  fichar_web({ p_id, p_momento, p_esperado }) {
    if (recibidos.has(p_id)) return recibidos.get(p_id);
    const ahora = new Date(p_momento ?? Date.now()); ahora.setSeconds(0, 0);
    const dia = globalThis.__diaTurno({ fichajes: T.fichajes, jornadas: T.jornadas_previstas, ahora });
    const abierto = T.fichajes.filter((f) => f.fecha === dia && f.hora_inicio && !f.hora_fin).at(-1);
    const hm = (d) => new Date(d).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    let r;
    if (abierto) {
      if (p_esperado === 'entrada') throw new Error(`No coincide: la entrada ya estaba fichada a las ${hm(abierto.hora_inicio)}`);
      const m = Math.max(0, Math.round((ahora - new Date(abierto.hora_inicio)) / 60000));
      r = { accion: 'salida', id: abierto.id, hora: ahora.toISOString(), minutos: m, periodo_anterior: abierto.periodo, mensaje: `Salida ${hm(ahora)} · ${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} h` };
      Object.assign(abierto, { hora_fin: ahora.toISOString(), horas_trabajadas: m / 60 });
    } else {
      if (p_esperado === 'salida') throw new Error('No coincide: la salida ya estaba fichada');
      const h = ahora.getHours(), periodo = h >= 21 || h < 6 ? 'Noche' : h < 14 ? 'Mañana' : 'Tarde';
      const n = { id: id(), user_id: USUARIO.id, fecha: dia, tipo: 'Turno', hora_inicio: ahora.toISOString(), hora_fin: null, horas_trabajadas: 0, periodo, es_festivo: false };
      T.fichajes.push(n);
      r = { accion: 'entrada', id: n.id, hora: n.hora_inicio, periodo, mensaje: `Entrada ${hm(ahora)} · ${periodo}` };
    }
    recibidos.set(p_id, r); return r;
  },
  fusionar_ajustes({ p_cambios, p_app, p_app_quitar }) {
    const a = T.ajustes[0]; a.datos = { ...a.datos, ...structuredClone(p_cambios) };
    if (p_app) { a.datos.ajustesApp = { ...(a.datos.ajustesApp ?? {}), ...p_app }; for (const k of p_app_quitar ?? []) delete a.datos.ajustesApp[k]; }
    return structuredClone(a.datos);
  },
  descargar_ics() { throw new Error('En la versión de prueba no se descargan calendarios.'); },
  descargar_festivos() { throw new Error('En la versión de prueba no se descargan festivos.'); }
};
globalThis.__T = T;

export function createClient() {
  const sesion = { user: USUARIO };
  let dentro = true; const oyentes = [];
  return {
    from: (t) => new Consulta(t),
    rpc(n, p) {
      const pr = new Promise((r) => setTimeout(r, globalThis.__retraso ?? 60)).then(() => {
        if (globalThis.__sinRed) return { data: null, error: { message: 'TypeError: Failed to fetch' } };
        try { return { data: RPC[n](p), error: null }; } catch (e) { return { data: null, error: { message: e.message } }; }
      });
      pr.abortSignal = () => pr; return pr;
    },
    auth: {
      getSession: async () => ({ data: { session: dentro ? sesion : null }, error: null }),
      onAuthStateChange(f) { oyentes.push(f); },
      signOut: async () => { dentro = false; oyentes.forEach((f) => f('SIGNED_OUT')); },
      signInWithPassword: async () => { dentro = true; return { data: { session: sesion }, error: null }; },
      signUp: async () => ({ data: {}, error: { message: 'Signups not allowed' } }),
      resetPasswordForEmail: async () => ({ error: null }), updateUser: async () => ({ error: null })
    }
  };
}

// ---- Supuestos de permisos y ausencias (solo en la versión de prueba) ----
(() => {
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const hoyS = isoDia(hoy);
  const noche = isoDia(mas(hoy, -9));
  const usados = new Set([isoDia(mas(hoy, -8)), noche, isoDia(mas(hoy, -36))]);
  const turnos = T.jornadas_previstas.filter((j) => j.fecha < hoyS && !j.fecha.endsWith('12-25') && !j.fecha.endsWith('12-08') && j.fecha >= `${hoy.getFullYear()}-11-01`)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const uno = () => { const j = turnos.find((x) => !usados.has(x.fecha)); usados.add(j.fecha); return j; };
  // n turnos libres en fechas casi seguidas (para varios días).
  const seguidos = (n) => {
    for (let i = 0; i + n <= turnos.length; i++) {
      const g = turnos.slice(i, i + n);
      const salto = (new Date(g[0].fecha) - new Date(g[n - 1].fecha)) / 86400000;
      if (salto <= n && g.every((x) => !usados.has(x.fecha))) { g.forEach((x) => usados.add(x.fecha)); return [g[n - 1].fecha, g[0].fecha]; }
    }
  };
  const h = (j, horas) => new Date(+new Date(j.inicio) + horas * 3600000);
  const fin = (j) => new Date(j.fin);
  const limpiar = (desde, hasta = desde) => { T.fichajes = T.fichajes.filter((f) => f.fecha < desde || f.fecha > hasta); };
  const fichar = (fecha, i, f) => T.fichajes.push({ id: id(), user_id: USUARIO.id, fecha, tipo: 'Turno', periodo: i.getHours() >= 21 || i.getHours() < 6 ? 'Noche' : i.getHours() < 12 ? 'Mañana' : 'Tarde', hora_inicio: i.toISOString(), hora_fin: f.toISOString(), horas_trabajadas: (f - i) / 3600000, es_festivo: false, notas: null, importado_en: null });
  const aus = (desde, hasta, motivo, extra = {}) => T.ausencias.push({ id: id(), user_id: USUARIO.id, desde, hasta, motivo, cuenta: true, inicio: null, fin: null, nota: null, ...extra });
  const rato = (i, f) => ({ inicio: i.toISOString(), fin: f.toISOString() });
  const lista = [];
  const supuesto = (titulo, detalle, dia) => lista.push({ titulo, detalle, dia });

  let j = uno(); limpiar(j.fecha); fichar(j.fecha, h(j, 0), h(j, 3)); fichar(j.fecha, h(j, 5), fin(j));
  aus(j.fecha, j.fecha, 'Visita médica', { ...rato(h(j, 3), h(j, 5)), nota: 'Especialista' });
  supuesto('Médico a mitad de turno', 'Salida, entrada y el hueco marcado', j.fecha);

  j = uno(); limpiar(j.fecha); fichar(j.fecha, h(j, 0), h(j, 3)); fichar(j.fecha, h(j, 5), fin(j));
  supuesto('Hueco sin marcar (pruébalo tú)', 'Toca «Marcar permiso o ausencia»', j.fecha);

  j = uno(); limpiar(j.fecha); fichar(j.fecha, h(j, 0), h(j, 5));
  aus(j.fecha, j.fecha, 'Visita médica', rato(h(j, 5), fin(j)));
  supuesto('Salgo antes y no vuelvo', 'El rato va hasta el final del turno', j.fecha);

  j = uno(); limpiar(j.fecha); fichar(j.fecha, h(j, 2), fin(j));
  aus(j.fecha, j.fecha, 'Visita médica', rato(h(j, 0), h(j, 2)));
  supuesto('Llego más tarde', 'El rato va desde el inicio del turno', j.fecha);

  j = uno(); limpiar(j.fecha); fichar(j.fecha, h(j, 0), h(j, 2));
  aus(j.fecha, j.fecha, 'Enfermedad de corta duración', { nota: 'Me voy a casa' });
  supuesto('Me pongo malo trabajando', 'Día completo: cuenta lo que faltaba', j.fecha);

  let [d, a] = seguidos(2); limpiar(d, a); aus(d, a, 'Duelo');
  supuesto('Duelo', 'Varios días completos', d);

  [d, a] = seguidos(3); limpiar(d, a); aus(d, a, 'Enfermedad de corta duración');
  supuesto('Baja corta', 'Tres turnos seguidos', d);

  d = `${hoy.getFullYear()}-10-05`; a = `${hoy.getFullYear()}-10-25`; limpiar(d, a); aus(d, a, 'Enfermedad de larga duración');
  supuesto('Baja larga (octubre)', 'Tres semanas: los días libres no suman', d);

  j = uno(); limpiar(j.fecha); fichar(j.fecha, h(j, 0), h(j, 4)); fichar(j.fecha, h(j, 6), fin(j));
  aus(j.fecha, j.fecha, 'Asunto propio', { ...rato(h(j, 4), h(j, 6)), cuenta: false });
  supuesto('Permiso que no cuenta', 'Motivo añadido: se queda en negativo', j.fecha);

  j = T.jornadas_previstas.find((x) => x.fecha === noche); limpiar(noche); fichar(noche, h(j, 0), h(j, 3)); fichar(noche, h(j, 5), fin(j));
  aus(noche, noche, 'Visita médica', { ...rato(h(j, 3), h(j, 5)), nota: 'Urgencias' });
  supuesto('Turno de noche', 'El rato cae pasada la medianoche', noche);

  j = T.jornadas_previstas.filter((x) => x.fecha > hoyS).sort((x, y) => x.fecha.localeCompare(y.fecha))[0];
  if (j) { aus(j.fecha, j.fecha, 'Visita médica', { ...rato(h(j, 2), h(j, 4)), nota: 'Cita ya dada' }); supuesto('Cita futura', 'Apuntada; no suma hasta que pase', j.fecha); }

  T.ajustes[0].datos.motivosAusencia = [{ nombre: 'Asunto propio', cuenta: false }];
  globalThis.__supuestos = lista;
})();
