"""Charge les modules ES séparément. Playwright intercepte toutes les requêtes en mémoire."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import base64,os,sys,re
ref,out=map(Path,sys.argv[1:3])
files={n.decode():base64.b64decode(b) for n,_,b in re.findall(rb"'30.1.0/([^']+)'=>\['(\w+)','([^']+)'",ref.read_bytes())}
for file in out.glob('assembly-*.js'):files['src/'+file.name]=file.read_bytes()
html=(out/'EVO-007-V1.1-Etapes-1-2.html').read_text(encoding='utf-8')
html=html[:html.index('// État de présentation uniquement.')]+"""
import {mountAssemblyIdentitySession,resetWindowContext} from './src/assembly-identity-session-ui-v1.js'
import {mountAssemblyDesktop} from './src/assembly-desktop-ui-v1.js'
import * as view from './src/assembly-identity-admin-ui-v1.js'
"""+html[html.index('// Adaptateur réservé au banc local.'):]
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
  for s in ['#launch','#launchLocal','#launchNtfs']:
   p.locator(s).click()
   p.locator('dialog[open] [data-evo=max]').first.click()
   p.locator('dialog[open]').get_by_label('Fermer la console').first.click()
  p.locator('#desktop').click()
  p.locator('[data-c2=explorer]').first.click()
  assert p.locator('[data-hosted-window=explorer] [data-evo-edge]').count()==8
  assert not errors,errors
  print(name,'PASS modules ES et quatre surfaces')
  b.close()
