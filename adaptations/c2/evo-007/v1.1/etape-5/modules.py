"""Charge les modules ES séparément. Playwright intercepte toutes les requêtes en mémoire."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import base64,os,sys,re
ref,out=map(Path,sys.argv[1:3])
files={n.decode():base64.b64decode(b) for n,_,b in re.findall(rb"'30.1.0/([^']+)'=>\['(\w+)','([^']+)'",ref.read_bytes())}
for file in out.glob('assembly-*.js'):files['src/'+file.name]=file.read_bytes()
html=(out/'EVO-007-V1.1-Etape-5.html').read_text(encoding='utf-8')
html=html[:html.index('// État de présentation uniquement.')]+"""
import {mountAssemblyIdentitySession,resetWindowContext} from './src/assembly-identity-session-ui-v1.js'
import {mountAssemblyDesktop} from './src/assembly-desktop-ui-v1.js'
import {mountAssemblyIdentityAdmin} from './src/assembly-identity-admin-ui-v1.js'
"""+html[html.index('// Adaptateur réservé au banc local.'):]
html=html[:html.index('const {mountAssemblyIdentityAdmin,protectedFor}=view;')]+html[html.index('let julie,paul'):]
html=html.replace("start()\n</script>", """start()
window.lab={
 expire(id,send=true){
  const res=core.command({type:'session.close',actorSessionId:id,params:{sessionId:id}})
  if(send)notify()
  return res.success
 },
 revoke(){const r=core.command({type:'account.setLocked',actorSessionId:session.id,params:{accountId:paul.accountId,locked:true}});notify();return r.success},
 shutdown(){assets.find(a=>a.id===client).poweredOn=false;notify()},
 disconnect(){assets.find(a=>a.id===assetId).poweredOn=false;notify()},
 notify,reset:start,
 count:()=>trace.exportState().entries.length,
 dispose(){admin.destroy();resetWindowContext(assembly);return listeners.size}
}
</script>""")
def route(r):
 u=urlparse(r.request.url)
 if u.hostname!='recette.invalid':return r.abort()
 if u.path=='/':return r.fulfill(body=html,content_type='text/html;charset=utf-8')
 f=files.get(u.path[1:])
 if f is None:return r.abort()
 r.fulfill(body=f,content_type='text/css' if u.path.endswith('.css') else 'text/javascript;charset=utf-8')
with sync_playwright() as pw:
 for name in sys.argv[3:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  p=b.new_page()
  errors=[]
  p.route('**/*',route)
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('requestfailed',lambda r:errors.append(r.url))
  p.set_default_timeout(5000)
  p.goto('https://recette.invalid/')
  assert not errors,errors
  def click(s):p.locator(s).first.click()
  ev=p.evaluate
  picker=p.locator('[name=smb-client-session]')
  def pick(text):
   p.locator('.smb-test tbody tr').filter(has_text=text).first.click()
   return picker.input_value()
  def check():
   assert not picker.input_value() and not p.locator('.smb-test tr.sel').count()
   for selector in ['[data-read]','[data-write]']:
    assert p.locator(selector).is_disabled()
   assert ev('lab.count()')==0
  p.select_option('#mode','multi')
  click('#launchSmb');sid=pick('Julie')
  assert ev('lab.expire("'+sid+'")')
  check()
  assert p.locator('.smb-test tbody tr').filter(has_text='Julie').count()==1
  assert 'plus disponible' in p.locator('[data-result]').inner_text()
  second=pick('Julie')
  assert sid!=second and ev('lab.expire("'+second+'",false)')
  click('[data-read]');check()
  pick('Paul');assert ev('lab.revoke()');check()
  pick('admin');ev('lab.shutdown()');check()
  ev('lab.notify()');check()
  ev('lab.reset()');click('#launchSmb');pick('Julie')
  ev('lab.disconnect()');check()
  assert ev('lab.dispose()')==0
  assert not errors,errors
  print(name,'PASS modules, révocation, fermeture, cible obsolète, notifications',flush=True)
  b.close()
