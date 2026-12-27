"""Charge les modules ES séparément. Playwright intercepte toutes les requêtes en mémoire."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import base64,os,sys,re
ref,out=map(Path,sys.argv[1:3])
files={n.decode():base64.b64decode(b) for n,_,b in re.findall(rb"'30.1.0/([^']+)'=>\['(\w+)','([^']+)'",ref.read_bytes())}
for file in out.glob('assembly-*.js'):files['src/'+file.name]=file.read_bytes()
html=(out/'EVO-007-V1.1-Etape-3.html').read_text(encoding='utf-8')
html=html[:html.index('// État de présentation uniquement.')]+"""
import {mountAssemblyIdentitySession,resetWindowContext} from './src/assembly-identity-session-ui-v1.js'
import {mountAssemblyDesktop} from './src/assembly-desktop-ui-v1.js'
import * as view from './src/assembly-identity-admin-ui-v1.js'
"""+html[html.index('// Adaptateur réservé au banc local.'):]
html=html.replace("start()\n</script>", """start()
window.lab={
 expire(){const r=core.command({type:"session.close",actorSessionId:fixed,params:{sessionId:fixed}});notify();return r.success},
 count:()=>listeners.size,notify,
 switchCopy(){desktop.destroy();resetWindowContext(assembly)}
}
</script>""")
def route(r):
 u=urlparse(r.request.url)
 if u.hostname!='recette.invalid':return r.abort()
 if u.path=='/':return r.fulfill(body=html,content_type='text/html;charset=utf-8')
 f=files.get(u.path[1:])
 if f is None:return r.abort()
 r.fulfill(body=f,content_type='text/javascript;charset=utf-8')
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
  for mode in ['fixed','remote']:
   click('#reset')
   p.locator('#mode').select_option(mode)
   click('.c2win-icons [data-c2=explorer]')
   win=p.locator('[data-hosted-window=explorer]')
   assert win.locator('[data-evo-edge]').count()==8
   win.evaluate('n=>n.dataset.qa="preserved"')
   click('.c2win-taskbar [data-c2=start]')
   assert p.locator('.c2win-start').is_visible()
   click('.c2win-taskbar [data-c2=start]')
   p.evaluate('lab.notify()')
   assert win.get_attribute('data-qa')=='preserved'
   assert p.locator('#usb').first.is_disabled()==(mode=='remote')
   assert p.evaluate('lab.expire()')
   assert not win.count() and not p.locator('.evo-actions').count()
   assert 'Session indisponible' in p.locator('#desk').inner_text()
   p.evaluate('lab.switchCopy()')
   assert p.evaluate('lab.count()')==0
  assert not errors,errors
  print(name,'PASS modules ES, perte de session fixe et destruction',flush=True)
  b.close()
