# «Resumen del año»: cuándo se ofrece, las cifras y las pantallas.
from playwright.sync_api import sync_playwright

JS = """async () => {
  const m = await import('/js/recapDatos.js');
  const f = (fecha, hora) => ({ fecha, tipo: 'Turno', es_festivo: false, horas_trabajadas: 6,
    hora_inicio: `${fecha}T${hora}:00:00`, hora_fin: `${fecha}T${String(+hora + 6).padStart(2, '0')}:00:00` });
  // Tres tardes (con un día libre en medio), una mañana y una tarde. El 6 es domingo.
  const d = m.datosRecap({ anio: 2025, fichajes: [f('2025-04-01', '15'), f('2025-04-02', '15'), f('2025-04-04', '15'),
    f('2025-04-05', '08'), f('2025-04-06', '15')], jornadas: [], diasLibres: [], objetivos: { horas_anuales: 100 } });
  return {
    destacado: [
      ['mes', 2026, 12, '2026-12-30'], ['mes', 2026, 11, '2026-12-30'], ['mes', 2027, 1, '2026-12-30'], ['mes', 2027, 12, '2026-12-30'],
      ['mes', 2027, 1, '2027-01-05'], ['mes', 2026, 12, '2027-01-05'], ['mes', 2027, 2, '2027-01-05'], ['mes', 2026, 12, '2027-03-05'],
      ['trimestre', 2026, 12, '2026-12-30'], ['anio', 2026, 1, '2026-12-30'], ['anio', 2027, 1, '2026-12-30'], ['anio', 2028, 1, '2026-12-30'],
      ['anio', 2026, 1, '2027-03-05'], ['anio', 2027, 1, '2027-03-05']
    ].map(([modo, anio, mes, hoy]) => m.anioDestacado({ modo, anio, mes, hayDatos: true }, hoy)),
    tandas: [d.tandaTarde.dias, d.tandaTarde.desde, d.tandaTarde.hasta, d.tandaManana.dias],
    extremos: [d.madrugon.hora, d.trasnoche.hora, d.senalados.map((s) => s.estado).join()],
    cifras: [d.dias, d.minutos / 60, d.domingos, d.tardes, d.mananas, d.racha.dias, d.meses[3] / 60]
  };
}"""
ESPERADO = {'destacado': [2026, None, None, None, 2026, 2026, None, None, None, 2026, None, None, 2026, None],
            'tandas': [3, '1 de abril', '4 de abril', 1], 'cifras': [5, 30, 1, 4, 1, 3, 30],
            'extremos': ['8:00', '21:00', 'sinDatos,sinDatos,libre,libre,libre']}

with sync_playwright() as p:
    nav = p.chromium.launch(channel='chrome')
    g = nav.new_page(viewport={'width': 390, 'height': 740}, service_workers='block')
    errores = []
    g.on('pageerror', lambda e: errores.append(str(e)))
    g.goto('http://127.0.0.1:8123/')
    r = g.evaluate(JS)
    for k, v in ESPERADO.items():
        print('✓' if r[k] == v else '✗', k, r[k])
    g.goto('http://127.0.0.1:8123/index.html#/resumen')
    g.wait_for_timeout(1500)
    g.evaluate("(async () => (await import('/js/recapDatos.js')).verRecap(new Date().getFullYear()))()")
    g.wait_for_timeout(900)
    total = g.locator('.recap-dia').count()
    print('✓' if total >= 7 else '✗', 'pantallas', total)
    for i in range(total):
        g.screenshot(path=f'/tmp/v{i}.png')
        if i < total - 1:
            g.mouse.click(300, 300); g.wait_for_timeout(1300)
    g.click('.recap-cerrar')
    print('✓' if not g.locator('.recap').count() else '✗', 'se cierra')
    print('✓' if not errores else '✗', 'sin errores', errores)
    nav.close()
