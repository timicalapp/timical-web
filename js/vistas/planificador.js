// Planificador de vacaciones (Views/Vacaciones/PlanificadorVacacionesView.swift).
import * as api from '../api.js';
import {
  Planificador, anioInicial, mesesDelAnio, rango, cuentaEn, limite, poneEmpresa,
  colorCss, ORIGENES, NIVELES, normalizar, tipoDeLibre
} from '../planificador.js';
import { mapaFestivos } from '../calendario.js';
import { compartirArchivo } from '../exportar.js';
import * as escolar from '../escolar.js';
import { icono } from '../iconos.js';
import { TIPOS_DIA_LIBRE } from '../calculos.js';
import { $, $$, esc, aviso, abrirHoja, confirmar, deIsoDia, mensajeError } from '../util.js';

let anio = anioInicial();
const descargando = new Set();
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const ESTADOS = {
  borrador: { nombre: 'Borrador', color: 'var(--secundario)' },
  enviada: { nombre: 'Enviada a la empresa', color: 'var(--acento)' },
  respondida: { nombre: 'La empresa ha respondido', color: 'var(--verde)' }
};

async function cargar() {
  const ajustes = await api.leerAjustes({ forzar: true });
  return { ajustes, plan: new Planificador(ajustes.planificador, anio) };
}

async function guardar(plan) {
  await api.guardarAjustes({ planificador: plan.d });
}

const flecha = () => icono('derecha', { tam: 15, grosor: 2.4, clase: 'chevron' });

