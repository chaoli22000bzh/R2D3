from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,os,mimetypes
from urllib.parse import urlparse
HERE=Path(__file__).resolve().parent
roots=[Path(x).resolve() for x in sys.argv[1:3]]
if len(roots)!=2:raise ValueError('Deux racines attendues')
html="""<!doctype html><meta charset=utf-8><link href="/src/windows-c2.css" rel="stylesheet"><style>body{margin:0}#desk{height:calc(100vh - 60px)}#desk>.c2win{height:100%}#launchers{height:60px;display:flex;align-items:center}#launchers>details,#launchers>label{display:none}#desk[hidden],#login[hidden]{display:none}</style><div id=launchers></div><div id=desk hidden></div><div id=login></div><script type=module src="/host.js"></script>"""
def route(r):
 u=urlparse(r.request.url)
 if u.hostname!='recette.invalid':return r.abort()
 k=u.path[1:] or 'index.html'
 if k=='test':return r.fulfill(body=html,content_type='text/html;charset=utf-8')
 f=HERE/'host.js' if k=='host.js' else base/k

 if not f.is_file():print('missing',k);return r.abort()
 r.fulfill(body=f.read_bytes(),content_type=('text/javascript' if f.suffix=='.js' else mimetypes.guess_type(k)[0] or 'application/octet-stream'))
