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

## Fichar con Atajos, Siri o el botón de Acción

En **Ajustes → Fichar con Atajos**, crea tu clave personal. La web te muestra los datos y los pasos para montar el atajo: una acción «Obtener contenido de URL» con método POST. La clave solo se enseña una vez. Si la pierdes, crea otra y la anterior deja de funcionar.

## Que Supabase no se duerma

Supabase pausa los proyectos gratuitos que pasan una semana sin uso. La tarea `.github/workflows/mantener-activo.yml` hace una consulta pequeña cada día para evitarlo. Si el repositorio pasa 60 días sin cambios, GitHub desactiva las tareas programadas: avisa por correo y se reactivan con un clic en la pestaña Actions. Si aun así se pausara, los datos no se pierden: se reactiva desde el panel de Supabase.

## Si un compañero quiere la suya

Que haga un *fork* (copia) de este repositorio y siga los mismos pasos con **su propio** proyecto de Supabase. Así sus datos quedan en su cuenta, no en la tuya.

---

## Qué hay ya y qué falta

| Ya funciona | Pendiente |
|---|---|
| Fichar entrada y salida (Mañana, Tarde, Noche o Turno, y festivo) | Importar vacaciones desde PDF (y desde foto) |
| Calendario del trabajo por URL (.ics), jornada prevista y Overtime | Festivos de tu localidad descargados solos |
| Listado por meses, con edición y fichajes a mano | Planificador de vacaciones |
| Resumen de mes y año: horas, Overtime, objetivos y días libres | Horas oficiales (códigos de pago) |
| Días libres y festivos a mano | Informe PDF del Resumen |
| Importar y exportar la copia de la app de iPhone | Avisos (recordatorio de salida, descansos) |
| Fichar desde Atajos con clave personal | |
| Revisar turnos (desde 0.2.0): descansos, turnos cortos, días libres fijos, semanas, cambios entre revisiones, avisos revisados y PDF | |
| Jornada y normas, y trimestres fiscales por semanas | |

## Actualizar la base de datos

Cuando una versión nueva necesita tablas nuevas (por ejemplo, la 0.2.0 para guardar las revisiones de turnos), vuelve a ejecutar `supabase/schema.sql` entero en el SQL Editor. No borra nada: solo añade lo que falte.

## Archivos

- `index.html`, `manifest.webmanifest`, `sw.js`, `icons/`: la app y su icono.
- `js/`: la lógica. `api.js` habla con Supabase, `calculos.js` hace las cuentas del Resumen, `ics.js` lee el calendario y `copia.js` gestiona las copias de seguridad.
- `supabase/schema.sql`: tablas, reglas de seguridad y la función de fichar, que comparten la web y Atajos.
