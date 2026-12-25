// Horas oficiales desde el portal de horarios: el código que se ejecuta en
// Safari sobre la página del portal (script de «Userscripts» o atajo). La web
// no puede leer otra web; por eso genera aquí el texto que se copia allí.

/**
 * Lee la ventana de Totales: «Código de pago · nombre · Cantidad · horas».
 * Se copia tal cual al script y al atajo: no puede usar nada de fuera.
 */
export function leerTotales() {
  function textoDe(doc) {
    var t = doc && doc.body ? doc.body.innerText : '';
    var marcos = doc ? doc.querySelectorAll('iframe') : [];
    for (var i = 0; i < marcos.length; i++) {
      try { t += '\n' + textoDe(marcos[i].contentDocument); } catch (e) {}
    }
    return t;
  }
  function normal(s) {
    return (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }
  function tras(lineas, i, etiqueta) {
    if (normal(lineas[i]).indexOf(etiqueta) !== 0) return null;
    var resto = lineas[i].slice(etiqueta.length).trim();
    if (resto) return { texto: resto, siguiente: i + 1 };
    return i + 1 < lineas.length ? { texto: lineas[i + 1], siguiente: i + 2 } : null;
  }
  function numero(t) {
    t = (t || '').replace(/\s/g, '').replace(/h$/i, '');
    if (t.indexOf(',') >= 0) t = t.replace(/\./g, '').replace(',', '.');
    var n = parseFloat(t);
    return isNaN(n) ? null : n;
  }

  var lineas = textoDe(document).split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
  var codigos = [];
  var vistos = {};
  for (var i = 0; i < lineas.length; i++) {
    var nombre = tras(lineas, i, 'codigo de pago');
    if (!nombre) continue;
    for (var j = nombre.siguiente; j < Math.min(nombre.siguiente + 4, lineas.length); j++) {
      var cantidad = tras(lineas, j, 'cantidad');
      if (!cantidad) continue;
      var horas = numero(cantidad.texto);
      if (horas !== null && !vistos[normal(nombre.texto)]) {
        vistos[normal(nombre.texto)] = true;
        codigos.push({ codigo: nombre.texto, horas: horas });
      }
      i = cantidad.siguiente - 1;
      break;
    }
  }

  // Mes: el del rango «01/09/2026 - 30/09/2026» o, si no, el del primer día de la tarjeta.
  var meses = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
    septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
  var mes = null, anio = null;
  var rango = lineas.join('\n').match(/(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/);
  if (rango) {
    mes = parseInt(rango[2], 10);
    anio = parseInt(rango[3], 10);
  } else {
    var hoy = new Date();
    for (var k = 0; k < lineas.length; k++) {
      var m = normal(lineas[k]).match(/^(lunes|martes|miercoles|jueves|viernes|sabado|domingo),?\s+\d{1,2}\b.*?\b(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/);
      if (m) {
        mes = meses[m[2]];
        anio = hoy.getFullYear() - (mes > hoy.getMonth() + 1 ? 1 : 0);
        break;
      }
    }
  }
  return { mes: mes, anio: anio, codigos: codigos };
}

/** La dirección escrita → URL https válida, o '' si no lo es. */
export function direccionPortal(texto) {
  let t = String(texto ?? '').trim();
  if (!t) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `https://${t}`;
  try {
    const u = new URL(t);
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : '';
  } catch { return ''; }
}

/** El JavaScript de la acción «Ejecutar JavaScript en la página web» del atajo. */
export function codigoAtajo() {
  return `${leerTotales.toString()}

var r = leerTotales();
r.error = r.codigos.length ? null : 'No veo códigos de pago. Abre la ventana de Totales y vuelve a ejecutar el atajo.';
completion(JSON.stringify(r));
`;
}

// Lo que hace el botón del script dentro del portal (se copia como texto).
function botonTimiCal(TIMICAL) {
  const boton = document.createElement('button');
  boton.id = 'timical-enviar';
  boton.textContent = 'Enviar a TimiCal';
  boton.style.cssText = 'position:fixed;right:16px;bottom:96px;z-index:2147483647;padding:12px 18px;border:0;border-radius:24px;background:#0a62d0;color:#fff;font:600 16px -apple-system,sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.35)';
  const enviar = (datos) => {
    boton.disabled = true;
    const fin = (texto) => { boton.disabled = false; alert(texto); };
    GM.xmlHttpRequest({
      method: 'POST',
      url: `${TIMICAL.url}/rest/v1/rpc/importar_horas_con_token`,
      headers: { apikey: TIMICAL.apikey, 'Content-Type': 'application/json' },
      data: JSON.stringify({ p_token: TIMICAL.clave, p_datos: JSON.stringify(datos) }),
      onload: (r) => {
        let j = {};
        try { j = JSON.parse(r.responseText); } catch (e) {}
        fin(r.status < 300 ? (j.mensaje || 'Guardado') : `No se ha guardado: ${j.message || r.status}`);
      },
      onerror: () => fin('No se ha podido conectar con TimiCal.')
    });
  };
  boton.onclick = () => {
    const r = leerTotales();
    if (!r.codigos.length) { alert('No veo códigos de pago. Abre la ventana de Totales y vuelve a tocar el botón.'); return; }
    const antes = new Date();
    antes.setDate(1);
    antes.setMonth(antes.getMonth() - 1);
    const lista = r.codigos.map((c) => `${c.codigo}: ${String(c.horas).replace('.', ',')}`).join('\n');
    const mes = prompt(`${lista}\n\n¿De qué mes son? (mes/año)`, `${r.mes || antes.getMonth() + 1}/${r.anio || antes.getFullYear()}`);
    if (mes === null) return;
    const m = mes.trim().match(/^(\d{1,2})\s*\/\s*(\d{4})$/);
    if (!m || +m[1] < 1 || +m[1] > 12) { alert('Escribe el mes así: 11/2026'); return; }
    enviar({ mes: +m[1], anio: +m[2], codigos: r.codigos });
  };
  document.body.appendChild(boton);
}

/** El script completo para la extensión «Userscripts», con tu dirección y tu clave. */
export function scriptPortal({ portal, url, apikey, clave }) {
  return `// ==UserScript==
// @name         TimiCal · Enviar horas
// @description  Envía a TimiCal los códigos de pago de la ventana de Totales
// @match        https://${new URL(portal).hostname}/*
// @grant        GM.xmlHttpRequest
// @inject-into  content
// @run-at       document-idle
// @noframes
// ==/UserScript==

(function () {
${leerTotales.toString()}

${botonTimiCal.toString()}

botonTimiCal(${JSON.stringify({ url, apikey, clave })});
})();
`;
}
