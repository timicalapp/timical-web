# Permisos y ausencias: cuentas, marcar desde el Listado y copia de seguridad.
# Antes: bash montar.sh
import asyncio
from playwright.async_api import async_playwright
U='http://127.0.0.1:8123/index.html'
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,'' if c else str(x)[:400])
CUENTAS="""(async()=>{const {minutosPermiso:m}=await import('./js/ausencias.js');
const rato={desde:'2026-01-05',hasta:'2026-01-05',inicio:'2026-01-05T10:00:00',fin:'2026-01-05T12:00:00',cuenta:true};
const dia={desde:'2026-01-05',hasta:'2026-01-07',inicio:null,fin:null,cuenta:true};
const c=(a,o={})=>m({ausencias:a,dia:'2026-01-05',previsto:450,fichado:360,...o}).minutos;
return [c([rato]),c([rato],{fichado:450}),c([dia],{fichado:0}),c([dia],{fichado:120}),c([dia],{previsto:null,fichado:0}),c([{...rato,cuenta:false}]),
c([dia],{ahora:new Date('2026-01-01')}),c([rato,dia],{fichado:0})]})()"""
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=await b.new_context(service_workers='block',viewport={'width':390,'height':844}); g=await c.new_page(); er=[]
    g.on('pageerror',lambda e:er.append(str(e))); g.on('dialog',lambda d:asyncio.ensure_future(d.accept()))
    await g.goto(U+'#/listado'); await g.wait_for_selector('#nuevo')
    r=await g.evaluate(CUENTAS); ok('minutos que cuentan',r==[90,0,450,330,0,0,0,450],r)
    await g.click('[data-modo=calendario]'); await g.wait_for_selector('#permiso-dia')
    ok('es un botón visible','boton' in await g.get_attribute('#permiso-dia','class'))
    await g.click('#permiso-dia'); await g.click('#form-ausencia button[type=submit]')
    await g.wait_for_timeout(300)
    if await g.locator('#form-ausencia').count():
        await g.fill('[name=inicio]','10:00'); await g.fill('[name=fin]','11:00'); await g.click('#form-ausencia button[type=submit]')
    await g.wait_for_selector('[data-ausencia]'); ok('se guarda y se ve en el día',True)
    copia=await g.evaluate("(async()=>await (await import('./js/copia.js')).crearCopia())()"); ok('va en la copia',len(copia['ausencias'])==1,copia.get('ausencias'))
    n=await g.evaluate("""async(x)=>{const m=await import('./js/copia.js');await m.restaurar(x);return __T.ausencias.length}""",copia); ok('se restaura',n==1,n)
    del copia['ausencias']
    n=await g.evaluate("""async(x)=>{const m=await import('./js/copia.js');await m.restaurar(x);return __T.ausencias.length}""",copia); ok('una copia sin permisos no los borra',n==1,n)
    await g.reload(); await g.goto(U+'#/listado'); await g.wait_for_selector('#nuevo'); await g.click('[data-modo=calendario]'); await g.click('#permiso-dia'); await g.fill('[name=inicio]','10:00'); await g.fill('[name=fin]','11:00'); await g.click('#form-ausencia button[type=submit]')
    await g.wait_for_selector('[data-ausencia]'); await g.click('[data-ausencia]'); await g.click('#quitar'); await g.wait_for_timeout(500); ok('se quita',await g.evaluate("__T.ausencias.length")==0)
    ok('sin errores',not er,er); await b.close()
asyncio.run(main())
