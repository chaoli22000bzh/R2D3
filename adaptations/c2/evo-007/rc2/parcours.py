"""Construit un exemple fictif local, puis le restaure dans la véritable page d'entrée."""
from pathlib import Path
import sys,json,os,mimetypes
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
base=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
if out.exists():raise FileExistsError(out)
def route(r):
 u=urlparse(r.request.url)
 if u.hostname!='recette.invalid':return r.abort()
 k=u.path[1:] or 'index.html'
 if k=='test':return r.fulfill(body='<div id="launchers"></div><div id="desk"></div><div id="login"></div><script type=module src="/host.js"></script>',content_type='text/html;charset=utf-8')
 if k=='host.js':return r.fulfill(body=(here/'host.js').read_text(encoding='utf8')+'\nwindow.example=scenario',content_type='text/javascript;charset=utf-8')
 f=base/k
 if not f.is_file() or not f.resolve().is_relative_to(base):return r.abort()
 r.fulfill(body=f.read_bytes(),content_type=('text/javascript' if f.suffix=='.js' else mimetypes.guess_type(k)[0] or 'application/octet-stream'))
with sync_playwright() as pw:
 for name in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  errors=[]
  p=b.new_page(viewport={'width':1024,'height':600})
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('requestfailed',lambda r:errors.append(r.url))
  p.route('**/*',route);p.set_default_timeout(10000)
  if not out.exists():
   p.goto('https://recette.invalid/test')
   p.wait_for_function('!!window.test')
   park=p.evaluate("""async()=>{const {withAutonomousParkDefinition}=await import('/src/general-park-v28.js');return withAutonomousParkDefinition(test.bank.exportState(),window.example)}""")
   out.write_text(json.dumps(park),encoding='utf8')
  p.goto('https://recette.invalid/')
  p.wait_for_function("document.getElementById('startup-status').hidden")
  p.get_by_text('Sauvegardes',exact=True).first.click()
  p.locator('input[type=file]').last.set_input_files(out)
  p.get_by_text('Restaurer',exact=True).last.click()
  p.get_by_text('SRV-FICHIERS',exact=True).first.dblclick()
  p.get_by_role('button',name='Administration',exact=True).last.click()
  p.get_by_text('Administrer Identity Access',exact=True).click()
  p.locator('#launchLocal').click()
  p.locator('#local[open]').get_by_label('Fermer la console').click()
  p.get_by_text('Bureau Windows',exact=True).click()
  p.locator('[data-c2=explorer]').first.click()
  f=p.locator('[data-hosted-window=explorer]').first
  f.get_by_label('Agrandir',exact=True).click()
  f.get_by_label('Restaurer',exact=True).wait_for()
  v=f.bounding_box()
  print(name,v,errors,flush=True)
  assert v['height']>=350 and v['y']>=-1 and v['y']+v['height']<=601 and not errors
  b.close()
