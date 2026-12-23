import asyncio
from playwright.async_api import async_playwright
U='http://127.0.0.1:8123/index.html'
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,x if not c else '')
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    c=await b.new_context(viewport={'width':390,'height':844},service_workers='block',locale='es-ES',timezone_id='Europe/Madrid'); g=await c.new_page(); er=[]; g.on('pageerror',lambda e:er.append(str(e))); g.on('dialog',lambda d:asyncio.ensure_future(d.accept()))
    await g.goto(U+'#/jornada'); await g.wait_for_selector('#nueva-regla')
    r=await g.evaluate("""async()=>{const d=await import('./js/descansos.js');const f=(m,dia,l=[])=>d.minutosTrabajo(m,dia,l);const l=[{desde:'2027-01-01',corto:10,medio:45,largo:50}];
      return [[1,240,360,361,480,481,540].map(m=>f(m,'2026-12-31')),[5,360,361,480,481].map(m=>f(m,'2027-01-01',l)),f(480,'2026-12-31',l),d.reglas({ajustesApp:{'jornada.descansos':'roto'}}).length]}""")
    ok('regla de siempre igual',r[0]==[1,240,360,331,450,421,480],r[0]); ok('regla nueva desde su día',r[1]==[0,350,316,435,431],r[1]); ok('el día antes no cambia',r[2]==450); ok('ajuste estropeado: regla de siempre',r[3]==0)
    J="JSON.stringify(__T.jornadas_previstas.map(j=>[j.fecha,j.minutos_evento,j.minutos_trabajo]))"; import json
    antes=json.loads(await g.evaluate(J)); hoy=await g.evaluate("new Date().toLocaleDateString('sv')")
    async def pon(sel,desde,co,me,la):
        await g.click(sel); await g.wait_for_selector('#form-regla'); await g.fill('[name=desde]',desde)
        for k,v in(('corto',co),('medio',me),('largo',la)): await g.fill(f'[name={k}]',str(v))
        await g.screenshot(path='cap/descansos-hoja.png'); await g.click('#form-regla [type=submit]'); await g.wait_for_selector('#form-regla',state='detached'); await g.wait_for_timeout(500)
    mitad=[a[0] for a in antes if a[0]<hoy][-20]
    await pon('#nueva-regla',mitad,0,45,60); d=json.loads(await g.evaluate(J)); M={a[0]:a for a in antes}
    ok('los de antes de la fecha, igual',all(x==M[x[0]] for x in d if x[0]<mitad)); ok('desde la fecha, con 45 min',all(x[2]==x[1]-(0 if x[1]<=360 else 45 if x[1]<=480 else 60) for x in d if x[0]>=mitad)); ok('hay turnos corregidos',d!=antes)
    ok('se ve en vigor','45 min' in await g.inner_text('[data-descanso=medio]')); await g.screenshot(path='cap/descansos.png',full_page=True)
    await g.evaluate("document.querySelector('#nueva-regla').scrollIntoView({block:'end'})"); await g.wait_for_timeout(1500); await g.screenshot(path='cap/descansos-lista.png')
    ok('viaja en la copia',await g.evaluate("(async()=>(await (await import('./js/copia.js')).crearCopia()).ajustes['jornada.descansos'].includes('45'))()"))
    await pon('#nueva-regla','2099-01-01',15,30,30); ok('una regla futura no cambia la de hoy','45 min' in await g.inner_text('[data-descanso=medio]'))
    await g.click('[data-regla="2099-01-01"]'); await g.click('#borrar-regla'); await g.wait_for_timeout(700); await g.click(f'[data-regla="{mitad}"]'); await g.click('#borrar-regla'); await g.wait_for_timeout(700)
    ok('al borrarlas todo vuelve a como estaba',json.loads(await g.evaluate(J))==antes); ok('no queda nada guardado',await g.evaluate("!('jornada.descansos' in (__T.ajustes[0].datos.ajustesApp??{}))")); ok('sin errores',not er,er)
    await b.close()
asyncio.run(main())
