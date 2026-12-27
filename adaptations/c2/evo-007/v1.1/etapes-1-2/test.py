"""Recette sans serveur. Le second parcours utilise une injection en mémoire pour la concurrence."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys,os,json
html=Path(sys.argv[1]).resolve()
with sync_playwright() as pw:
 for name in sys.argv[2:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  for width,height in [(1366,768),(1024,600)]:
   for theme in ['light','dark']:
    p=b.new_page(viewport={'width':width,'height':height},color_scheme=theme,offline=True)
    p.set_default_timeout(3400)
    errors=[]
    p.on('pageerror',lambda e:(print(str(e),e.stack,flush=True),errors.append(str(e))))
    p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    p.goto(html.as_uri())
    K=p.keyboard.press
    def loc(s):return p.locator(s).first
    def click(s):loc(s).click()
    def trace():return json.loads(p.locator('pre').first.text_content())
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
     bar.get_by_label('Restaurer',exact=True).click();assert near(old,box()),(old,box())
     return old
    assert 'CYBERNET\\admin' in loc('#login #active').inner_text()
    for launch,ident in [('launch','console'),('launchLocal','local'),('launchNtfs','ntfs')]:
     click('#'+launch);f=loc('#launchers #'+ident+'[open]')
     old=framecheck(f,False)
     if ident=='local':
      f.locator('#list tr').first.click();K('F5');assert f.locator('#list tr.sel').count()==1
      f.locator('#new').click();child=f.locator('dialog[open]').last
      field=child.locator('input').first;field.fill('Brouillon')
      K('Alt+Space');assert field.input_value()=='Brouillon' and f.locator('[data-evo-popup]').is_hidden()
      K('Escape');assert f.is_visible()
     f.get_by_label('Fermer la console').click();click('#'+launch)
     assert near(old,f.bounding_box()),(ident,old,f.bounding_box())
     f.get_by_label('Fermer la console').click()
    click('#desktop');click('[data-c2=explorer]')
    app=loc('[data-hosted-window=explorer]');old=framecheck(app,True)
    app.get_by_label('Réduire').click();assert not app.is_visible()
    click('.c2win-hosted-task');assert near(old,app.bounding_box()),(old,app.bounding_box())
    app.get_by_label('Ancrer à gauche').click();assert app.bounding_box()['width']<width*.6
    app.get_by_label('Restaurer',exact=True).click()
    app.locator('[data-close]').first.click();click('[data-c2=explorer]');assert near(old,app.bounding_box())
    click('#return');assert not trace()
    account=loc('#login #account');sessions=loc('#login #sessions');secret=loc('#login #secret')
    assert all(any(v in label for label in account.locator('option').all_text_contents()) for v in ['CYBERNET\\julie','SRV-FICHIERS\\julie','SRV-FICHIERS\\Administrateur'])
    account.select_option('account-2');assert 'admin' in loc('#active').inner_text()
    secret.fill('72983');click('#submit');assert 'incorrect' in loc('#msg').inner_text() and secret.input_value()=='' and '72983' not in str(trace())
    secret.fill('0');click('#submit');assert 'CYBERNET\\julie' in loc('#active').inner_text()
    account.select_option('account-6');secret.fill('0');click('#submit');assert 'SRV-FICHIERS\\julie' in loc('#active').inner_text()
    n=len(trace());account.select_option('account-2');assert secret.is_disabled();click('#submit')
    assert len(trace())==n and 'CYBERNET\\julie' in loc('#active').inner_text()
    click('#close');K('Escape');assert len(trace())==n
    click('#close');click('#yes');assert len(trace())==n+1 and 'Aucune' in loc('#active').inner_text()
    click('#legacy');assert not trace() and 'Aucune' in loc('#active').inner_text()
    account.select_option('account-2');click('#submit');assert not trace()
    opts=sessions.locator('option').all_text_contents()
    assert len(opts)==4 and 'sur 2' in opts[2] and opts[2]!=opts[3],opts
    sessions.select_option(index=3);click('#resume');assert '2 sur 2' in loc('#active').inner_text() and not trace()
    click('#close');click('#yes');assert sessions.locator('option').count()==3 and len(trace())==1
    assert not errors,errors
    print(name,width,theme,'PASS fenêtres et sessions',flush=True)
    p.close()
  b.close()
