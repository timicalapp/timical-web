# TimiCal Web · estado y tareas

Última actualización: 23 de diciembre de 2026. Quien cambie algo, lo deja al día (ver `CLAUDE.md`).

## Ahora mismo

- **Publicada:** 0.13.0, en `main`.
- **A medias:** nada.
- **Para volver atrás:** rama `version-0.9.0` (antes del rediseño); las demás versiones, por su commit.

## Espera algo de ella

- Montar el atajo semanal «Copia TimiCal»: Ajustes → Copias automáticas → «Copias con el atajo».
- Decir si se hace la mejora 1 de «Pendiente» (recomendada).
- Probar en su iPhone el diseño (0.10), el atajo de copia (0.11), el globo (0.12) y los descansos (0.13): solo se han probado en
  Chrome con tamaños de iPhone, no en Safari de un iPhone de verdad.

## Pendiente

Nada pedido sin hacer. Ideas para proponerle, no empezar sin su visto bueno:

1. **Recomendada.** Que las tareas programadas no se paren solas: GitHub desactiva las de los repositorios
   públicos tras 60 días sin actividad, y aquí son la copia semanal y la consulta que evita que Supabase se pause.
   Plan: que `mantener-activo.yml` vuelva a activar las tareas con la API de GitHub (`actions: write`).
2. Detectar los cambios de turnos también con la app cerrada (tarea programada en la base de datos). Ahora se
   miran al abrir o volver a la app, si han pasado 6 horas desde la última vez.
3. Número en el icono de la pantalla de inicio cuando haya cambios (iOS pide permiso de notificaciones).
4. Actualizar las capturas de `docs/imagenes/` con el diseño nuevo.
5. Poder cambiar también los límites de 6 h y 8 h de los descansos, si la empresa los cambiara.

## Decisiones tomadas

- La app de iPhone en Swift se deja de usar; manda la web.
- La apariencia (estilo, tema y barra) se guarda en la cuenta: es de una sola persona.
- Globo de «Resumen»: cuenta los cambios de horario sin ver. Se quita al abrir la lista de cambios, no al
  entrar en Resumen. Con cambios sin ver, la tarjeta «Cambios de horario» va la primera, aunque esté oculta.
- Descanso de los turnos: va por fechas (`js/descansos.js`), para que un cambio no mueva las horas anteriores. Al
  guardarlo se corrigen los turnos ya guardados desde esa fecha. Las revisiones de turnos guardadas no se rehacen.
- La copia de GitHub va cifrada con la contraseña de la base de datos y se guarda 90 días.

## Historial

- **0.13.0** (23-12-2026): descanso de cada turno configurable y con fecha en Ajustes → Jornada, descansos y normas.
- **0.12.0** (23-12-2026): globo de cambios de turnos en «Resumen»; se comprueban al volver a la app en
  cualquier pantalla. Notas de relevo y pruebas en el repositorio.
- **0.11.0** (23-12-2026): copias automáticas en GitHub (lunes) y con un atajo a iCloud.
- **0.10.0** (23-12-2026): rediseño Liquid Glass / Normal, turnos de noche, deshacer, fichar sin conexión.
- **0.9.0**: cambios de horario, avisos de descanso, gestionar datos, colores y primeros pasos.
