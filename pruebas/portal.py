import asyncio,json
from playwright.async_api import async_playwright
U='http://127.0.0.1:8123/index.html'
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,x if not c else '')
P='<meta charset=utf-8><body><p>Seleccionar período de tiempo</p><p>01/11/2026 - 30/11/2026</p><iframe srcdoc="<meta charset=utf-8><div>Código de pago</div><div>ABC Regular</div><div>Cantidad</div><div>110,13</div><div>Código de pago</div><div>ABC RT – Week Day Off</div><div>Cantidad</div><div>0,00</div>"></iframe></body>'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    c=await b.new_context(viewport={'width':390,'height':844},service_workers='block',locale='es-ES',permissions=['clipboard-read','clipboard-write'])
    g=await c.new_page(); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)))
    await g.goto(U+'#/horas'); await g.wait_for_selector('#portal')
    ok('sin dirección no hay botón',await g.locator('#abrir-portal').count()==0)
    await g.evaluate("(async()=>{const a=await import('./js/api.js');await a.crearClaveAtajo()})()")
    await g.click('#portal'); await g.fill('[name=direccion]','portal.ejemplo.com/inicio'); await g.click('#form-portal button'); await g.wait_for_selector('[data-copiar=script]')
    ok('aparece Abrir portal',await g.get_attribute('#abrir-portal','href')=='https://portal.ejemplo.com/inicio')
    await g.screenshot(path='cap/portal.png')
    async def copia(k): await g.click(f'[data-copiar={k}]'); return await g.evaluate('navigator.clipboard.readText()')
    script=await copia('script'); js=await copia('js'); cfg=await copia('config')
    ok('script con su web y clave','@match        https://portal.ejemplo.com/*' in script and cfg.split('|')[2] in script)
    ok('sin errores',not errs,errs)
    # el script y el atajo sobre una ventana de Totales inventada
    await g.set_content(P); await g.wait_for_timeout(500)
    r=json.loads(await g.evaluate("new Promise(completion=>{"+js+"})"))
    ok('el atajo lee mes y códigos',r['mes']==11 and r['anio']==2026 and [x['horas'] for x in r['codigos']]==[110.13,0] and r['error'] is None,r)
    g.on('dialog',lambda d:asyncio.ensure_future(d.accept(d.default_value)))
    await g.evaluate("globalThis.GM={xmlHttpRequest:o=>{globalThis.__p=o;o.onload({status:200,responseText:'{\"mensaje\":\"ok\"}'})}}")
    await g.evaluate(script); await g.click('#timical-enviar'); await g.wait_for_timeout(300)
    o=await g.evaluate("({u:__p.url,d:JSON.parse(__p.data)})"); d=json.loads(o['d']['p_datos'])
    ok('el script envía el mes y los códigos',o['u'].endswith('/rpc/importar_horas_con_token') and d['mes']==11 and len(d['codigos'])==2,o)
    await b.close()
asyncio.run(main())
