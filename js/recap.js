// «Resumen del año»: recibe las cifras ya calculadas y pinta las pantallas.
// Las horas van en minutos.
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const horas = (m) => `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}min`;
const enteras = (m) => Math.round(m / 60).toLocaleString('es-ES', { useGrouping: 'always' });
const caja = (valor, texto) => `<div class="recap-caja"><b>${valor}</b><span>${texto}</span></div>`;

function pantallas(d) {
  const max = Math.max(...d.meses);
  const mejor = d.meses.indexOf(max);
  const pct = Math.round(d.minutos / d.objetivo * 100);
  const tarde = d.tardes >= d.mananas;
  const pctTurno = Math.round((tarde ? d.tardes : d.mananas) / (d.tardes + d.mananas) * 100);
  return [
    ['#2a1a6b', '#ff4f8b', `<p class="recap-intro">TimiCal presenta</p><h2 class="recap-enorme">Tu ${d.anio}</h2><p class="recap-texto">Un año de fichajes, en un par de minutos. Toca para empezar.</p>`],
    ['#063f3a', '#2ee6a6', `<p class="recap-intro">Este año has trabajado</p><h2 class="recap-enorme" data-contar="${Math.round(d.minutos / 60)}">${enteras(d.minutos)}</h2><h3 class="recap-grande">horas</h3>
      <p class="recap-texto">${pct >= 100 ? `Objetivo cumplido: el ${pct} % de tus ${enteras(d.objetivo)} horas.` : `Llevas el ${pct} % de tus ${enteras(d.objetivo)} horas.`} Repartidas en ${d.dias} días.</p>`],
    ['#5a1030', '#ff9f43', `<p class="recap-intro">Tu mes más intenso</p><h2 class="recap-grande">${MESES[mejor]}</h2>
      <div class="recap-meses" role="img" aria-label="Horas de cada mes">${d.meses.map((m, i) => `<div class="${i === mejor ? 'mejor' : ''}"><i style="--alto:${Math.round(m / max * 85)}%"></i>${MESES[i][0]}</div>`).join('')}</div>
      <p class="recap-texto">${horas(max)} fichadas en un solo mes.</p>`],
    ['#10275c', '#38bdf8', `<p class="recap-intro">Tu día más largo</p><h2 class="recap-enorme">${Math.floor(d.largo.minutos / 60)}h ${d.largo.minutos % 60}′</h2><p class="recap-texto">Fue el ${d.largo.fecha}. Ese día te ganaste el sofá.</p>`],
    ['#6b2000', '#ffd23f', `<p class="recap-intro">Tu racha más larga</p><h2 class="recap-enorme">${d.racha.dias}</h2><h3 class="recap-grande">días seguidos</h3><p class="recap-texto">Del ${d.racha.desde} al ${d.racha.hasta}, sin librar ni uno.</p>`],
    ['#3d0f5c', '#e879f9', `<p class="recap-intro">Mientras otros descansaban…</p><h2 class="recap-grande">tú estabas ahí</h2>
      <div class="recap-parejas">${caja(d.domingos, 'domingos trabajados')}${caja(d.festivos, 'festivos trabajados')}</div><p class="recap-texto">Y ${horas(d.complementarias)} de horas complementarias.</p>`],
    ['#102a43', '#f97316', `<p class="recap-intro">Lo tuyo son</p><h2 class="recap-grande">las ${tarde ? 'tardes' : 'mañanas'}</h2>
      <div class="recap-reparto" role="img" aria-label="${pctTurno} %"><i style="width:${pctTurno}%"></i></div>
      <div class="recap-parejas">${caja(d.tardes, 'días de tarde')}${caja(d.mananas, 'días de mañana')}</div><p class="recap-texto">Y el día que más has fichado: el ${d.diaSemana.nombre}, ${d.diaSemana.veces} veces.</p>`],
    ['#0a3d1f', '#a3e635', `<p class="recap-intro">También has descansado</p><h2 class="recap-grande">y bien merecido</h2>
      <div class="recap-parejas">${caja(d.vacaciones, 'días de vacaciones')}${caja(d.findes, 'fines de semana libres')}${caja(d.cierres, 'días de cierre especial')}${caja(d.compensacion, 'compensaciones de festivo')}</div>`],
    ['#1b1464', '#ff4f8b', `<p class="recap-intro">Tu ${d.anio} de un vistazo</p>
      <div class="recap-parejas">${caja(enteras(d.minutos), 'horas')}${caja(d.dias, 'días trabajados')}${caja(MESES[mejor], 'mes más intenso')}${caja(d.racha.dias, 'días de racha')}${caja(d.domingos + d.festivos, 'domingos y festivos')}${caja(d.vacaciones, 'días de vacaciones')}</div>
      <button class="recap-boton" type="button" data-imagen>Guardar como imagen</button>`]
  ];
}

