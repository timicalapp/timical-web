// Fichar sin conexión: el toque se guarda en este dispositivo con su hora y se
// envía al recuperar internet. Cada toque lleva un id, así que aunque llegue
// dos veces a la base de datos solo cuenta una.
const clave = (usuario) => `timical.cola.${usuario}`;

export function pendientes(usuario) {
  try {
    const lista = JSON.parse(localStorage.getItem(clave(usuario)) || '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

function guardar(usuario, lista) {
  // Si el dispositivo no deja guardar, el error llega a quien ficha.
  if (lista.length) localStorage.setItem(clave(usuario), JSON.stringify(lista));
  else localStorage.removeItem(clave(usuario));
}

export function anadir(usuario, toque) {
  guardar(usuario, [...pendientes(usuario).filter((t) => t.id !== toque.id), toque]);
}

/** Quita ese toque y los que se hicieron después, que dependían de él. */
export function descartarDesde(usuario, id) {
  const lista = pendientes(usuario);
  const i = lista.findIndex((t) => t.id === id);
  if (i >= 0) guardar(usuario, lista.slice(0, i));
}

export const esFalloDeRed = (error) =>
  navigator.onLine === false
  || /Failed to fetch|NetworkError|Load failed|TimeoutError|AbortError|timed out|aborted|network connection was lost/i.test(error?.message || String(error));

let enMarcha = null;

/**
 * Envía los toques guardados, en orden. Se para en el primero que falle: si
 * es por la red se queda para luego; si no, se apunta el motivo.
 */
export function enviar(usuario, fichar) {
  if (!enMarcha) enMarcha = enviarTodos(usuario, fichar).finally(() => { enMarcha = null; });
  return enMarcha;
}

async function enviarTodos(usuario, fichar) {
  let enviados = 0;
  for (;;) {
    const toque = pendientes(usuario)[0];
    if (!toque) return { enviados, error: null };
    try {
      await fichar({ id: toque.id, momento: toque.momento, esperado: toque.accion });
    } catch (error) {
      if (esFalloDeRed(error)) return { enviados, error: null };
      const texto = error?.message || String(error);
      guardar(usuario, pendientes(usuario).map((t) => (t.id === toque.id ? { ...t, error: texto } : t)));
      return { enviados, error: texto };
    }
    guardar(usuario, pendientes(usuario).filter((t) => t.id !== toque.id));
    enviados++;
  }
}

/** Los fichajes como quedarán cuando se envíen los toques pendientes. */
export function aplicar(fichajes, lista, dia) {
  const r = fichajes.map((f) => ({ ...f }));
  for (const t of lista) {
    if (t.accion === 'entrada') {
      r.push({ id: t.id, fecha: dia({ fichajes: r, ahora: new Date(t.momento) }), tipo: 'Turno', periodo: null, hora_inicio: t.momento, hora_fin: null, horas_trabajadas: 0, pendiente: true });
    } else {
      const abierto = r.filter((f) => f.hora_inicio && !f.hora_fin).sort((a, b) => new Date(b.hora_inicio) - new Date(a.hora_inicio))[0];
      if (!abierto) continue;
      abierto.hora_fin = t.momento;
      abierto.horas_trabajadas = Math.max(0, Math.round((new Date(t.momento) - new Date(abierto.hora_inicio)) / 60000)) / 60;
      abierto.pendiente = true;
    }
  }
  return r;
}
