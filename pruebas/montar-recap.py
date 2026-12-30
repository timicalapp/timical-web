# Versión de prueba del «Resumen del año» en una sola página con datos inventados.
# Uso: python3 montar-recap.py salida.html
import pathlib, sys

R = pathlib.Path(__file__).resolve().parent.parent
temas = (R / 'css/temas.css').read_text()
css = temas[temas.index('/* «Resumen del año»'):] + (R / 'css/recap.css').read_text()
js = (R / 'js/recap.js').read_text().replace('export function', 'function')
datos = """const DATOS = { anio: 2026, minutos: 1342 * 60, objetivo: 1328 * 60, dias: 203,
  meses: [118, 104, 121, 112, 109, 98, 121, 61, 117, 131, 124, 126].map((h) => h * 60),
  largo: { minutos: 700, fecha: 'sábado 14 de noviembre' }, racha: { dias: 9, desde: '2', hasta: '10 de marzo' },
  domingos: 18, festivos: 6, complementarias: 42 * 60 + 30, madrugon: { hora: '6:52', fecha: '14 de febrero' }, trasnoche: { hora: '3:04', fecha: '7 de enero' },
  senalados: [['Año Nuevo', 'libre'], ['Reyes', 'trabajado'], ['Nochebuena', 'trabajado'], ['Navidad', 'libre'], ['Nochevieja', 'pendiente']].map(([nombre, estado]) => ({ nombre, estado })),
  tardes: 112, mananas: 91,
  tandaTarde: { dias: 14, desde: '7 de septiembre', hasta: '30 de septiembre' }, tandaManana: { dias: 9, desde: '4 de mayo', hasta: '16 de mayo' },
  vacaciones: 25, findes: 12, cierres: 3, compensacion: 7 };"""

pathlib.Path(sys.argv[1]).write_text(f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><title>Resumen del año de TimiCal (prueba)</title>
<meta name="claude:search" content="Versión de prueba de un resumen del año para una app de fichajes: pantallas a toda pantalla que se pasan tocando, con cifras inventadas.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
body {{ margin: 0; min-height: 100vh; background: #0b0c10; color: #fff; font-family: -apple-system, system-ui, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 16px; }}
{css}</style></head><body>
<p>Prueba con datos inventados</p>
<button class="recap-boton" type="button" id="abrir" style="padding:0 32px">Ver mi 2026</button>
<script>
{js}
{datos}
document.getElementById('abrir').onclick = () => abrirRecap(DATOS);
abrirRecap(DATOS);
</script></body></html>
""")