/** La tarjeta final, dibujada para guardarla o compartirla. */
function dibujar(d) {
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d');
  g.fillStyle = '#1b1464'; g.fillRect(0, 0, 1080, 1350);
  g.fillStyle = 'rgba(255,79,139,.55)';
  for (const [x, y, r] of [[1080, 0, 420], [0, 1350, 300]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = '#fff';
  const escribir = (t, x, y, tam, peso = 800) => { g.font = `${peso} ${tam}px -apple-system, system-ui, sans-serif`; g.fillText(t, x, y); };
  escribir('TimiCal', 80, 130, 40, 600);
  escribir(`Tu ${d.anio}`, 80, 280, 130);
  escribir(enteras(d.minutos), 80, 540, 220);
  escribir('horas trabajadas', 80, 620, 50, 600);
  const mejor = MESES[d.meses.indexOf(Math.max(...d.meses))];
  [[d.dias, 'días trabajados'], [mejor, 'mes más intenso'], [d.racha.dias, 'días de racha'], [d.domingos + d.festivos, 'domingos y festivos'], [d.vacaciones, 'días de vacaciones'], [d.findes, 'fines de semana libres']]
    .forEach(([v, t], i) => { const x = 80 + (i % 2) * 500, y = 790 + Math.floor(i / 2) * 180; escribir(String(v), x, y, 80); escribir(t, x, y + 55, 36, 500); });
  return c;
}

export function abrirRecap(datos, { alCerrar } = {}) {
  const raiz = document.createElement('div');
  raiz.className = 'recap';
  raiz.setAttribute('role', 'dialog');
  raiz.setAttribute('aria-label', `Resumen de ${datos.anio}`);
  const lista = pantallas(datos);
  raiz.innerHTML = `
    <div class="recap-arriba"><div class="recap-marcas">${lista.map(() => '<i></i>').join('')}</div><button class="recap-cerrar" type="button" aria-label="Cerrar">×</button></div>
    <div class="recap-pista">${lista.map(([fondo, forma, html]) => `<section class="recap-dia" style="background:${fondo};--forma:${forma}"><div class="recap-dentro">${html}</div></section>`).join('')}</div>`;
  document.body.append(raiz);

  const pista = raiz.querySelector('.recap-pista');
  const dias = [...raiz.querySelectorAll('.recap-dia')];
  const marcas = [...raiz.querySelectorAll('.recap-marcas i')];
  let actual = -1;
  const ver = () => {
    const n = Math.round(pista.scrollLeft / pista.clientWidth);
    if (n === actual || !dias[n]) return;
    actual = n;
    dias.forEach((x, i) => x.classList.toggle('visible', i === n));
    marcas.forEach((x, i) => x.classList.toggle('hecha', i <= n));
  };
  const ir = (n) => dias[Math.max(0, Math.min(dias.length - 1, n))].scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
  const cerrar = () => { document.removeEventListener('keydown', teclas); raiz.remove(); alCerrar?.(); };
  const teclas = (e) => { if (e.key === 'ArrowRight') ir(actual + 1); if (e.key === 'ArrowLeft') ir(actual - 1); if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', teclas);
  pista.addEventListener('scroll', ver, { passive: true });
  raiz.querySelector('.recap-cerrar').onclick = cerrar;
  // Tocar: el tercio izquierdo vuelve atrás, el resto avanza.
  pista.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    ir(actual + (e.clientX < innerWidth / 3 ? -1 : 1));
  });
  raiz.querySelector('[data-imagen]').onclick = async () => {
    const lienzo = dibujar(datos);
    const blob = await new Promise((r) => lienzo.toBlob(r, 'image/png'));
    const archivo = new File([blob], `TimiCal ${datos.anio}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [archivo] })) { await navigator.share({ files: [archivo] }); return; }
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
    const capa = document.createElement('div');
    capa.className = 'recap-imagen';
    capa.innerHTML = `<img alt="Tu ${datos.anio} en TimiCal" src="${lienzo.toDataURL('image/png')}"><p class="recap-texto">Mantén pulsada la imagen para guardarla.</p><button class="recap-boton" type="button" style="padding:0 32px">Volver</button>`;
    capa.querySelector('button').onclick = () => capa.remove();
    raiz.append(capa);
  };
  ver();
}
