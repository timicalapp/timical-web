# Pruebas de TimiCal Web

Todo usa datos inventados: nunca toca la base de datos de verdad. Hace falta Python con Playwright y Chrome.

```bash
cd pruebas
bash montar.sh            # monta la web con una base de datos en memoria (puerto 8123)
python3 funciona.py       # fichar, turnos de noche, deshacer, sin conexión, apariencia, barra
python3 portal.py          # script y atajo que leen las horas del portal
python3 globo.py          # globo de cambios de turnos en «Resumen»
python3 descansos.py      # descanso de cada turno según su duración y la fecha
python3 ausencias.py       # permisos y ausencias: cuentas, Listado y copia
python3 complementarias.py # horas complementarias dentro de un turno
python3 recap.py          # resumen del año
python3 domingos.py       # los domingos trabajados cuentan como festivos
python3 contraste.py      # contraste en los cuatro temas
bash sql.sh               # funciones de supabase/schema.sql (PostgreSQL 16 local)
python3 copia_eq.py       # copias de seguridad automáticas (PostgreSQL 16 local)
```

Todas las líneas deben salir con ✓. Si `copia_eq.py` se corta a medias, cierra su PostgreSQL (puerto 5499) antes de repetirla. Tras cambiar la web, vuelve a ejecutar `montar.sh`.

- `node widget.mjs salida.html`: ejecuta el script del widget de Scriptable con un imitador y lo dibuja (pequeño y mediano).
