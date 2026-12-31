# TimiCal Web · estado y tareas

Última actualización: 30 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.23.0 (comprobar que GitHub Pages la ha desplegado: el 30-12 había cola), en `main`.
- **A medias:** nada.
- **Para volver atrás:** rama `version-0.9.0` (antes del rediseño); las demás versiones, por su commit.

## Espera algo de ella

- Widget de Scriptable (0.22.0, hecho): que lo active en Ajustes → Atajos, lo pegue en Scriptable y diga cómo se ve. Desde Scriptable, `webapp://` abría Scriptable; la webview sí le funciona. 0.23.0: abre en webview y ficha desde el script (opciones ABRIR_CON y FICHAR_CON). Falta que lo pruebe.
- Ver en su iPhone el «Resumen del año» con sus datos (0.20.0), incluido «Guardar como imagen».
- Probar en su iPhone «Horas complementarias» (0.18.0) con el turno del 7 de enero.
- Cierres especiales: confirmado (30-12-2026) que cuentan como trabajados. Encender el interruptor y ver que
  el Resumen del año los suma (hace falta la jornada puesta para esas fechas). Propuesto, sin respuesta:
  decir bajo el interruptor cuánto suma o por qué no.
- Ver en su iPhone que los domingos fichados ya cuentan en «Festivos trabajados» (0.17.1).
- Ver en su iPhone los permisos (0.17) y que la base de datos quedó actualizada.
- Ver en su iPhone el nuevo Ajustes y las tarjetas de calendario (0.16).
- Probar en su iPhone «Horas → Traer del portal» (0.15): el script de Userscripts y el atajo, y decir cuál le
  va bien. Probado solo con una ventana de Totales inventada.
- Confirmar qué horario sale en la web para el turno del 7 de enero (la app sí marcó el cambio y la web no).
- Montar el atajo semanal «Copia TimiCal»: Ajustes → Copias automáticas → «Copias con el atajo».
- Probar en su iPhone el diseño (0.10), el atajo de copia (0.11), el globo (0.12) y los descansos (0.13): solo se han probado en
  Chrome con tamaños de iPhone, no en Safari de un iPhone de verdad.

## Pendiente

Nada más pedido sin hacer.

A revisar: `pruebas/ausencias.py` se atasca en su último paso («se quita») según la fecha del día (también
con la 0.18.0).

Ideas para proponerle, no empezar sin su visto bueno:

1. Detectar los cambios de turnos también con la app cerrada (tarea programada en la base de datos). Ahora se
   miran al abrir o volver a la app (salvo que se acabe de hacer: 2 minutos de margen).
2. Número en el icono de la pantalla de inicio cuando haya cambios (iOS pide permiso de notificaciones).
3. Actualizar las capturas de `docs/imagenes/` con el diseño nuevo.
4. Poder cambiar también los límites de 6 h y 8 h de los descansos, si la empresa los cambiara.

## Decisiones tomadas

- Horas complementarias: se apunta cuántas tiene un día, no cuáles. No suman a las horas reales. Si iban
  dentro del turno previsto, se restan también de lo previsto; si se hicieron además, no.
- Cierres especiales: interruptor apagado de inicio. Cada día suma la jornada semanal de esa fecha / 5, salvo
  si ese día ya tiene fichajes o un permiso que cuenta. Los que aún no han llegado van a las horas previstas.
- Resumen del año: una «tanda» de mañanas o tardes son turnos seguidos del mismo tipo; librar en medio no la corta.
- Los domingos trabajados cuentan como festivos trabajados, también en el objetivo anual. Se calcula por la
  fecha, así que vale para los fichajes anteriores sin tocar lo guardado.
- La app de iPhone en Swift se deja de usar; manda la web.
- La apariencia (estilo, tema y barra) se guarda en la cuenta: es de una sola persona.
- Globo de «Resumen»: cuenta los cambios de horario sin ver. Se quita al abrir la lista de cambios, no al
  entrar en Resumen. Con cambios sin ver, la tarjeta «Cambios de horario» va la primera, aunque esté oculta.
- Descanso de los turnos: va por fechas (`js/descansos.js`), para que un cambio no mueva las horas anteriores. Al
  guardarlo se corrigen los turnos ya guardados desde esa fecha. Las revisiones de turnos guardadas no se rehacen.
- En Fichar no se ve pasar el tiempo: ni cronómetro ni anillo que avance. No le gusta; no volver a ponerlo.
- `mantener-activo.yml` reactiva las tareas cada día y, tras 45 días sin cambios, sube un registro vacío a `main`.
- El alojamiento se queda en GitHub Pages. En los bloqueos de los días de fútbol usa una VPN.
- La copia de GitHub va cifrada con la contraseña de la base de datos y se guarda 90 días.

## Historial

- 0.21.0 (30-12-2026): resumen del año con «horas más extremas» y «días señalados».
- 0.20.1 (30-12-2026): la tarjeta del «Resumen del año» sigue al mes o año que se mira (antes salía en todos).
- 0.20.0 (30-12-2026): «Resumen del año» en pantallas; se ofrece en diciembre y enero y al ver años pasados. Antes: `version-0.19.0`.
- 0.19.0 (28-12-2026): interruptor para que los cierres especiales cuenten como horas trabajadas. Antes: `version-0.18.0`.
- 0.18.0 (27-12-2026): horas complementarias dentro de un turno (Listado). Antes: `version-0.17.1`.
- 0.17.1 (27-12-2026): los domingos cuentan como festivo al fichar, en Listado, Resumen y PDF. Antes: `version-0.17.0`.
- 0.17.0: permisos y ausencias (Listado, Resumen, PDF y copia de seguridad), sin avisos y con botón visible. Antes: `version-0.16.0`.
- 0.16.0: Ajustes por apartados, calendarios en tarjetas y objetivos anuales con selector de año. Antes: `version-0.15.1`.
- **0.15.1** (25-12-2026): Ajustes → Días libres enseña también los del calendario; «Pasar a mis días libres»
  dice cuántos se añaden y cuántos ya estaban.
- **0.15.0** (25-12-2026): Horas → Traer del portal: dirección configurable, botón «Abrir portal», script para
  Userscripts y código para el atajo (`js/portal.js`).
- **0.14.1** (24-12-2026): el calendario se comprueba cada vez que se abre la app y los cambios se guardan
  antes que los turnos, para que un corte a medias no los pierda.
- **0.14.0** (23-12-2026): Fichar sin cronómetro. Las tareas programadas de GitHub se mantienen activas solas.
- **0.13.0** (23-12-2026): descanso de cada turno configurable y con fecha en Ajustes → Jornada, descansos y normas.
- **0.12.0** (23-12-2026): globo de cambios de turnos en «Resumen»; se comprueban al volver a la app en
  cualquier pantalla. Notas de relevo y pruebas en el repositorio.
- **0.11.0** (23-12-2026): copias automáticas en GitHub (lunes) y con un atajo a iCloud.
- **0.10.0** (23-12-2026): rediseño Liquid Glass / Normal, turnos de noche, deshacer, fichar sin conexión.
- **0.9.0**: cambios de horario, avisos de descanso, gestionar datos, colores y primeros pasos.