with sync_playwright() as pw:
 for name in sys.argv[3:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  for env,base in zip(['autonome','C2'],roots):
   errors=[]
   p=b.new_page()
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('requestfailed',lambda r:errors.append(r.url))
   p.route('**/*',route);p.set_default_timeout(12000)
   p.goto('https://recette.invalid/')
   p.wait_for_function("document.getElementById('startup-status').hidden")
   assert not errors,errors
   print(name,env,'index.html PASS',flush=True)
   p.close()
   for width,height,theme in [(1366,768,'light'),(1024,600,'dark'),(1024,600,'light'),(1366,768,'dark')]:
    p=b.new_page(viewport={'width':width,'height':height},color_scheme=theme)
    errors=[]
    p.on('pageerror',lambda e:(print(str(e),e.stack,flush=True),errors.append(str(e))))
    p.on('requestfailed',lambda r:errors.append(r.url))
    p.route('**/*',route);p.set_default_timeout(3700)
    p.goto('https://recette.invalid/test')
    p.wait_for_function('!!window.test')
    p.evaluate("t=>document.documentElement.dataset.ctpTheme=t",'dark' if theme=='dark' else 'pure')
    assert not p.locator('#resume, [data-evo-keys], #help').count()
    for t in ['Règles de lecteurs réseau','Nouvelle règle','session_opened','profile-2','Banc local']:
     assert t not in p.locator('body').text_content()
    assert 'CYBERNET\\julie' in p.locator('select[name=smb-client-session]').text_content()
    before=p.evaluate('test.state()')
    login=p.locator('#login')
    assert all(v in login.text_content() for v in ['CYBERNET\\julie','PC01\\julie','CYBERNET\\admin','Session 2 sur 2']),login.inner_text()
    account=login.locator('[name=identity-account]')
    account.select_option('account-1');login.get_by_text('Reprendre',exact=True).click()
    assert 'Sélectionnez la session' in login.inner_text()
    account.select_option('account-2');login.get_by_text('Reprendre',exact=True).click()
    assert 'Session active · CYBERNET\\julie' in login.inner_text()
    assert before==p.evaluate('test.state()')
    K=p.keyboard.press
    def loc(s):return p.locator(s).first
    def click(s):loc(s).click()
    def drag(h,dx,dy):
     v=h.bounding_box();x=v['x']+v['width']/2;y=v['y']+v['height']/2
     p.mouse.move(x,y);p.mouse.down();p.mouse.move(x+dx,y+dy,steps=2);p.mouse.up()
    def near(a,b):return all(abs(a[k]-b[k])<2 for k in a)
    def framecheck(f,native):
     bar=f.locator('[data-evo-bar]').first
     assert bar.is_visible()
     box=f.bounding_box
     v=box();drag(bar,17,8);assert box()['x']>v['x']+8,(v,box())
     for edge in ['nw','se','ne','sw','n','e','s','w']:
      old=box();drag(f.locator('[data-evo-edge='+edge+']').first,8 if 'w' in edge else -8,8 if 'n' in edge else -8)
      assert not near(old,box()),(edge,old,box())
     menu=bar.locator('[data-evo=menu]')
     old=box();menu.click();f.get_by_text('Déplacer',exact=True).first.click();K('ArrowRight');assert not near(old,box())
     K('Escape');assert near(old,box()) and f.is_visible()
     menu.focus();K('Alt+Space');K('ArrowDown');K('Enter');K('ArrowLeft');K('Enter')
     assert box()['width']<old['width']-5,(box(),old)
     old=box();bar.dblclick();assert box()['width']>old['width']
     v=box();assert min(v['x'],v['y'])>=-1 and v['y']+v['height']<=height+1 and v['x']+v['width']<=width+1,v
     bar.get_by_label('Restaurer',exact=True).click();assert near(old,box()),(old,box())
     return old
    for launch,ident in [('launch','console'),('launchLocal','local'),('launchNtfs','ntfs')]:
     click('#'+launch);f=loc('#launchers #'+ident+'[open]')
     old=framecheck(f,False)
     if ident=='ntfs':
      f.locator('#list tr').first.dblclick();f.locator('#list tr').first.click();f.locator('#props').click()
      for label in ('Sécurité','Partage','Partage avancé…','Autorisations…'):f.get_by_text(label,exact=True).last.click()
      for _ in range(3):K('Escape')
     if ident=='local':
      f.locator('#list tr').first.click();K('F5');assert f.locator('#list tr.sel').count()==1
      f.locator('#new').click();child=f.locator('dialog[open]').last
      field=child.locator('input').first;field.fill('Brouillon')
      K('Alt+Space');assert field.input_value()=='Brouillon' and f.locator('[data-evo-popup]').is_hidden()
      K('Escape');assert f.is_visible()
     f.get_by_label('Fermer la console').click();click('#'+launch)
     assert near(old,f.bounding_box()),(ident,old,f.bounding_box())
     f.get_by_label('Fermer la console').click()
    p.evaluate("document.getElementById('login').hidden=true;document.getElementById('desk').hidden=false")
    click('[data-c2=explorer]')
    app=loc('[data-hosted-window=explorer]');old=framecheck(app,True)
    app.get_by_label('Réduire').click();assert not app.is_visible()
    click('.c2win-hosted-task');assert near(old,app.bounding_box()),(old,app.bounding_box())
    app.get_by_label('Ancrer à gauche').click();assert app.bounding_box()['width']<width*.6
    app.get_by_label('Restaurer',exact=True).click()
    app.locator('[data-close]').first.click();click('[data-c2=explorer]');assert near(old,app.bounding_box())
    assert before==p.evaluate('test.state()'),'modification métier ou trace'
    p.evaluate('test.reset()')
    assert not p.locator('[data-evo-edge]').count()
    p.evaluate("document.getElementById('desk').hidden=true;document.getElementById('login').hidden=false")
    account.select_option(label=r'PC01\julie')
    login.locator('input').fill('0');login.get_by_text('Ouvrir la session',exact=True).click()
    assert r'Session active · PC01\julie' in login.inner_text(),login.inner_text()
    assert 'Session ouverte.' in login.inner_text()
    check=p.evaluate('test.state()')
    login.get_by_text('Reprendre',exact=True).click()
    assert p.evaluate('test.state()')==check
    login.get_by_text('Fermer la session',exact=True).click()
    assert 'Session fermée.' in login.inner_text(),login.inner_text()
    assert not errors,errors
    print(name,env,width,height,theme,'PASS',flush=True)
    p.close()
  b.close()
