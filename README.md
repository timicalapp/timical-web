# TimiCal Web

La versión web de TimiCal: fichar, listado, resumen y ajustes desde el navegador. Se puede añadir a la pantalla de inicio del iPhone o del iPad, o al Dock del Mac, y se abre como una app con su icono. No caduca y no necesita SideStore.

Funciona con dos servicios gratuitos:

- **GitHub Pages** aloja la web (este repositorio).
- **Supabase** guarda los datos y gestiona las cuentas. Cada persona solo puede ver sus propios datos: lo controlan las reglas de la base de datos, no la web.

La app de iPhone sigue siendo independiente. Las dos usan el mismo formato de copia de seguridad, así que se pueden pasar datos de una a otra en los dos sentidos.

---

## Tener tu propio TimiCal Web

Cada persona tiene su propia copia: su web en su GitHub y su base de datos en su Supabase, con sus datos solo en sus cuentas. **[GUIA.md](GUIA.md)** explica todos los pasos: hacer la copia (fork), crear la base de datos, conectarla para que se actualice sola, poner tus datos en `js/config.js`, crear tu cuenta, instalar los atajos y mantenerla al día con **Sync fork**.

El único archivo que se toca en una copia es `js/config.js`. Lo que mantiene el repositorio original (versión, enlaces de los atajos) está en `js/info.js`, para que las actualizaciones no den conflictos.

## Calendarios

En **Ajustes → Calendarios** puedes pegar la dirección de suscripción de:

- **Trabajo**: tus turnos, para la jornada prevista, el Overtime y Revisar turnos.
- **Vacaciones**: los eventos «Vacaciones», «Fin de semana», «Festivo» o «Compensación» y «Cierre especial» o «Permiso especial» pasan a ser días libres.
- **Festivos**: un calendario de festivos y/o los festivos de tu localidad (Calendarios Nacionales), que se actualizan solos cada mes.

Y al revés: **Ver en tu app Calendario** crea un calendario «TimiCal» al que te suscribes desde el iPhone y que se actualiza solo (turnos, días libres, festivos y, si quieres, fichajes). También puedes exportar un archivo `.ics`.

## Planificador de vacaciones

Ajustes → Planificador de vacaciones. Igual que en la app: marcas cada semana con su tipo (vacaciones, festivos, permiso especial, fin de semana libre), ves los contadores, los avisos de las normas, el estado de la propuesta a la empresa y lo que te han concedido. «Pasar a mis días libres» lleva al Resumen los días de ese año (si repites, se sustituyen). Las semanas y la plantilla se guardan en tu cuenta y viajan en la copia de seguridad de la app (en los dos sentidos).

Las normas se editan en el botón de arriba a la derecha: fechas con aviso, mínimos y máximos de semanas, y los meses de cada tipo.

«Ver PDF de la propuesta» saca el calendario del año en A4 apaisado para entregarlo a la empresa. Los días sin cole se descargan solos de Calendarios Nacionales con la comunidad de tu localidad (Ajustes → Calendarios) y salen con un punto debajo del día; la etapa se elige en el botón de arriba a la derecha.

Pendiente del planificador: importar las normas desde una captura o PDF de la empresa.

## Horas oficiales

Ajustes → Horas oficiales. Las horas por código de pago de cada mes, comparadas con lo fichado (suma de los códigos que cuentan, fichajes y diferencia). Se añaden a mano, pegando texto (una línea por código, lo copiado de la ventana de Totales o el resultado del atajo) o directamente con el atajo «Horas» desde Safari (ver Atajos). Qué códigos cuentan y el prefijo viajan en la copia de seguridad, igual que los registros.

## Resumen: tarjetas e informe

El Resumen va por tarjetas, como en la app: horas y Overtime, por semanas o meses, días y racha más larga, horario, mañanas y tardes, por día de la semana, complementarias y, en la vista de año, objetivo, previsión, festivos y días libres. El botón de ajustes de arriba permite elegir cuáles se ven y en qué orden (se guarda con las mismas claves que la app y viaja en la copia). El botón de compartir saca el informe en PDF del periodo que se ve (mes, trimestre o año): página de resumen y lista de fichajes.

