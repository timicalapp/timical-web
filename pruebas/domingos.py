# Los domingos trabajados cuentan como festivos, aunque el fichaje no lleve la marca.
from playwright.sync_api import sync_playwright

JS = """async () => {
  const m = await import('/js/calculos.js');
  const f = (fecha, es_festivo = false) => ({ fecha, es_festivo, tipo: 'Turno', hora_inicio: fecha + 'T09:00:00Z',
    hora_fin: fecha + 'T17:00:00Z', horas_trabajadas: 8 });
  return m.estadisticas({ desde: '2026-12-01', hasta: '2026-12-31', jornadas: [],
    fichajes: [f('2026-12-27'), f('2026-12-28'), f('2026-12-25', true), f('2026-12-20', true)] }).festivosTrabajados;
}"""

with sync_playwright() as p:
    nav = p.chromium.launch(channel='chrome')
    pagina = nav.new_page()
    pagina.goto('http://127.0.0.1:8123/')
    n = pagina.evaluate(JS)
    print('✓' if n == 3 else '✗', 'domingo sin marca y domingo marcado cuentan una vez:', n)
    nav.close()
