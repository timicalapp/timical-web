import os; RAIZ=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import asyncio,json,subprocess,os,tempfile,threading,http.server,functools
from playwright.async_api import async_playwright
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8124),functools.partial(H,directory='web')); threading.Thread(target=sv.serve_forever,daemon=True).start()
B='/usr/lib/postgresql/16/bin'; D=tempfile.mkdtemp(); sh=lambda c:subprocess.run(c,shell=True,capture_output=True,text=True)
s=open(RAIZ+'/supabase/schema.sql').read(); s='\n'.join(l for l in s.split('\n') if not l.startswith('create extension if not exists http')); open(D+'/s.sql','w').write(open('stubs.sql').read()+s)
ok=lambda n,c,x='':print('✓' if c else '✗ FALLO',n,str(x)[:600] if not c else '')
U='00000000-0000-0000-0000-000000000001'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=await b.new_context(service_workers='block',locale='es-ES',timezone_id='Europe/Madrid',viewport={'width':390,'height':844},accept_downloads=True); g=await c.new_page(); er=[]; g.on('pageerror',lambda e:er.append(str(e))); g.on('dialog',lambda d:asyncio.ensure_future(d.accept()))
    await c.add_init_script("globalThis.__ajustes={mesInicioFiscal:0,ignorarTodoElDia:true,filtroTexto:'a,b',jornadaTramos:[{id:'x',desde:'2026-01-01T00:00:00Z',horasSemanales:30,diasFijos:[3],diasLibresSemana:2}],descansoMinimoHoras:12,planificador:{bolsas:[{id:'ñ'}]},ajustesApp:{'color.turno':'#112233'}}")
    await g.goto('http://127.0.0.1:8124/index.html#/ajustes?s=copias'); await g.wait_for_selector('#exportar')
    await g.evaluate("""()=>{__T.fichajes[3].notas='Ñandú «x»';const user_id='00000000-0000-4000-8000-000000000001';__T.ausencias.push({user_id,id:crypto.randomUUID(),desde:'2026-03-02',hasta:'2026-03-02',inicio:'2026-03-02T09:00:00.000Z',fin:'2026-03-02T11:00:00.000Z',motivo:'Visita médica',cuenta:true,nota:'ñ'},{user_id,id:crypto.randomUUID(),desde:'2026-03-09',hasta:'2026-03-11',inicio:null,fin:null,motivo:'Duelo',cuenta:false,nota:null});__T.festivos_personalizados.push({user_id,id:crypto.randomUUID(),fecha:'2026-07-01',titulo:'Mío',eliminado:false});__T.revisiones_turnos.push({user_id,id:1,datos:{hecha:'2026-02-01T00:00:00Z',a:1}},{user_id,id:2,datos:{hecha:'2026-03-01T00:00:00Z',a:2}})}""")
    js=await g.evaluate("(async()=>await (await import('./js/copia.js')).crearCopia())()"); T=await g.evaluate("__T")
    q=["insert into auth.users values('%s') on conflict do nothing;"%U]
    for t in('fichajes','jornadas_previstas','dias_libres','festivos_personalizados','objetivos','registros_horas','ajustes','ausencias'):
        R=[{**{k:v for k,v in r.items() if not(k=='origen' and t!='dias_libres')},'user_id':U} for r in T[t]]
        cols=sorted({k for r in R for k in r}); 
        if R: q.append("insert into %s(%s) select %s from jsonb_populate_recordset(null::%s,$q$%s$q$);"%(t,','.join(cols),','.join(cols),t,json.dumps(R)))
    for r in T['revisiones_turnos']: q.append("insert into revisiones_turnos(user_id,datos) values('%s',$q$%s$q$);"%(U,json.dumps(r['datos'])))
    q.append("insert into tokens_atajo(user_id,token_hash) values('%s',encode(extensions.digest('%s','sha256'),'hex'));"%(U,'k'*48)); open(D+'/d.sql','w').write('\n'.join(q))
    sh(f"chown -R postgres {D}"); sh(f"su postgres -c \"{B}/initdb -A md5 --pwfile=<(echo -n 'Clave123') -D {D}/d\"") if 0 else None
    open(D+'/pw','w').write('Clave123'); sh(f"chown postgres {D}/pw")
    r=sh(f"su postgres -c \"{B}/initdb -A md5 --pwfile={D}/pw -D {D}/d && {B}/pg_ctl -D {D}/d -o '-p 5499 -k {D}' -l {D}/log -w start\"")
    url='postgresql://postgres:Clave123@127.0.0.1:5499/postgres'; r=sh(f"psql '{url}' -q -v ON_ERROR_STOP=1 -f {D}/s.sql -f {D}/d.sql"); ok('esquema y datos',r.returncode==0,r.stderr[-500:])
    q1=lambda x:sh(f"psql '{url}' -X -A -t -c \"{x}\"")
    sq=json.loads(q1(f"select timical_copia('{U}')").stdout); import base64
    def n(o):
        o=dict(o); o.pop('creada')
        for k in('jornadaTramos','revisionesTurnos','planificador','cambiosHorario'):
            if k in o: o[k]=json.loads(base64.b64decode(o[k]))
        for k,v in o.items():
            if isinstance(v,list): o[k]=sorted(v,key=lambda x:json.dumps(x,sort_keys=True))
        return o
    a,z=n(js),n(sq); dif={k for k in {*a,*z} if a.get(k)!=z.get(k)}
    if 'fichajes' in dif: # redondeo de decimales
        f=lambda L:[{**x,'horasTrabajadas':round(x['horasTrabajadas'],6)} for x in L]
        if f(a['fichajes'])==f(z['fichajes']): dif.discard('fichajes')
    ok('la copia de la base de datos es igual que la de la web',not dif,[(k,str(a.get(k))[:150],str(z.get(k))[:150]) for k in dif])
    K='k'*48; r=q1(f"set role anon; select copia_con_token('{K}')"); ok('atajo sin activar: no deja','Activa antes' in r.stderr,r)
    q1("update ajustes set datos=datos||jsonb_build_object('copiaAtajo',true)"); r=q1(f"set role anon; select copia_con_token('{K}')"); ok('atajo activado: devuelve copia','fichajes' in r.stdout,r.stderr); ok('apunta la fecha',q1("select datos->>'ultimaCopia' from ajustes").stdout.strip()!='')
    r=q1("set role anon; select copia_con_token(repeat('z',48))"); ok('clave falsa: no',"no válida" in r.stderr); r=q1(f"set role anon; select timical_copia('{U}')"); ok('función interna cerrada','permission denied' in r.stderr)
    r=subprocess.run(['python3',RAIZ+'/.github/scripts/copia.py'],cwd=D,env={**os.environ,'SUPABASE_DB_URL':url},capture_output=True,text=True); print(r.stdout,r.stderr[-300:]); F=D+'/copias/TimiCal-copia-1.timical'
    ok('cifrada',open(F,'rb').read(8)==b'Salted__' and b'fichajes' not in open(F,'rb').read())
    nf=len(sq['fichajes']); await g.evaluate("__T.fichajes=[]")
    await g.set_input_files('#importar',F); await g.fill('[name=clave]','mala'); await g.click('#form-clave button'); await g.wait_for_timeout(1500); ok('contraseña mala: avisa','no es correcta' in await g.inner_text('#aviso'))
    await g.fill('[name=clave]','Clave123'); await g.click('#form-clave button'); await g.wait_for_timeout(5000); m=await g.evaluate("__T.fichajes.length"); ok('restaurada desde la copia cifrada',m==nf,(m,nf,await g.inner_text('#aviso')))
    vuelta=n(await g.evaluate("(async()=>await (await import('./js/copia.js')).crearCopia())()")); ok('todo igual tras restaurar',{k for k in{*vuelta,*z} if vuelta.get(k)!=z.get(k)}==set(),{k for k in{*vuelta,*z} if vuelta.get(k)!=z.get(k)})
    await g.wait_for_selector('#ver-copia-atajo'); await g.click('#ver-copia-github'); await g.wait_for_timeout(300); await g.screenshot(path='cap/_gh.png'); ok('sin errores',not er,er); await b.close()
    sh(f"su postgres -c '{B}/pg_ctl -D {D}/d stop -m fast'")
asyncio.run(main())
