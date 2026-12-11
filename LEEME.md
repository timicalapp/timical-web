# TimiCal Web

La versión web de TimiCal: fichar, listado, resumen y ajustes desde el navegador. Se puede añadir a la pantalla de inicio del iPhone o del iPad, o al Dock del Mac, y se abre como una app con su icono. No caduca y no necesita SideStore.

Funciona con dos servicios gratuitos:

- **GitHub Pages** aloja la web (este repositorio).
- **Supabase** guarda los datos y gestiona las cuentas. Cada persona solo puede ver sus propios datos: lo controlan las reglas de la base de datos, no la web.

La app de iPhone sigue siendo independiente. Las dos usan el mismo formato de copia de seguridad, así que se pueden pasar datos de una a otra en los dos sentidos.

---

## Puesta en marcha (una sola vez)

### 1. Supabase

1. Crea una cuenta en supabase.com y un proyecto nuevo, en una región de Europa.
2. **SQL Editor → New query**: pega todo el archivo `supabase/schema.sql` y pulsa **Run**. Debe terminar con «Success». Se puede volver a ejecutar más adelante sin perder datos.
3. **Authentication → URL Configuration**:
   - **Site URL**: la dirección de tu web, por ejemplo `https://TU-USUARIO.github.io/timical-web/`.
   - **Redirect URLs**: añade esa misma dirección.
4. **Project Settings → API** (o el botón **Connect**): copia el **Project URL** y la clave **anon / publishable**.

### 2. La web

1. En `js/config.js`, sustituye `PON_AQUI_TU_PROJECT_URL` y `PON_AQUI_TU_ANON_KEY` por esos dos datos.
2. En GitHub, ve a **Settings → Pages**: en Source elige *Deploy from a branch*, rama `main` y carpeta `/ (root)`. Guarda.
3. En uno o dos minutos la web estará en `https://TU-USUARIO.github.io/timical-web/`.

### 3. Tu cuenta

1. Abre la web y elige **Crear una cuenta**. Te llegará un correo para confirmarla.
2. Si la web es **solo para ti**: en Supabase, **Authentication → Sign In / Providers**, desactiva **Allow new users to sign up**. Así nadie más puede crear cuentas.
3. En **Ajustes → Importar copia de la app de iPhone**, elige la copia `.json` que hace TimiCal (Ajustes → Copia de seguridad).
4. En **Ajustes → Calendario del trabajo**, pega la URL de suscripción y pulsa **Guardar y actualizar**. Cuando la empresa te dé una URL nueva, pégala en el mismo sitio.

### 4. Añadir el icono

- **iPhone / iPad**: abre la web en Safari → botón Compartir → **Añadir a pantalla de inicio**.
- **Mac**: abre la web en Safari → menú Archivo → **Añadir al Dock**.

---

## Base de datos automática

Para que la base de datos se actualice sola cada vez que cambia `supabase/schema.sql` (sin pegar el SQL a mano):

1. En Supabase, pulsa **Connect** (arriba) y elige **Session pooler** (no «Direct»: GitHub no puede usarla). Copia la cadena que empieza por `postgresql://postgres.…`.
2. Cambia `[YOUR-PASSWORD]` (corchetes incluidos) por la contraseña de la base de datos. Si no la tienes o no estás seguro: **Project Settings → Database → Reset database password**, mejor solo con letras y números.
3. En GitHub, en el repositorio: **Settings → Secrets and variables → Actions → New repository secret**. Nombre: `SUPABASE_DB_URL`. Valor: la cadena completa. Guarda.
4. Para probarlo: **Actions → Actualizar base de datos → Run workflow**. Tiene que salir en verde.

A partir de ahí, cada cambio en la base de datos se aplica solo, y la web también se actualiza sola: al abrirla se recarga una vez con la versión nueva.

## Calendarios

En **Ajustes → Calendarios** puedes pegar la dirección de suscripción de:

- **Trabajo**: tus turnos, para la jornada prevista, el Overtime y Revisar turnos.
- **Vacaciones**: los eventos «Vacaciones», «Fin de semana», «Festivo» o «Compensación» y «Cierre especial» o «Permiso especial» pasan a ser días libres.
- **Festivos**: un calendario de festivos y/o los festivos de tu localidad (Calendarios Nacionales), que se actualizan solos cada mes.

Y al revés: **Ver en tu app Calendario** crea un calendario «TimiCal» al que te suscribes desde el iPhone y que se actualiza solo (turnos, días libres, festivos y, si quieres, fichajes). También puedes exportar un archivo `.ics`.

## Fichar con Atajos, Siri o el botón de Acción

En **Ajustes → Fichar con Atajos**, crea tu clave personal. La web te muestra los datos y los pasos para montar el atajo: una acción «Obtener contenido de URL» con método POST. La clave solo se enseña una vez. Si la pierdes, crea otra y la anterior deja de funcionar.

## Que Supabase no se duerma

