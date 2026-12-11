// Planificador de vacaciones (Views/Vacaciones/PlanificadorVacacionesView.swift).
import * as api from '../api.js';
import {
  Planificador, anioInicial, mesesDelAnio, rango, cuentaEn, limite, poneEmpresa,
  colorCss, ORIGENES, NIVELES, normalizar, tipoDeLibre
} from '../planificador.js';
import { mapaFestivos } from '../calendario.js';
import { compartirArchivo } from '../exportar.js';
import { icono } from '../iconos.js';
import { TIPOS_DIA_LIBRE } from '../calculos.js';
import { $, $$, esc, aviso, abrirHoja, confirmar, deIsoDia, mensajeError } from '../util.js';

let anio = anioInicial();
const LETRAS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const ESTADOS = {
  borrador: { nombre: 'Borrador', color: '#8E8E93' },
  enviada: { nombre: 'Enviada a la empresa', color: '#007AFF' },
  respondida: { nombre: 'La empresa ha respondido', color: '#34C759' }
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
  const p = plan.propuesta;
  const conAviso = plan.semanasConAviso();
  const inicial = anioInicial();
  const anios = [inicial - 1, inicial, inicial + 1, inicial + 2];

  contenedor.innerHTML = `
    <div class="pantalla">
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
        ${p.estado === 'borrador' ? '<button class="fila enlace-fila" data-propuesta="enviada"><span class="acento">Marcar como enviada</span></button>' : ''}
        ${p.estado === 'enviada' ? '<button class="fila enlace-fila" data-propuesta="respondida"><span class="acento">La empresa ha respondido</span></button>' : ''}
        ${p.estado !== 'borrador' ? '<button class="fila enlace-fila" data-propuesta="borrador"><span class="acento">Volver a borrador</span></button>' : ''}
      </div>
      <p class="pie">Al enviarla se guarda lo que pides; cuando la empresa responda, marca las semanas que te ha puesto o cambiado y verás qué te han concedido.</p>

      <p class="pie">Toca una semana para marcarla.</p>
      ${mesesDelAnio(anio).map((mes) => `
        <h2 class="titulo-grupo">${mes.nombre}</h2>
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
                ${s.dias.map((d, i) => `<i style="${colores[i] ? `background:${colores[i]}` : ''}" class="${festivos.has(d) ? 'festivo' : ''}">${deIsoDia(d).getDate()}</i>`).join('')}
              </span>
              ${nivel ? `<span class="nivel-plan" style="background:${NIVELES[nivel].color}" title="${NIVELES[nivel].nombre}"></span>` : ''}
            </button>`;
          }).join('')}
        </div>`).join('')}

      <div class="leyenda">
        ${plan.d.bolsas.map((b) => `<span><i class="cuadro" style="--c:${colorCss(b.color)}"></i>${esc(b.nombre)}</span>`).join('')}
        <span><i style="--c:#FF3B30"></i>Festivo</span>
      </div>

      <button class="boton principal ancho" id="pasar">${icono('calendario')}Pasar a mis días libres</button>
      <p class="pie">Añade a tus días libres los días que gastan de cada contador (vacaciones, festivos, permiso y fines de semana) de ${anio}. Si ya los habías pasado, se sustituyen.</p>
    </div>`;

  for (const b of $$('[data-anio]', contenedor)) b.onclick = () => { anio = Number(b.dataset.anio); mostrar(contenedor); };
  for (const b of $$('[data-semana]', contenedor)) {
    b.onclick = () => abrirSemana(contenedor, plan, plan.semanas.find((s) => s.clave === b.dataset.semana), festivos);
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
  $('#ver-avisos', contenedor)?.addEventListener('click', () => verAvisos(contenedor, plan, festivos));
  $('#menu-plan', contenedor).onclick = () => menu(contenedor, plan);
  $('#pasar', contenedor).onclick = async () => {
    const dias = plan.diasLibres();
    if (!dias.length) { aviso('No hay semanas marcadas este año.', 'error'); return; }
    const porTipo = {};
    for (const d of dias) porTipo[d.tipo] = (porTipo[d.tipo] ?? 0) + 1;
    const texto = Object.entries(porTipo).map(([t, n]) => `${n} · ${TIPOS_DIA_LIBRE[t]}`).join('\n');
    if (!confirmar(`Se añadirán a tus días libres de ${anio}:\n\n${texto}\n\n¿Seguir?`)) return;
    try {
      await api.borrarDiasImportados({ origen: `planificador:${anio}` });
      await api.anadirDiasImportados(dias.map((d) => ({ ...d, origen: `planificador:${anio}` })));
      aviso(`${dias.length} días pasados a tus días libres`);
    } catch (error) {
      aviso(mensajeError(error), 'error');
    }
  };
}

function abrirSemana(contenedor, plan, semana, festivos) {
  const t = plan.tipo(semana), m = plan.marca(semana);
  const periodos = plan.periodosDe(semana);
  const tramos = plan.tramosDe(semana);
  const fest = semana.dias.filter((d) => festivos.has(d));
  const { hoja, cerrar } = abrirHoja(rango(semana), `
    ${periodos.length || tramos.length || fest.length ? `
      <h2 class="titulo-grupo">En esta semana</h2>
      <div class="grupo">
        ${periodos.map((p) => `<div class="fila"><span>${esc(p.nombre)}<small class="secundario">${esc(NIVELES[p.nivel].nombre)}</small></span><span class="nivel-plan grande" style="background:${NIVELES[p.nivel].color}"></span></div>`).join('')}
        ${tramos.map((tr) => `<div class="fila"><span>${esc(tr.nombre)}<small class="secundario">${[tr.minimo != null ? `mínimo ${tr.minimo}` : '', tr.maximo != null ? `máximo ${tr.maximo}` : ''].filter(Boolean).join(' · ')} · llevas ${plan.semanasEn(tr)}</small></span></div>`).join('')}
        ${fest.map((d) => `<div class="fila"><span>${esc(festivos.get(d))}<small class="secundario">${deIsoDia(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' })}</small></span></div>`).join('')}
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

function verAvisos(contenedor, plan, festivos) {
  const lista = plan.semanas.filter((s) => cuentaEn(s, plan.anio) && !plan.marca(s)?.excepcion && plan.avisos(s).length);
  const { hoja, cerrar } = abrirHoja('Semanas con aviso', `
    <div class="grupo">${lista.map((s) => `<button class="fila enlace-fila" data-semana="${s.clave}"><span>${esc(rango(s))}<small class="naranja">${esc(plan.avisos(s).join(' · '))}</small></span><span class="valor">${flecha()}</span></button>`).join('')}</div>
    <p class="pie">Son avisos, no prohibiciones. Si la empresa te deja, abre la semana y activa «Excepción autorizada».</p>`);
  for (const b of $$('[data-semana]', hoja)) {
    b.onclick = () => { cerrar(); setTimeout(() => abrirSemana(contenedor, plan, plan.semanas.find((s) => s.clave === b.dataset.semana), festivos), 260); };
  }
}

function menu(contenedor, plan) {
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

    <h2 class="titulo-grupo">Normas de ${plan.anio}</h2>
    <div class="grupo">
      ${plan.d.periodos.filter((p) => p.hasta >= `${plan.anio}-01-01` && p.desde <= `${plan.anio}-12-31`).map((p) => `<div class="fila"><span>${esc(p.nombre)}<small class="secundario">${esc(p.desde)} → ${esc(p.hasta)}</small></span><span class="nivel-plan grande" style="background:${NIVELES[p.nivel].color}"></span></div>`).join('')
        || '<div class="fila"><span class="secundario">Sin fechas con aviso (llegan con la plantilla)</span></div>'}
      ${plan.tramosDelAnio().map((t) => `<div class="fila"><span>${esc(t.nombre)}<small class="secundario">${esc(t.desde)} → ${esc(t.hasta)}${t.maximo != null ? ` · máx. ${t.maximo}` : ''}${t.minimo != null ? ` · mín. ${t.minimo}` : ''}</small></span></div>`).join('')}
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
  $('#borrar-anio', hoja).onclick = async () => {
    if (!confirmar(`Se quitan todas las semanas marcadas de ${plan.anio}. ¿Seguir?`)) return;
    plan.borrarAnio();
    await guardar(plan);
    cerrar();
    mostrar(contenedor);
  };
}

