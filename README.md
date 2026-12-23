<div align="center">

<img src="icons/icon-192.png" width="96" height="96" alt="Icono de TimiCal">

# TimiCal Web

**Tu registro de jornada, como una app.**<br>
Ficha, revisa tus turnos, planifica las vacaciones y lleva la cuenta de tus horas desde el iPhone, el iPad o el Mac.

![App web instalable](https://img.shields.io/badge/app_web-instalable-2B3BB2?style=flat-square)
![iPhone · iPad · Mac](https://img.shields.io/badge/iPhone_·_iPad_·_Mac-000000?style=flat-square&logo=apple&logoColor=white)
![Supabase](https://img.shields.io/badge/datos-Supabase-3ECF8E?style=flat-square&logo=supabase&logoColor=white)
![GitHub Pages](https://img.shields.io/badge/web-GitHub_Pages-222222?style=flat-square&logo=github&logoColor=white)
![Gratis](https://img.shields.io/badge/coste-0_€-34C759?style=flat-square)
![Versión](https://img.shields.io/badge/versión-0.13-8E8E93?style=flat-square)

[**Tener tu propia copia**](GUIA.md) · [Qué incluye](#qué-incluye) · [Cómo funciona](#cómo-funciona) · [Privacidad](#privacidad-y-seguridad)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/imagenes/portada-oscura.jpg">
  <img src="docs/imagenes/portada-clara.jpg" alt="TimiCal Web en el iPhone: Fichar, Listado, Resumen y Planificador de vacaciones" width="100%">
</picture>

</div>

<br>

## Qué es

TimiCal Web es la versión web de TimiCal. Se añade a la pantalla de inicio y se abre como una app: con su icono, a pantalla completa, en modo claro u oscuro y adaptada al iPhone, al iPad y al ordenador. No caduca, no hay que volver a firmarla cada semana y no hay que instalar nada.

Cada persona tiene **su propia copia**: su web en su GitHub y sus datos en su base de datos de Supabase. Nadie más tiene acceso a ellos.

Usa el mismo formato de copia de seguridad que la app de iPhone, así que los datos se pasan de una a otra en los dos sentidos.

## Qué incluye

| | |
|---|---|
| ⏱️ **Fichar** | Entrada y salida con un toque, o desde Atajos, Siri y el botón de Acción. Ve el turno de hoy, el tiempo en vivo y lo que llevas en la semana. Los turnos que pasan de la medianoche cuentan como uno solo, con su descanso. Se puede deshacer y funciona sin conexión: se envía al volver internet. |
| 📅 **Listado** | Tus fichajes en lista o en calendario, con los días libres, festivos y turnos de un vistazo. Añade, edita y borra tramos. |
| 📊 **Resumen** | Mes, trimestre fiscal o año en tarjetas que eliges y ordenas: horas y Overtime, por semanas o meses, racha de días seguidos, horario, mañanas y tardes, por día de la semana, complementarias, cambios de horario, avisos de descanso, objetivo anual y previsión. **Informe en PDF** del periodo. Si cambia algún turno en tu calendario, un globo en la pestaña **Resumen** te avisa hasta que lo veas. |
| 🗓️ **Calendarios** | Turnos, vacaciones y festivos desde la dirección de suscripción de tu calendario, más los festivos de tu localidad. Y al revés: un calendario «TimiCal» para tu app Calendario que se actualiza solo. |
| ⏸️ **Descanso de los turnos** | Los minutos de descanso según lo que dura el turno (hasta 6 h, hasta 8 h o más), con fecha: si cambian, las horas anteriores se quedan como estaban. |
| 🔍 **Revisar turnos** | Descansos cortos, turnos cortos, días libres y horas del periodo, con su PDF. |
| 🏖️ **Vacaciones** | Importa los días libres desde el PDF de la empresa o añádelos a mano. |
| 🧭 **Planificador** | Marca las semanas del año por tipo, con contadores, normas y avisos, la propuesta a la empresa y lo que te conceden, los días sin cole y el **PDF de la propuesta**. Comparte la plantilla con tus compañeros. |
| 🧾 **Horas oficiales** | Las horas por código de pago de cada mes frente a lo fichado. A mano, pegando texto o con un atajo que lee una captura con Apple Intelligence. |
| 🎨 **Apariencia** | Liquid Glass o Normal, claro, oscuro o automático, y barra de navegación que se contrae. Se guarda en tu cuenta para todos tus dispositivos. |
| 🛠️ **Tus datos** | Copias de seguridad (a mano, cada semana en iCloud con un atajo y cada semana en GitHub, cifradas), importar fichajes desde CSV, borrar un mes o la última importación, colores del calendario y primeros pasos para empezar. |

<details>
<summary><b>Más pantallas</b></summary>
<br>
<div align="center">
<img src="docs/imagenes/horas-claro.png" width="30%" alt="Horas oficiales">&nbsp;&nbsp;
<img src="docs/imagenes/resumen-oscuro.png" width="30%" alt="Resumen en modo oscuro">&nbsp;&nbsp;
<img src="docs/imagenes/planificador-oscuro.png" width="30%" alt="Planificador de vacaciones en modo oscuro">
</div>
</details>

## Empezar

Necesitas una cuenta gratuita de **GitHub** y otra de **Supabase**. En unos 30 minutos tienes tu copia funcionando, y se puede hacer todo desde Safari en el iPhone.

> [!TIP]
> **[GUIA.md](GUIA.md)** lo explica paso a paso: hacer la copia, crear la base de datos, conectarla para que se actualice sola, crear tu cuenta, instalar los atajos y mantenerla al día.

Al entrar por primera vez, **Primeros pasos** te guía por lo que conviene configurar: traer la copia de la app, el calendario del trabajo, la localidad, los objetivos y los atajos.

## Cómo funciona

```mermaid
flowchart LR
    A["📱 iPhone · iPad · Mac<br/>(app web instalada)"] -->|"web"| B["GitHub Pages<br/>tu copia del repositorio"]
    A -->|"tus datos"| C[("Supabase<br/>tu base de datos")]
    D["⚡ Atajos<br/>Fichar · Códigos de pago"] -->|"tu clave"| C
    C -->|"descarga"| E["🗓️ Tu calendario del trabajo<br/>y festivos"]
    F["⚙️ GitHub Actions"] -->|"actualiza las tablas<br/>y la mantiene activa"| C
```

- **La web** es HTML, CSS y JavaScript sin compilar, publicada con GitHub Pages. Se actualiza sola: al abrirla, si hay una versión nueva, se recarga con ella.
- **Los datos** van en Supabase (Postgres). Las reglas de la base de datos hacen que cada cuenta solo vea lo suyo.
- **La base de datos se actualiza sola**: al traer una versión nueva, una tarea de GitHub aplica los cambios de `supabase/schema.sql`. Otra hace una consulta diaria para que el plan gratuito no se pause.
- **Los atajos** llaman directamente a tu base de datos con una clave personal, así que fichar funciona aunque la web esté cerrada.

## Atajos

En **Ajustes → Atajos → Ver clave e instrucciones** hay botones para instalar los atajos y una **configuración** que se copia y se pega al instalarlos. Es un solo texto con la dirección de tu base de datos, su apikey y tu clave. Como cada uno pega la suya, el mismo atajo sirve para cualquier copia.

| Atajo | Qué hace |
|---|---|
| **Fichar** | Ficha la entrada o la salida. Para el botón de Acción, Siri o un icono en la pantalla de inicio. |
| **Códigos de pago** | Lee una captura de la ventana de Totales con Apple Intelligence, pregunta de qué mes es (propone el mes pasado) y guarda las horas oficiales. |

En esa misma hoja están los pasos para montarlos a mano y para prepararlos si los vas a compartir.

## Privacidad y seguridad

- Tus datos están **solo en tu Supabase**. Nadie más, tampoco quien mantiene el repositorio original, tiene acceso.
- En la web solo va la clave **pública** (*publishable*) de Supabase. Lo que protege los datos son las reglas de la base de datos (Row Level Security), no la web. **La clave secreta no se usa nunca.**
- La contraseña de la base de datos está solo en un secreto de GitHub (`SUPABASE_DB_URL`), que únicamente usa la tarea que actualiza las tablas.
- La clave de los atajos se puede cambiar en cualquier momento: la anterior deja de funcionar al instante.
- Tú eres responsable de tus datos: exporta una copia de seguridad de vez en cuando (**Ajustes → Copia de seguridad**).

## Mantenerla al día

Cuando haya novedades, en tu copia de GitHub pulsa **Sync fork → Update branch**. La web y la base de datos se actualizan solas en un par de minutos.

En una copia solo se toca `js/config.js`. Lo que mantiene el repositorio original (versión y enlaces de los atajos) está en `js/info.js`, para que las actualizaciones no den conflictos.

## Estructura

```
├── index.html, manifest.webmanifest, sw.js   La app, su icono y el modo sin conexión
├── css/temas.css                             Colores y materiales de cada apariencia
├── css/app.css                               Los componentes
├── css/disposicion.css                       Móvil, iPad y ordenador
├── js/
│   ├── config.js                             ← tus datos de Supabase (lo único que se cambia)
│   ├── info.js                               Versión y enlaces de los atajos
│   ├── api.js                                Todo lo que se habla con la base de datos
│   ├── calculos.js, revision.js, …           Las cuentas (Resumen, Overtime, revisión)
│   └── vistas/                               Una pantalla por archivo
├── supabase/schema.sql                       Tablas, reglas de seguridad y funciones
├── .github/workflows/                        Actualizar la base de datos · mantenerla activa · copia semanal cifrada
├── GUIA.md                                   Cómo tener tu propia copia
├── CLAUDE.md, docs/ESTADO.md                 Instrucciones y tareas para continuar el trabajo
├── pruebas/                                  Pruebas con datos inventados
└── docs/imagenes/                            Las imágenes de esta página
```

## Limitaciones

Lo que una web no puede hacer en el iPhone: widgets, Siri y el botón de Acción sin Atajos, bloqueo con Face ID (se usa la sesión de tu cuenta) e icono alternativo. Tampoco hay avisos con notificaciones, como el de fichar la salida.

<details>
<summary><b>Notas técnicas</b></summary>

- **Pantalla completa en el iPhone.** En vertical, iOS 18 abre las apps de la pantalla de inicio con la ventana una barra de estado más corta y la agranda enseguida, salvo que la página se ajuste a esa ventana corta. Por eso, cuando está instalada, la app mide `100vh` y el contenido pasa difuminado por detrás de la barra de estado.
- **Turnos de noche.** Todo lo que se ficha es del día en que empezó el turno. Pasada la medianoche se sigue en el de ayer si el tramo lleva abierto 12 horas o menos, o si se cerró hace 3 horas o menos (la vuelta del descanso). La regla está en `timical_dia_turno` (`supabase/schema.sql`) y en `js/turnoNoche.js`.
- **Calendarios y festivos.** La base de datos descarga el calendario de suscripción y la API de Calendarios Nacionales (extensión `http`), para que la web no dependa de permisos del navegador.
- **Copia de seguridad.** Mismo JSON que la app de iPhone: fechas ISO 8601, los datos de la app en base64 y sus ajustes con las mismas claves (colores, tarjetas, límites de descanso, planificador, cambios de horario…).
- **Sin paso de compilación.** Módulos de JavaScript tal cual; Supabase y jsPDF se cargan desde jsDelivr y pdf.js va incluido en `vendor/`.

</details>

<br>

<div align="center">
<sub>TimiCal Web · hecho para fichar sin complicaciones</sub>
</div>
