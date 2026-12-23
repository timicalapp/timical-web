# Tu propio TimiCal Web, paso a paso

Con esta guía tendrás tu propia copia de TimiCal Web: tu web, tu base de datos y tus datos, en tus cuentas. Nadie más tiene acceso a ellos, tampoco quien mantiene la versión original. A cambio, **tú eres responsable de tus datos**: haz copias de seguridad de vez en cuando (Ajustes → Copia de seguridad → Exportar).

**Qué necesitas**

- Un correo electrónico.
- Una cuenta gratuita de **GitHub** (github.com): guarda tu copia de la web y la publica.
- Una cuenta gratuita de **Supabase** (supabase.com): es tu base de datos. Puedes entrar con tu cuenta de GitHub.
- Unos 30 minutos. Es más cómodo desde un ordenador o un iPad, pero se puede hacer todo desde Safari en el iPhone.

No hay que pagar nada ni instalar nada.

**Lo que vas a apuntar** (te pedirá cosas de un paso en otro, mejor tenerlo a mano en una nota):

| Dato | Ejemplo | Paso |
|---|---|---|
| Tu usuario de GitHub | `maria-lopez` | 1 |
| La dirección de tu web | `https://maria-lopez.github.io/timical-web/` | 3 |
| La contraseña de la base de datos | `Xk29fLq81mZp` | 4 |
| La dirección del proyecto (Project URL) | `https://abcdefghijkl.supabase.co` | 6 |
| La clave pública (publishable key) | `sb_publishable_…` | 6 |

---

## 1. Haz tu copia del repositorio (fork)

1. Entra en GitHub con tu cuenta (si no tienes, **Sign up**).
2. Abre el repositorio original de TimiCal Web y pulsa **Fork** (arriba a la derecha; en el móvil puede estar dentro del menú **…**).
3. En *Owner* deja tu usuario y en *Repository name* deja `timical-web`. Pulsa **Create fork**.

Ya tienes tu copia en `github.com/TU-USUARIO/timical-web`. A partir de aquí, todo se hace en **tu** copia.

## 2. Activa las tareas automáticas

GitHub las desactiva en las copias hasta que tú lo permites. Hay dos:

- *Actualizar base de datos*: aplica los cambios de la base de datos cuando se actualiza la web.
- *Mantener Supabase activo*: evita que Supabase pause tu proyecto si pasas una semana sin usarlo.

Para activarlas:

1. En tu copia, abre la pestaña **Actions** y pulsa **I understand my workflows, go ahead and enable them**.
2. En la lista de la izquierda, abre **Mantener Supabase activo**. Si sale un aviso amarillo de que las tareas programadas están desactivadas, pulsa **Enable workflow**.

## 3. Publica la web (GitHub Pages)

1. En tu copia: **Settings → Pages**.
2. En *Source* elige **Deploy from a branch**. En *Branch* elige `main` y la carpeta `/ (root)`. Pulsa **Save**.
3. En uno o dos minutos aparece arriba la dirección de tu web: `https://TU-USUARIO.github.io/timical-web/`. **Apúntala.**

Todavía no funciona: falta la base de datos.

## 4. Crea tu base de datos (Supabase)

1. Entra en supabase.com → **Start your project** (puedes entrar con **Continue with GitHub**).
2. Si te pide crear una *organización*, ponle cualquier nombre y elige el plan **Free**.
3. **New project**:
   - **Name**: `timical`.
   - **Database Password**: pulsa **Generate a password** o escribe una **solo con letras y números** (los símbolos dan problemas en el paso 5). **Apúntala**: no se vuelve a mostrar.
   - **Region**: una de Europa, por ejemplo *West EU (Ireland)* o *Central EU (Frankfurt)*.
   - Si aparece **Security options**, deja **Data API + Connection String** y **Use public schema for Data API**.
4. Pulsa **Create new project** y espera un par de minutos a que termine de prepararse.

## 5. Conecta la base de datos con GitHub (se actualizará sola)

Así GitHub crea las tablas ahora y las mantiene al día cada vez que actualices la web.

1. En Supabase, dentro de tu proyecto, pulsa **Connect** (arriba).
2. En la pestaña de cadena de conexión (**Connection String**), elige el tipo **Session pooler**. No elijas *Direct connection*: GitHub no puede usarla.
3. Copia la cadena. Es parecida a esta:
   `postgresql://postgres.abcdefghijkl:[YOUR-PASSWORD]@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`
