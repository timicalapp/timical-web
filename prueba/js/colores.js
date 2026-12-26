// Colores del calendario (Services/PaletaColores.swift). Se guardan en
// ajustesApp con las claves de la app («color.vacaciones»…), así viajan en la
// copia de seguridad en los dos sentidos.
export const ELEMENTOS = [
  { id: 'vacaciones', titulo: 'Vacaciones', fondo: true, defecto: '#34C759' },
  { id: 'finDeSemana', titulo: 'Fin de semana libre', fondo: true, defecto: '#AF52DE' },
  { id: 'compensacion', titulo: 'Compensación de festivos', fondo: true, defecto: '#FF9500' },
  { id: 'cierreEspecial', titulo: 'Cierre especial', fondo: true, defecto: '#30B0C7' },
  { id: 'turno', titulo: 'Turno en el calendario', fondo: false, defecto: '#007AFF' },
  { id: 'festivo', titulo: 'Festivo', fondo: false, defecto: '#FF3B30' },
  { id: 'fichado', titulo: 'Día fichado', fondo: false, defecto: '#8E8E93' }
];

const valido = (t) => /^#[0-9a-f]{6}$/i.test(String(t ?? '').trim());

export function color(ajustes, id) {
  const e = ELEMENTOS.find((x) => x.id === id);
  const guardado = ajustes?.ajustesApp?.[`color.${id}`];
  return valido(guardado) ? guardado.trim().toUpperCase() : e.defecto;
}

/** Los colores con los nombres que usa el Listado (tipos de día libre y puntos). */
export function paletaListado(ajustes) {
  return {
    vacaciones: color(ajustes, 'vacaciones'),
    finDeSemana: color(ajustes, 'finDeSemana'),
    festivo: color(ajustes, 'compensacion'),
    cierreEspecial: color(ajustes, 'cierreEspecial'),
    turno: color(ajustes, 'turno'),
    festivoDia: color(ajustes, 'festivo'),
    fichado: color(ajustes, 'fichado')
  };
}