Supabase pausa los proyectos gratuitos que pasan una semana sin uso. La tarea `.github/workflows/mantener-activo.yml` hace una consulta pequeña cada día para evitarlo. Si el repositorio pasa 60 días sin cambios, GitHub desactiva las tareas programadas: avisa por correo y se reactivan con un clic en la pestaña Actions. Si aun así se pausara, los datos no se pierden: se reactiva desde el panel de Supabase.

## Si un compañero quiere la suya

Que haga un *fork* (copia) de este repositorio y siga los mismos pasos con **su propio** proyecto de Supabase. Así sus datos quedan en su cuenta, no en la tuya.

---

## Planificador de vacaciones

Ajustes → Planificador de vacaciones. Igual que en la app: marcas cada semana con su tipo (vacaciones, festivos, permiso especial, fin de semana libre), ves los contadores, los avisos de las normas, el estado de la propuesta a la empresa y lo que te han concedido. «Pasar a mis días libres» lleva al Resumen los días de ese año (si repites, se sustituyen). Las semanas y la plantilla se guardan en tu cuenta y viajan en la copia de seguridad de la app (en los dos sentidos).

Las normas se editan en el botón de arriba a la derecha: fechas con aviso, mínimos y máximos de semanas, y los meses de cada tipo.

«Ver PDF de la propuesta» saca el calendario del año en A4 apaisado para entregarlo a la empresa. Los días sin cole se descargan solos de Calendarios Nacionales con la comunidad de tu localidad (Ajustes → Calendarios) y salen con un punto debajo del día; la etapa se elige en el botón de arriba a la derecha.

Pendiente del planificador: importar las normas desde una captura o PDF de la empresa.

## Horas oficiales (0.7.0)

Ajustes → Horas oficiales. Las horas por código de pago de cada mes, comparadas con lo fichado (suma de los códigos que cuentan, fichajes y diferencia). Se añaden a mano, pegando texto (una línea por código, lo copiado de la ventana de totales o el resultado del atajo) o directamente desde el atajo de Safari: al final del atajo, «Obtener contenido de URL» con POST a `…/rest/v1/rpc/importar_horas_con_token` y el cuerpo `p_token` (la clave de Atajos) y `p_datos` (el resultado del JavaScript). En la pantalla de importar están la URL y los pasos. Qué códigos cuentan y el prefijo viajan en la copia de seguridad, igual que los registros.

## Resumen: tarjetas e informe (0.8.0)

El Resumen va por tarjetas, como en la app: horas y Overtime, por semanas o meses, días y racha más larga, horario, mañanas y tardes, por día de la semana, complementarias y, en la vista de año, objetivo, previsión, festivos y días libres. El botón de ajustes de arriba permite elegir cuáles se ven y en qué orden (se guarda con las mismas claves que la app y viaja en la copia). El botón de compartir saca el informe en PDF del periodo que se ve (mes, trimestre o año): página de resumen y lista de fichajes.

## Atajos y clave

Ajustes → Atajos → «Ver clave e instrucciones»: la clave se puede volver a ver siempre (las creadas antes de la 0.8.0 no se guardaban: crea una nueva una vez). Ahí están los pasos de los dos atajos (Fichar y Horas) y cómo prepararlos para compartir: en la acción Texto debe quedar exactamente `PEGA AQUÍ TU CLAVE`, con una pregunta de importación sobre ese campo. Los enlaces de iCloud se ponen en `js/config.js` (`ATAJO_FICHAR`, `ATAJO_HORAS`) y entonces aparecen los botones de instalar.

## Pantalla completa en el iPhone

En vertical, iOS 18 abre las apps de la pantalla de inicio con la ventana una barra de estado más corta y la agranda enseguida, salvo que la página se ajuste a esa ventana corta. Desde la 0.6.1 la app mide la pantalla entera cuando está instalada, y el contenido pasa difuminado por detrás de la hora y la batería. No hace falta volver a añadir el icono.

## Qué hay ya y qué falta

**Ya funciona (0.8.0):** fichar (también desde Atajos), listado en lista y en calendario, resumen de mes, trimestre y año, calendarios por URL (trabajo, vacaciones, festivos), festivos de la localidad, exportar a la app Calendario, Revisar turnos con PDF, jornada y normas, importar vacaciones desde el PDF de la empresa, días libres y festivos a mano, objetivos, copias de seguridad compatibles con la app de iPhone, planificador de vacaciones (semanas, contadores, normas y avisos, propuesta a la empresa con PDF, días sin cole, plantilla y paso a días libres), horas oficiales por código de pago (a mano, pegando texto o desde el atajo de Safari), Resumen por tarjetas personalizable con informe en PDF, clave de Atajos que se puede volver a ver, pantalla completa en el iPhone, barra de pestañas flotante y diagnóstico de pantalla.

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
- `js/`: la lógica. `api.js` habla con Supabase, `calculos.js` hace las cuentas del Resumen, `ics.js` lee el calendario y `copia.js` gestiona las copias de seguridad.
- `supabase/schema.sql`: tablas, reglas de seguridad y la función de fichar, que comparten la web y Atajos.
