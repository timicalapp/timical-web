// Entrar, crear cuenta y recuperar la contraseña.
import { supabase } from '../api.js';
import { SUPABASE_URL } from '../config.js';
import { esc, $, aviso, mensajeError } from '../util.js';

function traducir(error) {
  const t = mensajeError(error);
  if (/Invalid login credentials/i.test(t)) return 'Correo o contraseña incorrectos.';
  if (/Email not confirmed/i.test(t)) return 'Falta confirmar el correo: abre el enlace que te ha llegado.';
  if (/User already registered/i.test(t)) return 'Ya existe una cuenta con ese correo.';
  if (/Signups not allowed|signup.*disabled/i.test(t)) return 'No se admiten cuentas nuevas en esta instalación.';
  if (/Password should be at least/i.test(t)) return 'La contraseña debe tener al menos 8 caracteres.';
  if (/rate limit/i.test(t)) return 'Demasiados intentos. Espera unos minutos.';
  return t;
}

export function mostrar(contenedor, alEntrar) {
  let modo = 'entrar';

  const pintar = () => {
    const crear = modo === 'crear';
    contenedor.innerHTML = `
      <div class="pantalla centrada login">
        <img src="icons/icon-192.png" alt="" class="logo">
        <h1>TimiCal</h1>
        <p class="secundario">${crear ? 'Crea tu cuenta. Tus datos solo los verás tú.' : 'Entra con tu cuenta.'}</p>
        <form class="grupo formulario" id="form-login">
          <label class="fila"><span>Correo</span>
            <input type="email" name="correo" autocomplete="username" required placeholder="nombre@correo.com"></label>
          <label class="fila"><span>Contraseña</span>
            <input type="password" name="clave" autocomplete="${crear ? 'new-password' : 'current-password'}" required minlength="8" placeholder="••••••••"></label>
        </form>
        <button class="boton principal ancho" form="form-login" type="submit">${crear ? 'Crear cuenta' : 'Entrar'}</button>
        <button class="enlace" id="cambiar-modo">${crear ? 'Ya tengo cuenta' : 'Crear una cuenta'}</button>
        ${crear ? '' : '<button class="enlace secundario" id="olvide">He olvidado la contraseña</button>'}
        <p class="pie centrado">Base de datos: ${esc(SUPABASE_URL.replace(/^https?:\/\//, '').split('.')[0])}<br>Si usas tu propia copia, debe ser el ID de tu proyecto de Supabase.</p>
      </div>`;

    $('#cambiar-modo', contenedor).onclick = () => { modo = crear ? 'entrar' : 'crear'; pintar(); };
    $('#olvide', contenedor)?.addEventListener('click', async () => {
      const correo = $('input[name=correo]', contenedor).value.trim();
      if (!correo) { aviso('Escribe primero tu correo.', 'error'); return; }
      const { error } = await supabase.auth.resetPasswordForEmail(correo, {
        redirectTo: location.origin + location.pathname
      });
      if (error) aviso(traducir(error), 'error');
      else aviso('Te hemos enviado un correo para cambiarla.');
    });

    $('#form-login', contenedor).onsubmit = async (e) => {
      e.preventDefault();
      const datos = new FormData(e.target);
      const email = String(datos.get('correo')).trim();
      const password = String(datos.get('clave'));
      const boton = contenedor.querySelector('button[type=submit]');
      boton.disabled = true;
      try {
        if (crear) {
          const { data, error } = await supabase.auth.signUp({
            email, password, options: { emailRedirectTo: location.origin + location.pathname }
          });
          if (error) throw error;
          if (!data.session) {
            contenedor.innerHTML = `
              <div class="pantalla centrada">
                <img src="icons/icon-192.png" alt="" class="logo">
                <h1>Revisa tu correo</h1>
                <p class="secundario">Te hemos enviado un enlace a <strong>${esc(email)}</strong>.
                Ábrelo para confirmar la cuenta y luego vuelve aquí para entrar.</p>
                <button class="boton principal ancho" id="volver">Volver</button>
              </div>`;
            $('#volver', contenedor).onclick = () => { modo = 'entrar'; pintar(); };
            return;
          }
        } else {
          const { error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;
        }
        alEntrar();
      } catch (error) {
        aviso(traducir(error), 'error');
      } finally {
        boton.disabled = false;
      }
    };
  };

  pintar();
}

export function mostrarNuevaContrasena(contenedor, alTerminar) {
  contenedor.innerHTML = `
    <div class="pantalla centrada login">
      <img src="icons/icon-192.png" alt="" class="logo">
      <h1>Nueva contraseña</h1>
      <form class="grupo formulario" id="form-nueva">
        <label class="fila"><span>Contraseña</span>
          <input type="password" name="clave" autocomplete="new-password" required minlength="8"></label>
      </form>
      <button class="boton principal ancho" form="form-nueva" type="submit">Guardar</button>
    </div>`;
  $('#form-nueva', contenedor).onsubmit = async (e) => {
    e.preventDefault();
    const password = String(new FormData(e.target).get('clave'));
    const { error } = await supabase.auth.updateUser({ password });
    if (error) { aviso(traducir(error), 'error'); return; }
    aviso('Contraseña cambiada.');
    alTerminar();
  };
}