export async function mostrar(contenedor) {
  const { ajustes, plan } = await cargar();
  const desde = `${anio - 1}-12-20`, hasta = `${anio + 1}-01-10`;
  const festivos = mapaFestivos(ajustes, await api.festivosEntre(desde, hasta));
  const sinCole = escolar.mapa(ajustes);
  const esc_ = ajustes.planEscolar;
  if (ajustes.localidad?.comunidad && (esc_?.mostrar ?? true) && !(esc_?.anios ?? []).includes(anio) && !descargando.has(anio)) {
    descargando.add(anio);
    escolar.actualizar(ajustes, anio).then(() => mostrar(contenedor)).catch(() => {});
  }
  const p = plan.propuesta;
  const conAviso = plan.semanasConAviso();
  const inicial = anioInicial();
  const anios = [inicial - 1, inicial, inicial + 1, inicial + 2];

  contenedor.innerHTML = `
    <div class="pantalla ancha vista-planificador">
      <div class="barra-nav">
        <a class="volver" href="#/ajustes">${icono('izquierda', { tam: 22, grosor: 2.4 })}Ajustes</a>
        <button class="boton-redondo" id="menu-plan" aria-label="Más opciones">${icono('ajustes')}</button>
      </div>
      <h1>Vacaciones ${anio}</h1>
      <div class="segmentos" style="grid-template-columns:repeat(${anios.length},1fr)">
        ${anios.map((a) => `<button data-anio="${a}" class="${a === anio ? 'activo' : ''}">${a}</button>`).join('')}
      </div>

      <div class="rejilla">
        ${plan.d.bolsas.map((b) => {
          const usado = b.eliges != null ? plan.usadoMio(b) : plan.usado(b);
          const total = limite(b);
          const pct = total ? Math.min(100, Math.round((usado / total) * 100)) : 0;
          const resta = plan.restante(b);
          return `<div class="tarjeta dato contador-plan">
            <span class="etiqueta"><i style="background:${colorCss(b.color)}"></i>${esc(b.nombre)}</span>
            <strong>${usado} <small class="secundario">/ ${total}</small></strong>
            <div class="barra"><div style="width:${pct}%;background:${colorCss(b.color)}"></div></div>
            <small class="${resta < 0 ? 'negativo' : 'secundario'}">${resta < 0 ? `Te pasas en ${-resta}` : `Quedan ${resta}`}${poneEmpresa(b) ? ` · empresa ${plan.usadoEmpresa(b)}/${poneEmpresa(b)}` : ''}</small>
          </div>`;
        }).join('')}
      </div>

      ${conAviso ? `<button class="tarjeta aviso-tarjeta ancho-total" id="ver-avisos">${icono('aviso')}<span>${conAviso} semana${conAviso === 1 ? '' : 's'} con aviso. Son avisos, no prohibiciones.</span>${flecha()}</button>` : ''}

      <h2 class="titulo-grupo">Propuesta a la empresa</h2>
      <div class="grupo">
        <div class="fila"><span>Estado</span><span class="valor"><strong style="color:${ESTADOS[p.estado].color}">${ESTADOS[p.estado].nombre}</strong></span></div>
        ${p.estado === 'respondida' ? (() => {
          const c = plan.comparacion();
          return `<div class="fila"><span>Concedidas</span><span class="valor">${c.concedidas} de ${c.pedidas}</span></div>
            ${c.noConcedidas ? `<div class="fila"><span>No concedidas</span><span class="valor negativo">${c.noConcedidas}</span></div>` : ''}
            ${c.cambiadas ? `<div class="fila"><span>Cambiadas por la empresa</span><span class="valor">${c.cambiadas}</span></div>` : ''}
            ${c.puestasEmpresa ? `<div class="fila"><span>Puestas por la empresa</span><span class="valor">${c.puestasEmpresa}</span></div>` : ''}`;
        })() : ''}
        <button class="fila enlace-fila" id="ver-pdf"><span class="acento">Ver PDF de la propuesta</span><span class="valor">${icono('compartir', { tam: 18 })}</span></button>
        ${p.estado === 'borrador' ? '<button class="fila enlace-fila" data-propuesta="enviada"><span class="acento">Marcar como enviada</span></button>' : ''}
        ${p.estado === 'enviada' ? '<button class="fila enlace-fila" data-propuesta="respondida"><span class="acento">La empresa ha respondido</span></button>' : ''}
        ${p.estado !== 'borrador' ? '<button class="fila enlace-fila" data-propuesta="borrador"><span class="acento">Volver a borrador</span></button>' : ''}
      </div>
      <p class="pie">Al enviarla se guarda lo que pides; cuando la empresa responda, marca las semanas que te ha puesto o cambiado y verás qué te han concedido.</p>

      <p class="pie">Toca una semana para marcarla.</p>
      <div class="meses-plan">${mesesDelAnio(anio).map((mes) => `
        <section><h2 class="titulo-grupo">${mes.nombre}</h2>
        <div class="grupo">
          ${mes.semanas.map((s) => {
            const t = plan.tipo(s), m = plan.marca(s);
            const colores = plan.colores(s);
            const avisos = plan.avisos(s);
            const nivel = plan.nivel(s);
            const otroAnio = !cuentaEn(s, anio);
            const detalle = [
              t ? esc(t.nombre) : '',
              m ? ORIGENES[m.origen].corto : '',
              m?.excepcion ? 'excepción' : '',
              plan.pedidaNoConcedida(s) ? '<span class="negativo">pedida · no concedida</span>' : '',
              otroAnio ? `cuenta en ${s.jueves.slice(0, 4)}` : ''
            ].filter(Boolean).join(' · ');
            return `<button class="fila enlace-fila semana-plan ${otroAnio ? 'otro-anio' : ''}" data-semana="${s.clave}">
              <span>${esc(rango(s))}
                <small class="secundario">${detalle || 'Sin marcar'}${avisos.length && !m?.excepcion ? ` <span class="naranja">· ${esc(avisos[0])}</span>` : ''}</small></span>
              <span class="dias-plan">
                ${s.dias.map((d, i) => `<i style="${colores[i] ? `background:${colores[i]}` : ''}" class="${festivos.has(d) ? 'festivo' : ''} ${sinCole.has(d) ? 'sin-cole' : ''}">${deIsoDia(d).getDate()}</i>`).join('')}
              </span>
              ${nivel ? `<span class="nivel-plan" style="background:${NIVELES[nivel].color}" title="${NIVELES[nivel].nombre}"></span>` : ''}
            </button>`;
          }).join('')}
        </div></section>`).join('')}</div>

      <div class="leyenda">
        ${plan.d.bolsas.map((b) => `<span><i class="cuadro" style="--c:${colorCss(b.color)}"></i>${esc(b.nombre)}</span>`).join('')}
        <span><i style="--c:#FF3B30"></i>Festivo</span>
        ${sinCole.size ? '<span><i style="--c:#30B0C7"></i>Sin cole</span>' : ''}
      </div>

      <button class="boton principal ancho" id="pasar">${icono('calendario')}Pasar a mis días libres</button>
      <p class="pie">Añade a tus días libres los días que gastan de cada contador (vacaciones, festivos, permiso y fines de semana) de ${anio}. Si ya los habías pasado, se sustituyen.</p>
    </div>`;

  for (const b of $$('[data-anio]', contenedor)) b.onclick = () => { anio = Number(b.dataset.anio); mostrar(contenedor); };
  for (const b of $$('[data-semana]', contenedor)) {
    b.onclick = () => abrirSemana(contenedor, plan, plan.semanas.find((s) => s.clave === b.dataset.semana), festivos, sinCole);
  }
  for (const b of $$('[data-propuesta]', contenedor)) {
    b.onclick = async () => {
      const accion = b.dataset.propuesta;
      if (accion === 'borrador' && !confirmar('Se olvida lo que pediste al enviarla. ¿Volver a borrador?')) return;
      if (accion === 'enviada') plan.marcarEnviada();
      if (accion === 'respondida') plan.marcarRespondida();
      if (accion === 'borrador') plan.volverABorrador();
      await guardar(plan);
      mostrar(contenedor);
    };
  }
  $('#ver-avisos', contenedor)?.addEventListener('click', () => verAvisos(contenedor, plan, festivos, sinCole));
  $('#menu-plan', contenedor).onclick = () => menu(contenedor, plan, ajustes);
  $('#ver-pdf', contenedor).onclick = async (e) => {
    const boton = e.currentTarget;
    boton.disabled = true;
    try {
      const { pdfPlanificador } = await import('../pdfPlanificador.js');
      const blob = await pdfPlanificador(plan, festivos, sinCole);
      await compartirArchivo(blob, `Vacaciones ${anio}.pdf`, 'application/pdf');
    } catch (error) {
      aviso(mensajeError(error), 'error');
    } finally {
      boton.disabled = false;
    }
  };
  $('#pasar', contenedor).onclick = async () => {
    const dias = plan.diasLibres();
    if (!dias.length) { aviso('No hay semanas marcadas este año.', 'error'); return; }
    const porTipo = {};
    for (const d of dias) porTipo[d.tipo] = (porTipo[d.tipo] ?? 0) + 1;
    const texto = Object.entries(porTipo).map(([t, n]) => `${n} · ${TIPOS_DIA_LIBRE[t]}`).join('\n');
    if (!confirmar(`Se añadirán a tus días libres de ${anio}:\n\n${texto}\n\n¿Seguir?`)) return;
    try {
      await api.borrarDiasImportados({ origen: `planificador:${anio}` });
      // Los que ya estén (del calendario, a mano o de un PDF) no se repiten.
      const fechas = dias.map((d) => d.fecha).sort();
      const hay = new Set((await api.diasLibresEntre(fechas[0], fechas.at(-1))).map((d) => `${d.fecha}|${d.tipo}`));
      const nuevos = dias.filter((d) => !hay.has(`${d.fecha}|${d.tipo}`));
      await api.anadirDiasImportados(nuevos.map((d) => ({ ...d, origen: `planificador:${anio}` })));
      const yaEstaban = dias.length - nuevos.length;
      aviso([
        nuevos.length === 1 ? '1 día añadido' : `${nuevos.length} días añadidos`,
        ...(yaEstaban ? [yaEstaban === 1 ? '1 ya lo tenías' : `${yaEstaban} ya los tenías`] : [])
      ].join(' · '));
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

function abrirSemana(contenedor, plan, semana, festivos, sinCole = new Map()) {
  const t = plan.tipo(semana), m = plan.marca(semana);
  const periodos = plan.periodosDe(semana);
  const tramos = plan.tramosDe(semana);
  const fest = semana.dias.filter((d) => festivos.has(d));
  const cole = new Map();
  for (const d of semana.dias) if (sinCole.has(d)) cole.set(sinCole.get(d), [...(cole.get(sinCole.get(d)) ?? []), d]);
  const { hoja, cerrar } = abrirHoja(rango(semana), `
    ${periodos.length || tramos.length || fest.length || cole.size ? `
      <h2 class="titulo-grupo">En esta semana</h2>
      <div class="grupo">
        ${periodos.map((p) => `<div class="fila"><span>${esc(p.nombre)}<small class="secundario">${esc(NIVELES[p.nivel].nombre)}</small></span><span class="nivel-plan grande" style="background:${NIVELES[p.nivel].color}"></span></div>`).join('')}
        ${tramos.map((tr) => `<div class="fila"><span>${esc(tr.nombre)}<small class="secundario">${[tr.minimo != null ? `mínimo ${tr.minimo}` : '', tr.maximo != null ? `máximo ${tr.maximo}` : ''].filter(Boolean).join(' · ')} · llevas ${plan.semanasEn(tr)}</small></span></div>`).join('')}
        ${fest.map((d) => `<div class="fila"><span>${esc(festivos.get(d))}<small class="secundario">${deIsoDia(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}</small></span></div>`).join('')}
        ${[...cole].map(([n, ds]) => `<div class="fila"><span>Sin cole · ${esc(n)}<small class="secundario">${ds.map((d) => LETRAS[semana.dias.indexOf(d)]).join(' ')}</small></span><span class="nivel-plan grande" style="background:#30B0C7"></span></div>`).join('')}
      </div>` : ''}
    <h2 class="titulo-grupo">Tipo de semana</h2>
    <div class="grupo">
      ${plan.d.tipos.map((tp) => {
        const contador = plan.contador(tp);
        const supera = (!t || t.id !== tp.id) && plan.superaMaximo(tp, semana);
        const fuera = plan.fueraDeVentana(tp, semana);
        return `<button class="fila enlace-fila" data-tipo="${esc(tp.id)}">
          <span class="tipo-plan"><span class="tipo-nombre"><i style="background:${colorCss(tp.color)}"></i>${esc(tp.nombre)}</span>
            ${supera || fuera ? `<small class="naranja">${supera ? 'Pasaría el máximo del tramo' : ''}${supera && fuera ? ' · ' : ''}${fuera ? 'Fuera de sus meses' : ''}</small>` : ''}</span>
          <span class="valor">${contador ? esc(contador) : ''}${t?.id === tp.id ? `<span class="acento">${icono('check', { tam: 18 })}</span>` : ''}</span>
        </button>`;
      }).join('')}
    </div>
    ${m ? `
      <h2 class="titulo-grupo">Quién la eligió</h2>
      <div class="segmentos tres">${Object.entries(ORIGENES).map(([k, o]) => `<button data-origen="${k}" class="${m.origen === k ? 'activo' : ''}">${o.corto}</button>`).join('')}</div>
      <div class="grupo formulario">
        <label class="fila"><span>Excepción autorizada<small class="secundario">La empresa te deja cogerla aunque haya aviso</small></span>
          <input type="checkbox" class="interruptor" id="excepcion" ${m.excepcion ? 'checked' : ''}></label>
      </div>
      <button class="boton peligro ancho" id="quitar">${icono('papelera')}Quitar marca</button>` : ''}`);

  const listo = async () => { await guardar(plan); cerrar(); mostrar(contenedor); };
  for (const b of $$('[data-tipo]', hoja)) {
    b.onclick = () => { plan.marcar(semana, plan.d.tipos.find((x) => x.id === b.dataset.tipo)); listo(); };
  }
  for (const b of $$('[data-origen]', hoja)) b.onclick = () => { plan.cambiarOrigen(semana, b.dataset.origen); listo(); };
  $('#excepcion', hoja)?.addEventListener('change', () => { plan.alternarExcepcion(semana); listo(); });
  $('#quitar', hoja)?.addEventListener('click', () => { plan.marcar(semana, null); listo(); });
}

function verAvisos(contenedor, plan, festivos, sinCole) {
  const lista = plan.semanas.filter((s) => cuentaEn(s, plan.anio) && !plan.marca(s)?.excepcion && plan.avisos(s).length);
  const { hoja, cerrar } = abrirHoja('Semanas con aviso', `
    <div class="grupo">${lista.map((s) => `<button class="fila enlace-fila" data-semana="${s.clave}"><span>${esc(rango(s))}<small class="naranja">${esc(plan.avisos(s).join(' · '))}</small></span><span class="valor">${flecha()}</span></button>`).join('')}</div>
    <p class="pie">Son avisos, no prohibiciones. Si la empresa te deja, abre la semana y activa «Excepción autorizada».</p>`);
  for (const b of $$('[data-semana]', hoja)) {
    b.onclick = () => { cerrar(); setTimeout(() => abrirSemana(contenedor, plan, plan.semanas.find((s) => s.clave === b.dataset.semana), festivos, sinCole), 260); };
  }
}

function menu(contenedor, plan, ajustes) {
  const ce = { ...escolar.predeterminado(), ...(ajustes.planEscolar ?? {}) };
  const { hoja, cerrar } = abrirHoja('Planificador', `
    <h2 class="titulo-grupo">Contadores</h2>
    <div class="grupo formulario">
      ${plan.d.bolsas.map((b, i) => `
        <div class="fila contador-fila"><span>${esc(b.nombre)}<small class="secundario">${b.cuentaPorSemana ? 'por semanas' : 'días'} al año${b.eliges != null ? ' · eliges tú una parte' : ''} · ${esc(TIPOS_DIA_LIBRE[tipoDeLibre(b)] ?? 'no se pasa')}</small></span>
          <span class="paso-mini">
            <label>Total <input type="number" inputmode="numeric" class="numero" data-cupo="${i}" value="${b.cupo}" min="0"></label>
            ${b.eliges != null ? `<label>Eliges <input type="number" inputmode="numeric" class="numero" data-eliges="${i}" value="${b.eliges}" min="0"></label>` : ''}
          </span></div>`).join('')}
    </div>
    <button class="boton ancho" id="guardar-cupos">${icono('check')}Guardar contadores</button>

    <h2 class="titulo-grupo">Plantilla (contadores, tipos y normas)</h2>
    <div class="grupo">
      <label class="fila enlace-fila" for="plantilla-archivo"><span>Importar plantilla<small class="secundario">La que comparte un compañero o la que exportas desde la app</small></span><span class="valor">${flecha()}</span></label>
      <button class="fila enlace-fila" id="exportar-plantilla"><span>Compartir mi plantilla</span><span class="valor">${flecha()}</span></button>
    </div>
    <input type="file" id="plantilla-archivo" accept=".json,application/json" hidden>
    <p class="pie">La plantilla no lleva tus semanas, solo cómo cuenta cada cosa y las fechas con aviso.</p>

    <h2 class="titulo-grupo">Días sin cole</h2>
    <div class="grupo formulario">
      ${ajustes.localidad?.comunidad ? `
        <label class="fila"><span>Mostrar en el calendario<small class="secundario">Un punto debajo del día</small></span><input type="checkbox" class="interruptor" id="cole-mostrar" ${ce.mostrar ? 'checked' : ''}></label>
        <label class="fila"><span>Etapa</span><select id="cole-etapa">${escolar.ETAPAS.map(([k, n]) => `<option value="${k}" ${ce.etapa === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <button class="fila enlace-fila" id="cole-actualizar"><span class="acento">Actualizar ${plan.anio}</span></button>`
      : '<a class="fila enlace-fila" href="#/calendarios"><span>Elige tu localidad<small class="secundario">En Ajustes → Calendarios, la misma de los festivos</small></span><span class="valor">' + flecha() + '</span></a>'}
    </div>
    <p class="pie">Los días sin clase del calendario escolar de tu comunidad (Calendarios Nacionales).${ce.actualizado ? ` Actualizado el ${new Date(ce.actualizado).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}.` : ''} El de un curso puede ser provisional hasta que lo publique la consejería.</p>

    <h2 class="titulo-grupo">Fechas con aviso</h2>
    <div class="grupo">
      ${plan.d.periodos.map((p, i) => ({ p, i })).filter(({ p }) => p.hasta >= `${plan.anio - 1}-12-01` && p.desde <= `${plan.anio}-12-31`)
        .map(({ p, i }) => `<button class="fila enlace-fila" data-periodo="${i}"><span>${esc(p.nombre)}<small class="secundario">${fechaCorta(p.desde)} – ${fechaCorta(p.hasta)} · ${esc(NIVELES[p.nivel].nombre)}</small></span><span class="valor"><span class="nivel-plan grande" style="background:${NIVELES[p.nivel].color}"></span>${flecha()}</span></button>`).join('')}
      <button class="fila enlace-fila" data-periodo="nuevo"><span class="acento">Añadir fechas con aviso</span></button>
    </div>
    <p class="pie">Épocas en las que la empresa da pocas vacaciones. Solo avisan, nunca impiden marcar.</p>

    <h2 class="titulo-grupo">Mínimos y máximos</h2>
    <div class="grupo">
      ${plan.d.tramos.map((t, i) => ({ t, i })).filter(({ t }) => t.hasta >= `${plan.anio}-01-01` && t.desde <= `${plan.anio}-12-31`)
        .map(({ t, i }) => `<button class="fila enlace-fila" data-tramo="${i}"><span>${esc(t.nombre)}<small class="secundario">${fechaCorta(t.desde)} – ${fechaCorta(t.hasta)} · ${esc(plan.d.bolsas.find((b) => b.id === t.bolsa)?.nombre ?? '')}${t.minimo != null ? ` · mín. ${t.minimo}` : ''}${t.maximo != null ? ` · máx. ${t.maximo}` : ''}</small></span><span class="valor">${flecha()}</span></button>`).join('')}
      <button class="fila enlace-fila" data-tramo="nuevo"><span class="acento">Añadir mínimo o máximo</span></button>
    </div>
    <p class="pie">Cuántas semanas de un contador puedes coger entre dos fechas. Solo cuentan las que eliges tú.</p>

    <h2 class="titulo-grupo">Meses de cada tipo</h2>
    <div class="grupo">
      ${plan.d.tipos.map((t) => {
        const v = plan.ventana(t.id);
        return `<button class="fila enlace-fila" data-ventana="${esc(t.id)}"><span class="tipo-nombre"><i style="background:${colorCss(t.color)}"></i>${esc(t.nombre)}</span><span class="valor">${v ? `${MESES[v.mesDesde - 1]} – ${MESES[v.mesHasta - 1]}` : 'Todo el año'}${flecha()}</span></button>`;
      }).join('')}
    </div>

    <button class="boton peligro ancho" id="borrar-anio">${icono('papelera')}Borrar las semanas de ${plan.anio}</button>`);

  $('#guardar-cupos', hoja).onclick = async () => {
    for (const inp of $$('[data-cupo]', hoja)) plan.d.bolsas[Number(inp.dataset.cupo)].cupo = Math.max(0, Math.round(Number(inp.value) || 0));
    for (const inp of $$('[data-eliges]', hoja)) plan.d.bolsas[Number(inp.dataset.eliges)].eliges = Math.max(0, Math.round(Number(inp.value) || 0));
    await guardar(plan);
    cerrar();
    aviso('Contadores guardados');
    mostrar(contenedor);
  };
  $('#exportar-plantilla', hoja).onclick = () => compartirArchivo(JSON.stringify(plan.plantilla(), null, 2), `Plantilla vacaciones ${plan.anio}.json`, 'application/json');
  $('#plantilla-archivo', hoja).onchange = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    try {
      const p = JSON.parse(await archivo.text());
      if (!p || !(p.bolsas || p.tipos || p.periodos || p.tramos)) throw new Error('El archivo no es una plantilla del planificador.');
      if (!confirmar(`Plantilla «${p.nombre ?? 'sin nombre'}»: se sustituyen los contadores, tipos y normas que traiga. Tus semanas marcadas no se tocan. ¿Seguir?`)) return;
      plan.importarPlantilla(p);
      plan.d = normalizar(plan.d);
      await guardar(plan);
      cerrar();
      aviso('Plantilla importada');
      mostrar(contenedor);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
  const abrirDespues = (fn) => { cerrar(); setTimeout(fn, 260); };
  const actualizarCole = async (cambios = {}) => {
    const nuevo = { ...ce, ...cambios };
    await api.guardarAjustes({ planEscolar: nuevo });
    if (nuevo.mostrar) {
      try {
        await escolar.actualizar({ ...ajustes, planEscolar: nuevo }, plan.anio);
        aviso('Días sin cole actualizados');
      } catch (error) {
        aviso(mensajeError(error), 'error');
      }
    }
    cerrar();
    mostrar(contenedor);
  };
  $('#cole-mostrar', hoja)?.addEventListener('change', (e) => actualizarCole({ mostrar: e.target.checked }));
  $('#cole-etapa', hoja)?.addEventListener('change', (e) => actualizarCole({ etapa: e.target.value, dias: {}, anios: [] }));
  $('#cole-actualizar', hoja)?.addEventListener('click', () => actualizarCole());
  for (const b of $$('[data-periodo]', hoja)) b.onclick = () => abrirDespues(() => editarPeriodo(contenedor, plan, b.dataset.periodo));
  for (const b of $$('[data-tramo]', hoja)) b.onclick = () => abrirDespues(() => editarTramo(contenedor, plan, b.dataset.tramo));
  for (const b of $$('[data-ventana]', hoja)) b.onclick = () => abrirDespues(() => editarVentana(contenedor, plan, b.dataset.ventana));
  $('#borrar-anio', hoja).onclick = async () => {
    if (!confirmar(`Se quitan todas las semanas marcadas de ${plan.anio}. ¿Seguir?`)) return;
    plan.borrarAnio();
    await guardar(plan);
    cerrar();
    mostrar(contenedor);
  };
}


const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const fechaCorta = (iso) => { const d = deIsoDia(iso); return `${d.getDate()} ${MESES[d.getMonth()]}`; };
const nuevoId = () => (crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`).toUpperCase();

/** Hoja con un formulario de normas. guardar(datos) devuelve false si no vale. */
function hojaNorma(contenedor, plan, titulo, html, { guardar, borrar }) {
  const { hoja, cerrar } = abrirHoja(titulo, `
    <form id="form-norma">
      ${html}
      <button class="boton principal ancho" type="submit">${icono('check')}Guardar</button>
      ${borrar ? `<button class="boton peligro ancho" type="button" id="borrar-norma">${icono('papelera')}Borrar</button>` : ''}
    </form>`);
  const desde = $('input[name=desde]', hoja), hasta = $('input[name=hasta]', hoja);
  if (desde && hasta) desde.onchange = () => { if (hasta.value < desde.value) hasta.value = desde.value; };
  for (const caja of $$('input[type=checkbox][data-activa]', hoja)) {
    const num = $(`input[name=${caja.dataset.activa}]`, hoja);
    const poner = () => { num.disabled = !caja.checked; num.closest('.fila').classList.toggle('apagada', !caja.checked); };
    caja.onchange = poner; poner();
  }
  const terminar = async () => { plan.d = normalizar(plan.d); await guardar_(plan); cerrar(); mostrar(contenedor); };
  $('#form-norma', hoja).onsubmit = async (e) => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(e.target));
    if (datos.desde && datos.hasta && datos.hasta < datos.desde) { aviso('La fecha final es anterior a la inicial.', 'error'); return; }
    if (guardar(datos, hoja) === false) return;
    await terminar();
    aviso('Guardado');
  };
  $('#borrar-norma', hoja)?.addEventListener('click', async () => {
    if (!confirmar('¿Borrar esta norma?')) return;
    borrar();
    await terminar();
  });
}
const guardar_ = (plan) => guardar(plan);

function editarPeriodo(contenedor, plan, indice) {
  const nuevo = indice === 'nuevo';
  const p = nuevo ? { id: nuevoId(), nombre: '', desde: `${plan.anio}-07-01`, hasta: `${plan.anio}-08-31`, nivel: 'limitada' } : plan.d.periodos[Number(indice)];
  hojaNorma(contenedor, plan, nuevo ? 'Fechas con aviso' : p.nombre, `
    <div class="grupo formulario">
      <label class="fila"><span>Nombre</span><input type="text" name="nombre" value="${esc(p.nombre)}" placeholder="Verano" required></label>
      <label class="fila"><span>Desde</span><input type="date" name="desde" value="${esc(p.desde)}" required></label>
      <label class="fila"><span>Hasta</span><input type="date" name="hasta" value="${esc(p.hasta)}" required></label>
    </div>
    <h2 class="titulo-grupo">Aviso</h2>
    <div class="grupo">
      ${Object.entries(NIVELES).map(([k, n]) => `<label class="fila enlace-fila"><span class="tipo-nombre"><i style="background:${n.color};border-radius:50%"></i>${n.nombre}</span><input type="radio" name="nivel" value="${k}" class="marca-radio" ${p.nivel === k ? 'checked' : ''}></label>`).join('')}
    </div>
    <p class="pie">Una semana tiene el aviso si alguno de sus días está dentro de esas fechas.</p>`, {
    guardar: (d) => {
      Object.assign(p, { nombre: d.nombre.trim() || 'Sin nombre', desde: d.desde, hasta: d.hasta, nivel: d.nivel || 'limitada' });
      if (nuevo) plan.d.periodos.push(p);
      plan.d.periodos.sort((a, b) => a.desde.localeCompare(b.desde));
    },
    borrar: nuevo ? null : () => plan.d.periodos.splice(Number(indice), 1)
  });
}

function editarTramo(contenedor, plan, indice) {
  const nuevo = indice === 'nuevo';
  const t = nuevo
    ? { id: nuevoId(), nombre: '', desde: `${plan.anio}-06-01`, hasta: `${plan.anio}-09-30`, bolsa: plan.d.bolsas[0]?.id ?? 'vacaciones', maximo: 2 }
    : plan.d.tramos[Number(indice)];
  hojaNorma(contenedor, plan, nuevo ? 'Mínimo o máximo' : t.nombre, `
    <div class="grupo formulario">
      <label class="fila"><span>Nombre</span><input type="text" name="nombre" value="${esc(t.nombre)}" placeholder="Verano" required></label>
      <label class="fila"><span>Contador</span><select name="bolsa">${plan.d.bolsas.map((b) => `<option value="${esc(b.id)}" ${b.id === t.bolsa ? 'selected' : ''}>${esc(b.nombre)}</option>`).join('')}</select></label>
      <label class="fila"><span>Desde</span><input type="date" name="desde" value="${esc(t.desde)}" required></label>
      <label class="fila"><span>Hasta</span><input type="date" name="hasta" value="${esc(t.hasta)}" required></label>
    </div>
    <p class="pie">Una semana entra si su jueves está dentro de esas fechas.</p>
    <div class="grupo formulario">
      <label class="fila"><span>Mínimo</span><input type="checkbox" class="interruptor" data-activa="minimo" name="conMinimo" ${t.minimo != null ? 'checked' : ''}></label>
      <label class="fila"><span>Al menos (semanas)</span><input type="number" inputmode="numeric" class="numero" name="minimo" min="0" max="52" value="${t.minimo ?? 1}"></label>
      <label class="fila"><span>Máximo</span><input type="checkbox" class="interruptor" data-activa="maximo" name="conMaximo" ${t.maximo != null ? 'checked' : ''}></label>
      <label class="fila"><span>Como mucho (semanas)</span><input type="number" inputmode="numeric" class="numero" name="maximo" min="0" max="52" value="${t.maximo ?? 1}"></label>
    </div>
    <p class="pie">Solo cuentan las semanas que eliges tú, no las que pone la empresa.</p>`, {
    guardar: (d) => {
      const entero = (v) => Math.max(0, Math.min(52, Math.round(Number(v) || 0)));
      const minimo = d.conMinimo ? entero(d.minimo) : null, maximo = d.conMaximo ? entero(d.maximo) : null;
      if (minimo == null && maximo == null) { aviso('Activa el mínimo, el máximo o los dos.', 'error'); return false; }
      if (minimo != null && maximo != null && minimo > maximo) { aviso('El mínimo es mayor que el máximo.', 'error'); return false; }
      Object.assign(t, { nombre: d.nombre.trim() || 'Sin nombre', bolsa: d.bolsa, desde: d.desde, hasta: d.hasta });
      if (minimo == null) delete t.minimo; else t.minimo = minimo;
      if (maximo == null) delete t.maximo; else t.maximo = maximo;
      if (nuevo) plan.d.tramos.push(t);
      plan.d.tramos.sort((a, b) => a.desde.localeCompare(b.desde));
    },
    borrar: nuevo ? null : () => plan.d.tramos.splice(Number(indice), 1)
  });
}

function editarVentana(contenedor, plan, tipoId) {
  const tipo = plan.d.tipos.find((t) => t.id === tipoId);
  const v = plan.ventana(tipoId);
  const opciones = (sel) => MESES_LARGOS.map((m, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>${m}</option>`).join('');
  hojaNorma(contenedor, plan, tipo.nombre, `
    <div class="grupo formulario">
      <label class="fila"><span>Solo en algunos meses</span><input type="checkbox" class="interruptor" name="limitar" id="limitar" ${v ? 'checked' : ''}></label>
      <label class="fila mes-ventana"><span>Desde</span><select name="mesDesde">${opciones(v?.mesDesde ?? 1)}</select></label>
      <label class="fila mes-ventana"><span>Hasta</span><select name="mesHasta">${opciones(v?.mesHasta ?? 12)}</select></label>
    </div>
    <p class="pie">Si marcas este tipo fuera de esos meses, avisa.</p>`, {
    guardar: (d) => {
      plan.d.ventanas = plan.d.ventanas.filter((x) => x.tipo !== tipoId);
      if (d.limitar) plan.d.ventanas.push({ tipo: tipoId, mesDesde: Number(d.mesDesde), mesHasta: Number(d.mesHasta) });
    },
    borrar: null
  });
  const caja = document.getElementById('limitar');
  const poner = () => { for (const f of document.querySelectorAll('.mes-ventana')) { f.classList.toggle('apagada', !caja.checked); f.querySelector('select').disabled = !caja.checked; } };
  caja.onchange = poner; poner();
}