4. Sustituye `[YOUR-PASSWORD]`, **corchetes incluidos**, por la contraseña del paso 4. Hazlo en una nota antes de pegarla.
5. En GitHub, en tu copia: **Settings → Secrets and variables → Actions → New repository secret**.
   - **Name**: `SUPABASE_DB_URL`
   - **Secret**: la cadena con tu contraseña.
   - Pulsa **Add secret**.
6. Pruébalo: pestaña **Actions** → **Actualizar base de datos** → **Run workflow** → **Run workflow**. En medio minuto tiene que salir con un ✓ verde. Ya tienes todas las tablas.

Si sale en rojo, ábrelo y lee el error:

- *La contraseña no es correcta* (o *password authentication failed*): la contraseña no es la buena. En Supabase: **Project Settings → Database → Reset database password**. Pon una nueva solo con letras y números y vuelve a guardar el secreto con la cadena corregida (en **Secrets**, pulsa el lápiz de `SUPABASE_DB_URL`).
- *Falta el secreto SUPABASE_DB_URL* o *sigue puesto [YOUR-PASSWORD]*: revisa el paso 5. El nombre tiene que ser exactamente ese.
- Si no hay manera: en Supabase, **SQL Editor → New query**, pega el contenido completo del archivo `supabase/schema.sql` de tu copia y pulsa **Run**. Hace lo mismo, pero a mano. Para las actualizaciones futuras conviene que el secreto funcione.

## 6. Pon los datos de tu base de datos en la web

1. En Supabase, busca estos dos datos (están en **Connect**, o en **Project Settings → Data API** y **Project Settings → API Keys**):
   - **Project URL**: `https://abcdefghijkl.supabase.co`
   - **Publishable key** (antes llamada *anon public*): empieza por `sb_publishable_` (o es un texto largo que empieza por `eyJ`).
   - **Nunca uses la *secret key* ni la *service_role***: daría acceso total a tu base de datos a cualquiera que viera la web.
2. En GitHub, en tu copia, abre el archivo `js/config.js` y pulsa el **lápiz** (*Edit this file*).
3. Cambia **solo** lo que va entre comillas en estas dos líneas:
   ```js
   export const SUPABASE_URL = 'https://abcdefghijkl.supabase.co';
   export const SUPABASE_KEY = 'sb_publishable_...';
   ```
4. Pulsa **Commit changes…** → **Commit changes**.

Es el único archivo que tienes que tocar. Si cambias otros, las actualizaciones (Sync fork) pueden dar conflictos.

## 7. Dile a Supabase cuál es tu web

1. En Supabase: **Authentication → URL Configuration**.
2. **Site URL**: la dirección de tu web (paso 3). Pulsa **Save**.
3. **Redirect URLs → Add URL**: la misma dirección. Guarda.

Esto hace que los correos de confirmar la cuenta y de cambiar la contraseña lleven a tu web.

## 8. Crea tu cuenta

1. Abre la dirección de tu web en Safari. Si ves la versión anterior, recarga.
2. Comprueba abajo del todo: **Base de datos: abcdefghijkl** tiene que ser el código de **tu** Project URL. Si no coincide, revisa el paso 6.
3. Pulsa **Crear una cuenta**, pon tu correo y una contraseña, y abre el enlace del correo que te llega (mira en spam). El plan gratuito solo envía unos pocos correos por hora: si no llega, espera un rato antes de repetir.
4. Entra con tu correo y tu contraseña.

## 9. Cierra la puerta a cuentas nuevas

Tu base de datos es solo para ti.

1. En Supabase: **Authentication → Sign In / Providers** (en algunas versiones, **Providers → Email**).
2. Desactiva **Allow new users to sign up** y guarda.

## 10. Añade el icono

- **iPhone / iPad**: en Safari, botón Compartir → **Añadir a pantalla de inicio**.
- **Mac**: en Safari, menú Archivo → **Añadir al Dock**.

Se abre como una app, a pantalla completa y con su icono.

## 11. Configúrala

La primera vez que entras sale **Primeros pasos**, con todo lo de este apartado y el siguiente en orden y con un ✓ en lo que ya está hecho. Puedes volver a ella desde **Ajustes → Primeros pasos**.

