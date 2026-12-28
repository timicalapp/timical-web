# Cierres especiales como horas trabajadas: cuentas, interruptor y copia.
from playwright.sync_api import sync_playwright

JS = """async () => {
  const m = await import('/js/calculos.js');
  const libre = (fecha) => ({ fecha, tipo: 'cierreEspecial' });
  const tramos = [{ dia: '2025-01-01', horasSemanales: 30 }, { dia: '2025-07-01', horasSemanales: 40 }];
  const ver = (extra) => { const a = m.resumenAnual({ anio: 2025, jornadas: [], fichajes: [], objetivos: { horas_anuales: 1000 },
    diasLibres: [libre('2025-01-07'), libre('2025-01-07'), libre('2025-08-01')], tramosCierres: tramos, ...extra });
    return [a.minutosCierres / 60, a.minutosReales / 60, a.cierresSinJornada]; };
  const futuro = m.resumenAnual({ anio: 2099, fichajes: [], objetivos: {}, tramosCierres: tramos, diasLibres: [libre('2099-03-02')],
    jornadas: [{ fecha: '2099-03-02', minutos_trabajo: 480 }] });
  return {
    apagado: ver({ tramosCierres: null }),
    cadaJornada: ver({}),
    conFichaje: ver({ fichajes: [{ fecha: '2025-01-07', tipo: 'Turno', horas_trabajadas: 2 }] }),
    sinJornada: ver({ tramosCierres: [] }),
    futuro: [futuro.minutosCierres / 60, futuro.minutosPlanificados / 60]
  };
}"""
ESPERADO = {'apagado': [0, 0, 0], 'cadaJornada': [14, 14, 0], 'conFichaje': [8, 10, 0], 'sinJornada': [0, 0, 2], 'futuro': [0, 8]}

with sync_playwright() as p:
    nav = p.chromium.launch(channel='chrome')
    g = nav.new_page(viewport={'width': 390, 'height': 844}, service_workers='block')
    errores = []
    g.on('pageerror', lambda e: errores.append(str(e)))
    g.goto('http://127.0.0.1:8123/')
    r = g.evaluate(JS)
    for k, v in ESPERADO.items():
        print('✓' if r[k] == v else '✗', k, r[k])

    g.goto('http://127.0.0.1:8123/index.html#/ajustes?s=objetivos')
    g.wait_for_timeout(1200)
    print('✓' if not g.is_checked('#cierres-cuentan') else '✗', 'apagado de inicio')
    g.check('#cierres-cuentan')
    g.wait_for_timeout(800)
    print('✓' if g.evaluate("__T.ajustes[0].datos.cierresCuentan") is True else '✗', 'se guarda')
    g.screenshot(path='/tmp/cierres-ajustes.png', full_page=True)
    g.goto('http://127.0.0.1:8123/index.html#/resumen')
    g.wait_for_timeout(1500)
    print('✓' if not errores else '✗', 'sin errores', errores)
    nav.close()