## Atajos

Ajustes → Atajos → «Ver clave e instrucciones». Ahí está la **configuración de los atajos**: un solo texto `dirección-del-proyecto|apikey|clave`, que se puede volver a ver siempre (las claves creadas antes de la 0.8.0 no se guardaban: crea una nueva una vez). Los atajos «Fichar» y «Horas» la dividen por `|` y con ella llaman a tu base de datos, así que el mismo atajo sirve para cualquier copia. Para compartirlos, la acción Texto lleva exactamente `PEGA AQUÍ TU CONFIGURACIÓN` y una pregunta de importación sobre ese campo. Hay un tercer atajo, «Horas» desde una captura: lee la imagen con Apple Intelligence (el prompt está en esa hoja), pregunta de qué mes son las horas (propone el mes pasado, sirve para meses olvidados) y envía las filas `mes;código;horas`. Los enlaces de iCloud van en `js/info.js` (`ATAJO_FICHAR`, `ATAJO_HORAS`) y entonces salen los botones de instalar.

## Pantalla completa en el iPhone

En vertical, iOS 18 abre las apps de la pantalla de inicio con la ventana una barra de estado más corta y la agranda enseguida, salvo que la página se ajuste a esa ventana corta. Desde la 0.6.1 la app mide la pantalla entera cuando está instalada, y el contenido pasa difuminado por detrás de la hora y la batería. No hace falta volver a añadir el icono.

## Qué hay ya y qué falta

**Ya funciona (0.8.2):** fichar (también desde Atajos), listado en lista y en calendario, resumen de mes, trimestre y año, calendarios por URL (trabajo, vacaciones, festivos), festivos de la localidad, exportar a la app Calendario, Revisar turnos con PDF, jornada y normas, importar vacaciones desde el PDF de la empresa, días libres y festivos a mano, objetivos, copias de seguridad compatibles con la app de iPhone, planificador de vacaciones (semanas, contadores, normas y avisos, propuesta a la empresa con PDF, días sin cole, plantilla y paso a días libres), horas oficiales por código de pago (a mano, pegando texto o desde el atajo de Safari), Resumen por tarjetas personalizable con informe en PDF, clave de Atajos que se puede volver a ver, pantalla completa en el iPhone, barra de pestañas flotante y diagnóstico de pantalla.

**Pendiente, comparado con la app de iPhone:**

| Parte | Qué es |
|---|---|
| Planificador (resto) | Importar las normas desde una captura o PDF |
| Horas oficiales: captura | Leer las horas desde una captura de pantalla (en la web necesitaría reconocimiento de texto) |
| Avisos | Recordatorio de fichar la salida y avisos de descanso (en la web necesitan notificaciones push) |
| Gestión de datos | Borrar un mes o la última importación, importar fichajes desde CSV |
| Colores | Cambiar los colores del calendario |
| Asistente inicial | Primeros pasos al crear la cuenta |
| Cambios de horario | Historial de turnos que cambian en el calendario |

**No se puede en una web:** widgets, Siri y botón de Acción sin Atajos, bloqueo con Face ID (se sustituye por la sesión), icono alternativo de la app.

## Archivos

- `index.html`, `manifest.webmanifest`, `sw.js`, `icons/`: la app y su icono.
- `js/config.js`: los datos de tu base de datos (lo único que se cambia en una copia). `js/info.js`: versión y enlaces de los atajos.
- `js/`: la lógica. `api.js` habla con Supabase, `calculos.js` hace las cuentas del Resumen, `ics.js` lee el calendario y `copia.js` gestiona las copias de seguridad.
- `supabase/schema.sql`: tablas, reglas de seguridad y las funciones que usan la web y los atajos. Se aplica solo con la tarea *Actualizar base de datos*.
- `GUIA.md`: cómo tener tu propia copia.
