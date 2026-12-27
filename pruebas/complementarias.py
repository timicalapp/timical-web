# Horas complementarias dentro de un turno: cuentas, hoja del día y copia.
from playwright.sync_api import sync_playwright

JS = """async () => {
  const m = await import('/js/calculos.js');
  const c = await import('/js/copia.js');
  const f = (fecha, horas, comp = 0, tipo = 'Turno') => ({ fecha, tipo, es_festivo: false, hora_inicio: fecha + 'T09:00:00Z',
    hora_fin: fecha + 'T17:00:00Z', horas_trabajadas: horas, minutos_complementarios: comp });
  const uno = (ficha, previsto) => { const e = m.estadisticas({ desde: ficha.fecha, hasta: ficha.fecha, fichajes: [ficha],
    jornadas: [{ fecha: ficha.fecha, minutos_trabajo: previsto }] }); return [e.minutosFichados / 60, e.minutosComplementarias / 60, e.minutosDiferencia / 60]; };
  return {
    dentro: uno(f('2026-12-07', 8, 120), 480),   // turno de 8 h con 2 complementarias
    aparte: uno(f('2026-12-07', 8, 120), 360),   // turno de 6 h más 2 complementarias
    todas: uno(f('2026-12-07', 8, 480), 480),
    antes: uno(f('2026-12-07', 7, 120), 480),    // sale 1 h antes
    copia: c.filasDeCopia({ version: 1, fichajes: [{ fecha: '2026-12-07T00:00:00Z', tipo: 'Turno', minutosComplementarios: 120 }] }).fichajes[0].minutos_complementarios
  };
}"""
ESPERADO = {'dentro': [6, 2, 0], 'aparte': [6, 2, 0], 'todas': [0, 8, 0], 'antes': [5, 2, -1], 'copia': 120}

with sync_playwright() as p:
    nav = p.chromium.launch(channel='chrome')
    g = nav.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
    errores = []
    g.on('pageerror', lambda e: errores.append(str(e)))
    g.goto('http://127.0.0.1:8123/')
    r = g.evaluate(JS)
    for k, v in ESPERADO.items():
        print('✓' if r[k] == v else '✗', k, r[k])

    g.goto('http://127.0.0.1:8123/index.html#/listado')
    g.wait_for_timeout(1200)
    g.click('.dias-listado button[data-id] >> nth=0')
    g.click('#comp')
    g.wait_for_timeout(500)
    g.fill('#form-comp input[name=horas]', '2')
    g.fill('#form-comp input[name=minutos]', '0')
    g.screenshot(path='/tmp/comp-hoja.png')
    g.click('#form-comp button[type=submit]')
    g.wait_for_timeout(1200)
    total = g.evaluate("__T.fichajes.reduce((s, f) => s + (f.minutos_complementarios || 0), 0)")
    print('✓' if total == 120 else '✗', 'guardadas desde la hoja', total)
    print('✓' if '2h 00min complementarias' in g.inner_text('main') else '✗', 'se ve en el Listado')
    g.screenshot(path='/tmp/comp-lista.png')
    print('✓' if not errores else '✗', 'sin errores', errores)
    nav.close()
