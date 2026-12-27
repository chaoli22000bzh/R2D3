"""Charge les modules ES séparément. Playwright intercepte toutes les requêtes en mémoire."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import base64,os,sys,re
ref,out=map(Path,sys.argv[1:3])
files={n.decode():base64.b64decode(b) for n,_,b in re.findall(rb"'30.1.0/([^']+)'=>\['(\w+)','([^']+)'",ref.read_bytes())}
for file in out.glob('assembly-*.js'):files['src/'+file.name]=file.read_bytes()
html=(out/'EVO-007-V1.1-Etape-4.html').read_text(encoding='utf-8')
html=html[:html.index('// État de présentation uniquement.')]+"""
import {mountAssemblyIdentitySession,resetWindowContext} from './src/assembly-identity-session-ui-v1.js'
import {mountAssemblyDesktop} from './src/assembly-desktop-ui-v1.js'
import {mountApplicationServiceAdmin} from "./src/assembly-app-service-admin-v27.js"
"""+html[html.index('// Adaptateur réservé au banc local.'):]
html=html[:html.index('const {mountAssemblyIdentityAdmin,protectedFor}=view;')]+html[html.index('let rolesView,desktop,allowed='):]
html=html.replace("start()\n</script>", """start()
window.lab={
 revoke(){allowed=false;changed(machine())},restore(){allowed=true;changed(machine())},
 compete(){changed(machine())},history:()=>history4,
 remove(){rolesView.destroy();resetWindowContext(facade);return listeners.size}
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
  def action(label):p.locator('.em-buttons').get_by_text(label,exact=True).click()
  ev=p.evaluate
  click('[data-server-role=ad-ds]');action('Administrer le domaine');click('#launch')
  p.keyboard.press('Escape')
  assert not ev('lab.history()')
  click('.em-pane>button');action('Installer…')
  p.get_by_text('Ajouter comme contrôleur de domaine').click()
  ev('lab.compete()');click('.c2-modal-confirm')
  assert not ev('lab.history()')
  p.locator('#machine').select_option('asset-dc01')
  click('[data-server-role=dns]');action('Désinstaller…')
  ev('lab.compete()');click('.c2-modal-confirm')
  assert not ev('lab.history()') and 'annulée' in p.locator('#host').inner_text()
  action('Désinstaller…');ev('lab.revoke()');click('.c2-modal-confirm')
  assert not ev('lab.history()') and not p.locator('[data-server-role]').count()
  ev('lab.restore()')
  action('Arrêter');assert ev('lab.history()')==['dns.stop']
  assert ev('lab.remove()')==0
  assert not errors,errors
  print(name,'PASS modules, concurrence, droits, destruction',flush=True)
  b.close()
