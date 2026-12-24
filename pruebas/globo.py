import asyncio
from playwright.async_api import async_playwright
U='http://127.0.0.1:8123/index.html'
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,x if not c else '')
# Calendario de mentira: los turnos guardados, con el de dentro de 3 días cambiado de hora y el de 7 quitado.
ICS="""async()=>{const {supabase}=await import('./js/api.js');const f=x=>new Date(x).toISOString().replace(/[-:]|\\.\\d{3}/g,'');const hoy=new Date().toLocaleDateString('sv');
const fut=__T.jornadas_previstas.filter(j=>j.fecha>hoy).sort((a,b)=>a.fecha<b.fecha?-1:1);globalThis.__fut=fut.map(j=>j.fecha);const q=[fut[1].fecha,fut[3].fecha];
const ev=__T.jornadas_previstas.filter(j=>j.inicio&&j.fecha!==q[1]).map((j,i)=>{const d=j.fecha===q[0]?36e5:0;return 'BEGIN:VEVENT\\r\\nUID:'+i+'\\r\\nSUMMARY:Turno\\r\\nDTSTART:'+f(+new Date(j.inicio)+d)+'\\r\\nDTEND:'+f(+new Date(j.fin)+d)+'\\r\\nEND:VEVENT'}).join('\\r\\n');
const t='BEGIN:VCALENDAR\\r\\nVERSION:2.0\\r\\n'+ev+'\\r\\nEND:VCALENDAR';const v=supabase.rpc.bind(supabase);supabase.rpc=(n,p)=>{if(n==='descargar_ics'){const r=Promise.resolve({data:t,error:null});r.abortSignal=()=>r;return r}return v(n,p)};
__T.ajustes[0].datos.cambiosFirma='true|';__T.ajustes[0].datos.ultimaSincronizacion='2020-01-01T00:00:00Z'}"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    async def nueva(w=390,h=844,aj='{}'):
        c=await b.new_context(viewport={'width':w,'height':h},service_workers='block',locale='es-ES',timezone_id='Europe/Madrid'); await c.add_init_script('globalThis.__ajustes='+aj); g=await c.new_page(); g.errs=[]; g.on('pageerror',lambda e:g.errs.append(str(e))); return c,g
    gl=lambda g:g.evaluate("document.querySelector('#pestanas .globo')?.textContent??null")
    # detección automática al volver a la app, estando en otra pestaña
    c,g=await nueva(aj='{cambiosHorario:[]}'); await g.goto(U+'#/listado'); await g.wait_for_timeout(900); ok('sin cambios no hay globo',await gl(g) is None,await gl(g))
    await g.evaluate(ICS); await g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await g.wait_for_timeout(400); await g.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await g.wait_for_timeout(1500)
    ok('al detectar 2 cambios sale el globo con un 2',await gl(g)=='2',[await gl(g),await g.evaluate("JSON.stringify(__T.ajustes[0].datos.cambiosHorario)"),await g.evaluate("__T.ajustes[0].datos.calendarioError")])
    await g.screenshot(path='cap/globo1.png'); await g.click('[data-vista=resumen]'); await g.wait_for_selector('.bento')
    ok('la tarjeta va la primera',await g.evaluate("document.querySelector('.bento').firstElementChild.dataset.tarjeta")=='cambiosHorario'); ok('ir a Resumen no lo quita',await gl(g)=='2'); await g.screenshot(path='cap/globo2.png')
    await g.click('[data-abrir=cambios]'); await g.wait_for_timeout(700); ok('al abrir la lista se quita',await gl(g) is None); ok('la lista sigue abierta con los puntos',await g.locator('.hoja .punto-nuevo').count()==2); await g.screenshot(path='cap/globo3.png')
    ok('guardado como visto',await g.evaluate("__T.ajustes[0].datos.cambiosHorario.length===2&&__T.ajustes[0].datos.cambiosHorario.every(c=>c.visto)")); ok('sin errores',not g.errs,g.errs); await c.close()
    # la app se cierra (o falla) a mitad de actualizar: el cambio no se pierde
    c,g=await nueva(aj='{cambiosHorario:[]}'); await g.goto(U+'#/listado'); await g.wait_for_timeout(900); await g.evaluate(ICS)
    r=await g.evaluate("async()=>{const {supabase}=await import('./js/api.js');const {sincronizar}=await import('./js/calendario.js');const d=supabase.from.bind(supabase);supabase.from=t=>{const q=d(t);if(t==='jornadas_previstas')q.upsert=()=>{throw new Error('corte')};return q};const a=await sincronizar();supabase.from=d;const n=__T.ajustes[0].datos.cambiosHorario.length;await sincronizar();return [a.errores.trabajo,n,__T.ajustes[0].datos.cambiosHorario.length]}")
    ok('un corte a medias no pierde el cambio ni lo repite',r[0]=='corte' and r[1]==2 and r[2]==2,r); await c.close()
    # hace 3 minutos de la última vez: al volver se comprueba otra vez
    c,g=await nueva(aj='{cambiosHorario:[]}'); await g.goto(U+'#/listado'); await g.wait_for_timeout(900); await g.evaluate(ICS)
    await g.evaluate("__T.ajustes[0].datos.ultimaSincronizacion=new Date(Date.now()-18e4).toISOString()"); await g.evaluate("(async()=>{const {leerAjustes}=await import('./js/api.js');await leerAjustes({forzar:true});document.dispatchEvent(new Event('visibilitychange'))})()"); await g.wait_for_timeout(1500)
    ok('pasados unos minutos vuelve a comprobar',await gl(g)=='2',await gl(g)); await c.close()
    # llega otro cambio con la lista en pantalla: sigue sin ver
    c,g=await nueva(); await g.goto(U+'#/resumen'); await g.wait_for_selector('.bento'); await g.evaluate("{const l=__T.ajustes[0].datos.cambiosHorario;l.push({...l[0],id:'OTRO',dia:new Date(Date.now()+9*864e5).toISOString()})}"); await g.click('[data-abrir=cambios]'); await g.wait_for_timeout(600); ok('uno que llega mientras tanto no se da por visto',await gl(g)=='1',await gl(g)); await c.close()
    c,g=await nueva(aj="{ajustesApp:{'resumen.tarjetas.ocultas':'cambiosHorario'}}"); await g.goto(U+'#/resumen'); await g.wait_for_selector('.bento'); ok('con la tarjeta oculta también se ve',await g.locator('[data-tarjeta=cambiosHorario]').count()==1); await c.close()
    for n,w,h,aj in(('mac',1440,900,'{}'),('compacta',390,844,"{apariencia:{contraer:true,tema:'oscuro'}}")):
        c,g=await nueva(w,h,aj); await g.goto(U+'#/resumen'); await g.wait_for_selector('.bento'); await g.evaluate("document.querySelector('main').scrollTop=200"); await g.wait_for_timeout(600); await g.screenshot(path=f'cap/globo-{n}.png'); await c.close()
    await b.close()
asyncio.run(main())
