import asyncio,datetime as D
from playwright.async_api import async_playwright
U='http://127.0.0.1:8123/index.html'
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,x if not c else '')
async def nueva(b,hora=None,ini='',w=390,h=844,st=None):
    c=await b.new_context(viewport={'width':w,'height':h},service_workers='block',locale='es-ES',timezone_id='Europe/Madrid',storage_state=st)
    if hora: await c.clock.install(time=D.datetime.fromisoformat(hora+'+01:00')); 
    await c.add_init_script(ini); pg=await c.new_page(); pg.errs=[]; pg.on('pageerror',lambda e:pg.errs.append(str(e)))
    pg.on('dialog',lambda d:asyncio.ensure_future(d.accept())); return c,pg
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    # noche
    c,g=await nueva(b,'2026-12-16T22:00:00',"globalThis.__sinTurnoHoy=1")
    async def ir(h): await c.clock.set_system_time(D.datetime.fromisoformat(h+'+01:00')); await g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await c.clock.run_for(3000); await g.wait_for_timeout(400)
    async def toca(): 
        await g.click('#boton-fichar'); await c.clock.run_for(1500); await g.wait_for_timeout(300)
    await g.goto(U+'#/fichar'); await c.clock.run_for(2000); await g.wait_for_timeout(500)
    ok('22:00 entrada',await g.inner_text('#boton-fichar')=='Fichar entrada',await g.inner_text('#boton-fichar')); await toca()
    await ir('2026-12-17T02:00:00'); t=await g.inner_text('main')
    ok('2:00 sigue en curso y día 16','Fichar salida' in t and '16 de diciembre' in t and 'turno de noche' in t,t[:200])
    ok('cronómetro 04:00',(await g.inner_text('#cronometro')).startswith('04:00:'),await g.inner_text('#cronometro')); await toca()
    await ir('2026-12-17T03:00:00'); t=await g.inner_text('main'); ok('3:00 vuelta del descanso, mismo turno','Fichar entrada' in t and '16 de diciembre' in t,t[:200]); await toca()
    await ir('2026-12-17T07:00:00'); await toca()
    f=await g.evaluate("__T.fichajes.filter(f=>f.fecha>='2026-12-16').map(f=>[f.fecha,f.hora_inicio,f.hora_fin,f.horas_trabajadas])")
    ok('dos tramos del mismo día',len(f)==2 and all(x[0]=='2026-12-16' and x[3]==4 for x in f),f)
    await ir('2026-12-17T21:55:00'); t=await g.inner_text('main'); ok('noche siguiente es turno nuevo','17 de diciembre' in t and 'Fichar entrada' in t,t[:200])
    # editar tramo de madrugada
    await g.goto(U+'#/listado?dia=2026-12-16'); await c.clock.run_for(2000); await g.wait_for_timeout(400)
    await g.click('text=03:00 – 07:00'); await c.clock.run_for(500)
    ok('casilla madrugada marcada',await g.is_checked('[name=madrugada]')); await g.click('.hoja button[type=submit]'); await c.clock.run_for(1500); await g.wait_for_timeout(300)
    f2=await g.evaluate("__T.fichajes.filter(f=>f.fecha=='2026-12-16').map(f=>[f.fecha,f.hora_inicio,f.hora_fin,f.horas_trabajadas])")
    ok('guardar sin cambios no mueve el tramo',sorted(f2)==sorted(f),f2)
    await g.goto(U+'#/resumen'); await c.clock.run_for(2000); await g.wait_for_timeout(300); ok('sin errores noche',not g.errs,g.errs); await c.close()
    # deshacer + sin conexión
    c,g=await nueva(b); await g.goto(U+'#/fichar'); await g.wait_for_selector('#boton-fichar'); n0=await g.evaluate("JSON.stringify(__T.fichajes.at(-1))")
    await g.click('#boton-fichar'); await g.wait_for_selector('.aviso.visible button'); await g.wait_for_timeout(300); ok('salida fichada','Fichar entrada' in await g.inner_text('main'))
    await g.screenshot(path='cap/_toast.png')
    await g.click('.aviso.visible button'); await g.wait_for_timeout(500); ok('deshacer salida lo deja igual',await g.evaluate("JSON.stringify(__T.fichajes.at(-1))")==n0)
    await g.evaluate("globalThis.__sinRed=true"); await g.click('#boton-fichar'); await g.wait_for_timeout(500); t=await g.inner_text('main')
    ok('sin red: guardado aquí','guardado' in t and 'Fichar entrada' in t and 'Pendiente de enviar' in t,t); await g.screenshot(path='cap/_sinred.png')
    await g.click('#boton-fichar'); await g.wait_for_timeout(500); ok('sin red: segundo toque','2 fichajes' in await g.inner_text('main'))
    await g.evaluate("globalThis.__sinRed=false;dispatchEvent(new Event('online'))"); await g.wait_for_timeout(900)
    ok('al volver se envían en orden',await g.evaluate("__T.fichajes.filter(f=>!f.hora_fin).length==1 && !Object.keys(localStorage).some(k=>k.includes('cola'))"))
    # fichado desde otro sitio
    await g.evaluate("Object.assign(__T.fichajes.at(-1),{hora_fin:new Date().toISOString()})"); await g.click('#boton-fichar'); await g.wait_for_timeout(500)
    ok('ya fichado en otro sitio: avisa','ya estaba fichada' in await g.inner_text('#aviso'),await g.inner_text('#aviso')); ok('sin errores',not g.errs,g.errs); await c.close()
    # abrir sin conexión
    c,g=await nueva(b); await g.goto(U+'#/fichar'); await g.wait_for_selector('#boton-fichar'); await g.evaluate("globalThis.__sinRed=true"); await g.evaluate("location.hash='#/listado'"); await g.wait_for_timeout(400); ok('otra pestaña sin red: mensaje claro','Sin conexión' in await g.inner_text('main'))
    await g.evaluate("location.hash='#/fichar'"); await g.wait_for_timeout(500); t=await g.inner_text('main'); ok('Fichar sin red enseña lo último','Sin conexión' in t and 'Fichar salida' in t,t); await c.close()
    # apariencia
    c,g=await nueva(b); await g.goto(U+'#/ajustes'); await g.wait_for_selector('#apariencia'); at=lambda:g.evaluate("[document.documentElement.dataset.estilo,document.documentElement.dataset.tema].join()")
    ok('de serie cristal claro',await at()=='cristal,claro'); await g.check('input[value=normal]',force=True); await g.click('[data-tema-elegido=oscuro]'); await g.check('#contraer'); ok('cambio inmediato',await at()=='normal,oscuro'); await g.wait_for_timeout(300)
    ok('guardado en la cuenta',await g.evaluate("JSON.stringify(__T.ajustes[0].datos.apariencia)")=='{"estilo":"normal","tema":"oscuro","contraer":true}'); ok('no pisa otros ajustes',await g.evaluate("!!__T.ajustes[0].datos.icsUrl"))
    st=await c.storage_state(); await c.close()
    c,g=await nueva(b,st=st); await g.route('**/js/app.js',lambda r:r.abort()); await g.goto(U); ok('sin parpadeo: tema puesto antes de la app',await g.evaluate("[document.documentElement.dataset.estilo,document.documentElement.dataset.tema].join()")=='normal,oscuro'); await c.close()
    c,g=await nueva(b,st=st,ini="globalThis.__ajustes={apariencia:{estilo:'cristal',tema:'claro',contraer:false}}"); await g.goto(U+'#/fichar'); await g.wait_for_selector('#boton-fichar'); ok('llega el cambio de otro dispositivo',await g.evaluate("[document.documentElement.dataset.estilo,document.documentElement.dataset.tema].join()")=='cristal,claro'); await c.close()
    c,g=await nueva(b); await g.goto(U+'#/fichar'); await g.wait_for_selector('#boton-fichar'); await g.emulate_media(color_scheme='dark'); await g.wait_for_timeout(100); ok('automático sigue al sistema',await g.evaluate("document.documentElement.dataset.tema")=='oscuro'); await c.close()
    # barra
    c,g=await nueva(b,ini="globalThis.__ajustes={apariencia:{contraer:true}}"); await g.goto(U+'#/resumen'); await g.wait_for_selector('.bento'); cl=lambda:g.evaluate("document.querySelector('#pestanas').classList.contains('compacta')"); y=lambda v:g.evaluate("v=>document.querySelector('main').scrollTop=v",v)
    await y(400); await g.wait_for_timeout(100); a=await cl(); await y(300); await g.wait_for_timeout(100); d=await cl(); await y(700); await g.wait_for_timeout(100); e=await cl(); await y(99999); await g.wait_for_timeout(100); f=await cl(); ok('barra: baja/sube/baja/final',[a,d,e,f]==[True,False,True,False],[a,d,e,f]); await c.close()
    c,g=await nueva(b); await g.goto(U+'#/resumen'); await g.wait_for_selector('.bento'); await g.evaluate("document.querySelector('main').scrollTop=400"); await g.wait_for_timeout(100); ok('desactivado: siempre extendida',not await g.evaluate("document.querySelector('#pestanas').classList.contains('compacta')")); await c.close()
    # recordatorio de copia, colores, personalizar
    c,g=await nueva(b); await g.goto(U+'#/fichar'); await g.wait_for_selector('#copia-ahora'); await g.click('#copia-ahora'); await g.wait_for_timeout(400); ok('copia apuntada y aviso fuera',await g.evaluate("!!__T.ajustes[0].datos.ultimaCopia && !document.querySelector('#copia-ahora')"))
    await g.evaluate("location.hash='#/colores'"); await g.wait_for_selector('#restablecer'); await g.evaluate("(()=>{const i=document.querySelector('[data-color=turno]');i.value='#112233';i.onchange()})()"); await g.wait_for_timeout(200); ok('color guardado',await g.evaluate("__T.ajustes[0].datos.ajustesApp['color.turno']")=='#112233'); await g.click('#restablecer'); await g.wait_for_timeout(300); ok('color restablecido',await g.evaluate("!('color.turno' in __T.ajustes[0].datos.ajustesApp)"))
    await g.evaluate("location.hash='#/resumen'"); await g.wait_for_selector('.bento'); await g.click('#personalizar'); await g.uncheck('[data-ver=horario]'); await g.click('#guardar-tarjetas'); await g.wait_for_timeout(500); ok('ocultar tarjeta',await g.evaluate("!document.querySelector('[data-tarjeta=horario]')&&!!document.querySelector('[data-tarjeta=dias]')"))
    await g.click('[data-abrir=avisos]'); await g.wait_for_selector('#guardar-limites'); await g.click('#guardar-limites'); await g.wait_for_timeout(400); await g.wait_for_selector('.bento'); ok('sin errores final',not g.errs,g.errs); await c.close()
    # cambio rápido de pestaña
    c,g=await nueva(b); await g.goto(U+'#/fichar'); await g.wait_for_selector('#boton-fichar'); await g.evaluate("(async()=>{location.hash='#/ajustes';await new Promise(r=>setTimeout(r,5));location.hash='#/resumen'})()"); await g.wait_for_timeout(700); ok('cambio rápido: gana la última',await g.evaluate("!!document.querySelector('.vista-resumen')&&document.querySelectorAll('.pantalla').length==1")); await c.close()
    await b.close()
asyncio.run(main())
