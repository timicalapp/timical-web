# TimiCal Web · instrucciones para quien lo modifique

App web para fichar y llevar los turnos. HTML, CSS y JavaScript sin compilar, con Supabase.
La estructura está en `README.md`; el estado y las tareas, en `docs/ESTADO.md`.

## Relevo entre chats (obligatorio)

El trabajo sigue en chats distintos que no comparten memoria. Lo que no esté escrito aquí, se pierde.

**Al empezar:**
1. Trae lo último (`git pull`) y lee entero `docs/ESTADO.md`.
2. Mira si hay ramas sin fusionar (`git branch -r`) y si `ESTADO.md` marca algo «en curso».
3. Si ella no pide algo concreto, dile en dos o tres líneas por dónde va y cuál es el siguiente punto.

**Antes de terminar cada respuesta en la que cambies algo** (no lo dejes para el final del chat, que puede cortarse):
1. Actualiza `docs/ESTADO.md`: versión publicada, lo hecho, lo que está a medias (con la rama y el
   siguiente paso exacto), lo pendiente en orden y lo que espera respuesta de ella.
2. Lo que pida ella y no se haga en el momento, apúntalo en «Pendiente» aunque no lo diga.
3. Si cambia una regla o una decisión, escríbela aquí o en «Decisiones tomadas».
4. Súbelo a GitHub junto con el cambio. Nada a medias solo en el chat: a una rama, y apuntada.
5. No borres puntos sin hacer. Los hechos pasan a «Historial» en una línea.
6. Dile en una línea que el relevo está al día.

El repositorio es **público**: en estas notas no van datos personales, claves, nombres de archivos suyos
ni fallos de seguridad sin resolver. Si algo así está pendiente, pon solo «hay un punto que contar en el chat».

## Cómo trabajar con ella

- En español y con respuestas cortas: lo lee en el iPhone. Textos de la app con ortografía cuidada.
- Cambia solo lo que pide. Si ves una mejora, propónsela; no la hagas sin su visto bueno.
- Los cambios grandes de diseño se enseñan antes en una versión de prueba con datos inventados
  (`pruebas/montar.sh`), en una rama. Lo pequeño que pide directamente se publica en `main`.
- Siempre se tiene que poder volver a la versión anterior: antes de un cambio grande, crea y sube una
  rama `version-X.Y.Z` con lo publicado. Los cambios de la base de datos deben funcionar también con la
  versión anterior de la web.

## Reglas técnicas

- **Publicar es subir a `main`**: GitHub Pages publica la web y una acción aplica `supabase/schema.sql`,
  que se ejecuta entero cada vez (todo con `if not exists` / `create or replace`).
- En cada versión sube el número en `js/info.js` **y** en `sw.js`, y la insignia del `README.md`. Un archivo
  `.js` o `.css` nuevo se añade a la lista de `sw.js`.
- No toques `js/config.js`: es lo único propio de cada copia.
- Nunca uses la clave `service_role` ni pongas claves o contraseñas en el código, el chat o los registros.
- Mantén el formato de la copia de seguridad (`js/copia.js`): es el de la app de iPhone.
- Los turnos que pasan de la medianoche son **un solo turno**, del día en que empiezan. La regla está
  repetida en `timical_dia_turno` (SQL) y `js/turnoNoche.js`: se cambian las dos a la vez.
- El descanso que se resta a un turno sale siempre de `minutosTrabajo` (`js/descansos.js`), con la fecha del turno.
- Los ajustes se guardan solo con lo que cambia (`api.guardarAjustes`), para no pisar otro dispositivo.
- Colores siempre desde `css/temas.css`, con contraste de 4,5 o más en los cuatro temas.
- Antes de publicar, pasa las pruebas de `pruebas/README.md` y mira las pantallas en móvil, iPad y ordenador.
