import sys,asyncio
from playwright.async_api import async_playwright
TAM={'movil':(390,844),'ipad':(820,1180),'mac':(1440,900)}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        errs=[]
        for spec in sys.argv[1:]:
            t,est,tema,vista,*ex=spec.split(':')
            w,h=TAM[t]
            c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=1,service_workers='block',locale='es-ES',timezone_id='Europe/Madrid')
            await c.add_init_script("globalThis.__ajustes={apariencia:{estilo:'%s',tema:'%s',contraer:true},copiaPospuesta:'2030-01-01'}"%(est,tema))
            pg=await c.new_page()
            pg.on('pageerror',lambda e,s=spec:errs.append((s,str(e)))); pg.on('console',lambda m,s=spec:errs.append((s,m.text)) if m.type=='error' else None)
            await pg.goto('http://127.0.0.1:8123/index.html#/'+vista); await pg.wait_for_timeout(900)
            for a in ex:
                if a=='anio': await pg.click('[data-modo=anio]')
                elif a=='mesant': await pg.click('#anterior')
                elif a=='cal': await pg.click('[data-modo=calendario]')
                elif a.startswith('y'): await pg.evaluate("document.querySelector('main').scrollTop=%s"%a[1:])
                elif a=='full':
                    H=await pg.evaluate("document.querySelector('main').scrollHeight"); await pg.set_viewport_size({'width':w,'height':min(H,4200)})
                await pg.wait_for_timeout(500)
            ov=await pg.evaluate("(()=>{const m=document.querySelector('main');return m.scrollWidth-m.clientWidth})()")
            if ov>0: errs.append((spec,'desborda %d'%ov))
            await pg.screenshot(path='cap/'+spec.replace(':','-')+'.png'); await c.close()
        await b.close(); print(errs)
asyncio.run(main())