- **Si vienes de la app de iPhone**: en la app, Ajustes → Copia de seguridad → exportar. En la web, **Ajustes → Importar copia de la app de iPhone**.
- **Ajustes → Calendarios**: pega la dirección de suscripción de tu calendario del trabajo (y, si los tienes, el de vacaciones y el de festivos) y elige tu localidad para los festivos.
- **Ajustes → Objetivos**: horas anuales, vacaciones, etc.

## 12. Atajos (fichar con Siri o el botón de Acción, y horas oficiales)

1. **Ajustes → Atajos → Crear clave para Atajos**.
2. Pulsa **Ver clave e instrucciones**. Ahí está tu **configuración de los atajos**: un solo texto con la dirección de tu base de datos, su apikey y tu clave. Puedes volver a verla siempre que quieras.
3. Si hay botones **Copiar configuración e instalar**, púlsalos: se copia la configuración y se abre el atajo. Al instalarlo, Atajos pregunta por la configuración: pégala.
4. Si no hay botones, en esa misma hoja están los pasos para montar cada atajo a mano.

Los atajos compartidos sirven para cualquier copia de TimiCal Web, porque toda la información de tu base de datos va en la configuración que pegas.

---

## Mantenimiento

### Actualizar a la última versión

Cuando haya novedades en la versión original:

1. En GitHub, abre tu copia. Arriba verás *This branch is X commits behind*.
2. Pulsa **Sync fork → Update branch**.

En uno o dos minutos se publica la web nueva, y la tarea **Actualizar base de datos** aplica sola los cambios de la base de datos. Compruébalo en **Actions**: si no se ha ejecutado, lánzala con **Run workflow**. La web instalada en el iPhone se recarga sola la próxima vez que la abras.

Si **Sync fork** dice que hay conflictos, no pulses *Discard commits*: borraría tus datos de `js/config.js`. Normalmente pasa por haber tocado otros archivos. Pide ayuda o haz un fork nuevo (pasos 1 a 3 y 6; la base de datos y tus datos siguen en Supabase).

### Que no se pause

- Supabase pausa los proyectos gratuitos tras una semana sin uso. La tarea *Mantener Supabase activo* lo evita con una consulta diaria.
- GitHub desactiva las tareas programadas de un repositorio que pasa 60 días sin cambios: te avisa por correo y se reactivan en **Actions** con un clic. Actualizar con Sync fork también cuenta como cambio.
- Si aun así se pausa, tus datos no se pierden: entra en Supabase y pulsa **Restore project**.

### Copias de seguridad

Hay dos copias automáticas, y las dos se restauran en **Ajustes → Importar copia**:

- **GitHub**: la tarea *Copia de seguridad semanal* se hace sola cada lunes y se guarda 90 días en **Actions**, cifrada con la contraseña de tu base de datos (paso 4). Sin esa contraseña no se puede abrir.
- **Atajos**: guarda una copia cada semana en iCloud Drive. Se monta una vez con los pasos de **Ajustes → Copias automáticas**.

También puedes hacerla a mano: **Ajustes → Copia de seguridad → Exportar**. Guárdala en Archivos o en iCloud. Se puede importar tanto en la web como en la app de iPhone.

### Problemas frecuentes

| Qué pasa | Qué hacer |
|---|---|
| La web sale en blanco o con un aviso de configuración | Revisa `js/config.js` (paso 6): las comillas, sin espacios, y la *publishable key*, no la secreta. |
| «Could not find the function … in the schema cache» | La base de datos no está al día: **Actions → Actualizar base de datos → Run workflow**. |
| «No se admiten cuentas nuevas» al crear la tuya | Has hecho el paso 9 antes del 8: vuelve a activar el registro, crea tu cuenta y desactívalo otra vez. |
| No llega el correo de confirmación | Mira en spam y espera un rato. Revisa también el paso 7. |
| Abajo del todo sale una «Base de datos» que no es la tuya | `js/config.js` sigue con los datos de otra persona: paso 6. |
| El atajo dice «Clave no válida» | Has creado una clave nueva: vuelve a copiar la configuración en **Ajustes → Atajos → Ver clave e instrucciones** y pégala en el atajo (acción Texto). |
