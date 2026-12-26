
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
