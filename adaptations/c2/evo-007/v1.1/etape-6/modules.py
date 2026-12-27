"""Charge les modules ES séparément. Playwright intercepte toutes les requêtes en mémoire."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import base64,os,sys,re
ref,out=map(Path,sys.argv[1:3])
files={n.decode():base64.b64decode(b) for n,_,b in re.findall(rb"'30.1.0/([^']+)'=>\['(\w+)','([^']+)'",ref.read_bytes())}
for file in out.glob('assembly-*.js'):files['src/'+file.name]=file.read_bytes()
html=(out/'EVO-007-V1.1-Etape-6.html').read_text(encoding='utf-8')
html=html[:html.index('// État de présentation uniquement.')]+"""
import {mountAssemblyIdentitySession,resetWindowContext} from './src/assembly-identity-session-ui-v1.js'
import {mountAssemblyDesktop} from './src/assembly-desktop-ui-v1.js'
import {mountAssemblyIdentityAdmin} from './src/assembly-identity-admin-ui-v1.js'
"""+html[html.index('// Adaptateur réservé au banc local.'):]
html=html[:html.index('const {mountAssemblyIdentityAdmin,protectedFor}=view;')]+html[html.index('let sessionUI'):]
html=html.replace("start()\n</script>", """start()
window.lab={
 change(letter,send){
  const res=core.command({type:letter?'driveRule.update':'driveRule.delete',actorSessionId:session.id,params:{ruleId:'driveRule-1',letter,principalId:'group-1',shareId:'share-1'}})
  if(send)notify()
  return res.success
 },
 revoke(){const r=core.command({type:'session.close',actorSessionId:session.id,params:{sessionId:session.id}});notify();return r.success},
 collide(){volumes[client].S=[];storageRev++;notify()},
 deny(){assembly.dispatch=()=>({status:'rejected',code:'scenario_forbidden'})},
 notify,
 count:()=>trace.exportState().entries.length,
 dispose(){admin.destroy();sessionUI?.destroy();resetWindowContext(assembly);return listeners.size}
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
  def el(s):return p.locator(s).first
  el('#observed').select_option(index=4)
  ev('lab.collide()')
  assert 'Conflit' in el('#actual').inner_text()
  click('#rows tr');click('#editRule');el('#letter').select_option('V')
  ev('lab.notify()');assert el('#letter').input_value()=='V'
  assert ev('lab.change("R",false)')
  click('#save')
  assert 'abandonnées' in el('#status').inner_text() and 'R:' in el('#rows tr').inner_text()
  assert 'S:' in el('#actual').inner_text()
  click('#deleteRule');assert ev('lab.change("Q",true)')
  assert not el('#save').is_visible() and 'Q:' in el('#rows tr').inner_text()
  click('#editRule');assert ev('lab.change("",true)')
  assert not el('#save').is_visible() and el('#deleteRule').is_disabled()
  p.select_option('#mode','remote');ev('lab.deny()')
  click('#rows tr');click('#deleteRule');click('#save')
  assert 'scénario' in el('#feedback').inner_text() and el('#save').is_visible()
  assert ev('lab.revoke()')
  assert not el('#save').is_visible() and not el('#view').is_visible()
  assert ev('lab.count()')==0 and ev('lab.dispose()')==0
  assert not errors,errors
  print(name,'PASS conflit, concurrence, restrictions et révocation',flush=True)
  b.close()
