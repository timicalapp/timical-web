import asyncio,io
from PIL import Image
from playwright.async_api import async_playwright
JS="""()=>{const r=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);while(w.nextNode()){const n=w.currentNode;if(!n.textContent.trim())continue;const e=n.parentElement;if(e.closest('script,style,.aviso,noscript,option'))continue;const cs=getComputedStyle(e);if(cs.visibility=='hidden')continue;let op=1;for(let x=e;x;x=x.parentElement)op*=+getComputedStyle(x).opacity;if(op<.99||e.closest(':disabled'))continue;const g=document.createRange();g.selectNodeContents(n);const b=g.getBoundingClientRect();if(b.width<2||b.height<2||b.top<0||b.bottom>innerHeight||b.left<0||b.right>innerWidth)continue;const t=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);if(!t||!(t===e||t.contains(e)||e.contains(t)))continue;r.push([n.textContent.trim().slice(0,30),cs.color,b.x,b.y,b.width,b.height,parseFloat(cs.fontSize),+cs.fontWeight])}return r}"""
def L(c):
    c=[x/255 for x in c]; c=[x/12.92 if x<=.03928 else((x+.055)/1.055)**2.4 for x in c]; return .2126*c[0]+.7152*c[1]+.0722*c[2]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for est in('cristal','normal'):
      for tema in('claro','oscuro'):
        peor={}
        for w,h in((390,2600),(1440,1800)):
          for v in('fichar','resumen','ajustes','listado','planificador','horas','calendarios'):
            c=await b.new_context(viewport={'width':w,'height':h},service_workers='block',locale='es-ES')
            await c.add_init_script("globalThis.__ajustes={apariencia:{estilo:'%s',tema:'%s'}}"%(est,tema))
            pg=await c.new_page(); await pg.goto('http://127.0.0.1:8123/index.html#/'+v); await pg.wait_for_timeout(600)
            t=await pg.evaluate(JS)
            await pg.add_style_tag(content='*{color:transparent!important;-webkit-text-fill-color:transparent!important;transition:none!important}svg{opacity:0!important}')
            await pg.wait_for_timeout(150)
            im=Image.open(io.BytesIO(await pg.screenshot())).convert('RGB')
            for s,col,x,y,ww,hh,fs,fw in t:
                import re
                f=[float(k) for k in re.findall(r'[\d.]+',col)[:3]]
                if 'color(srgb' in col: f=[k*255 for k in f]
                m=99
                for i in range(7):
                    for j in(.25,.5,.75):
                        q=im.getpixel((min(w-1,int(x+ww*(i+.5)/7)),min(h-1,int(y+hh*j))))
                        a,z=sorted((L(f),L(q)),reverse=True); m=min(m,(a+.05)/(z+.05))
                lim=3 if fs>=24 or(fs>=18.6 and fw>=700) else 4.5
                peor.setdefault('min',99); peor['min']=min(peor['min'],m if lim==4.5 else 99)
                if m<lim: peor[(v,w,s)]=round(m,2)
            await c.close()
        print(est,tema,peor)
    await b.close()
asyncio.run(main())
