// Botón de la versión de prueba con los casos preparados.
const b = document.createElement('button');
b.textContent = 'PRUEBA · Ver supuestos';
b.style.cssText = 'position:fixed;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);z-index:40;border:0;border-radius:99px;padding:8px 14px;background:#7a4b00;color:#fff;font:600 13px system-ui;box-shadow:0 4px 14px rgba(0,0,0,.3)';
const caja = document.createElement('div');
caja.hidden = true;
caja.style.cssText = 'position:fixed;inset:0;z-index:50;overflow:auto;background:var(--hoja);color:var(--texto);padding:calc(env(safe-area-inset-top,0px) + 16px) 16px 40px';
document.body.append(b, caja);
const corto = (d) => new Date(`${d}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
b.onclick = () => {
  const fila = (href, t, d) => `<a class="fila enlace-fila" href="${href}"><span>${t}<small class="secundario">${d}</small></span></a>`;
  caja.innerHTML = `<h1>Supuestos</h1>
    <p class="pie">Datos inventados. Puedes tocar y cambiar lo que quieras: al recargar la página vuelve todo como estaba.</p>
    <div class="grupo">${(globalThis.__supuestos ?? []).map((s, i) => fila(`#/listado?vista=calendario&dia=${s.dia}&n=${i}`, `${i + 1}. ${s.titulo}`, `${corto(s.dia)} · ${s.detalle}`)).join('')}
      ${fila('#/resumen', 'Cómo suma', 'Resumen: mes y año')}</div>
    <button type="button" class="boton ancho">Cerrar</button>`;
  caja.hidden = false;
  for (const x of caja.querySelectorAll('a, button')) x.addEventListener('click', () => { caja.hidden = true; });
};
// Mientras haya una ventana abierta, el botón se quita de en medio.
new MutationObserver(() => { b.hidden = !!document.querySelector('.hoja-fondo'); }).observe(document.body, { childList: true, subtree: true });
