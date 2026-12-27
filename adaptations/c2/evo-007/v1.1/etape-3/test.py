"""Recette du fichier autonome non instrumenté. Exécuter avec Playwright Python."""
from pathlib import Path
import sys,os,json
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 for name in sys.argv[2:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  for width,height in [(1024,600),(1366,768)]:
   for theme in ['light','dark']:
    p=b.new_page(viewport=dict(width=width,height=height),color_scheme=theme,offline=True)
    p.set_default_timeout(3000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    p.goto(Path(sys.argv[1]).resolve().as_uri())
    def el(s):return p.locator(s).first
    def click(s):el(s).click()
    def trace():return json.loads(el('pre').text_content())
    def active():return el('.evo-user').inner_text()
    def fit():
     t=el('.c2win-taskbar').bounding_box()
     assert abs(t['y']+t['height']-height)<10,t
     assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    change='.evo-actions button';close='.evo-actions button:last-child'
    explorer='.c2win-icons [data-c2=explorer]'
    assert active()=='CYBERNET\\admin'
    fit();click(explorer)
    win=el('[data-hosted-window=explorer]')
    assert win.locator('header [data-evo=menu]').count()==1
    win.get_by_label('Agrandir',exact=True).click()
    click(change);el('#account').select_option('account-2');el('#secret').fill('0123')
    p.keyboard.press('Escape')
    assert el('#secret').input_value()=='' and win.is_visible()
    click(close);assert 'admin' in el('#confirm').inner_text()
    p.keyboard.press('Escape');assert win.is_visible() and not trace()
    win.get_by_label('Réduire').click();click('.c2win-hosted-task')
    assert win.is_visible() and win.get_by_label('Restaurer',exact=True).is_visible()
    click('#theme');fit();click('#theme')
    win.get_by_label('Réduire').click()
    click('.c2win-icons [data-app=network-command]')
    assert p.locator('.c2win-hosted-task').count()==2
    click('.c2win-hosted-task');assert win.is_visible()
    assert p.locator('[data-hosted-window]').count()==2
    for uid,label in [('account-2','CYBERNET'),('account-6','SRV-FICHIERS')]:
     click(change);el('#account').select_option(uid);el('#secret').fill('0');click('#submit')
     assert active()==label+'\\julie' and not win.count() and not el('.evo-switch').is_visible()
    assert len(trace())==2 and not p.locator('[data-hosted-window]').count()
    click(change);el('#account').select_option('account-1');click('#submit')
    assert active()=='CYBERNET\\admin' and len(trace())==2
    click(explorer);assert win.get_by_label('Restaurer',exact=True).is_visible()
    click(close);click('#yes')
    assert not win.count() and not el('.c2win').count() and el('#sessions').is_visible()
    assert len(trace())==3
    el('#sessions').select_option(index=1);click('#resume');assert 'julie' in active()
    for mode in ['fixed','remote']:
     el('#mode').select_option(mode);fit();assert active()=='CYBERNET\\julie'
     assert not el('.evo-actions').count() and not el('#account').count()
     click(explorer);assert el('#usb').is_disabled()==(mode=='remote')
     assert el('#physical').is_visible()==(mode=='remote')
    el('#mode').select_option('client')
    assert el('#sessions').locator('option').count()==3 and not el(change).count()
    el('#sessions').select_option(index=2);click('#resume')
    assert el(change).is_visible() and active()=='CYBERNET\\julie'
    assert len(trace())==3 and not errors,errors
    print(name,width,theme,'PASS',flush=True)
    p.close()
  b.close()
