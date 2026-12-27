"""Parcours autonomes hors connexion."""
import sys,os,json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
 for name in sys.argv[2:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  for width,height in [(1024,600),(1366,768)]:
   for theme in ['light','dark']:
    p=b.new_page(viewport=dict(width=width,height=height),color_scheme=theme,offline=True)
    p.set_default_timeout(3200);errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
    p.goto(Path(sys.argv[1]).resolve().as_uri())
    K=p.keyboard.press
    def el(s):return p.locator(s).first
    def click(s):el(s).click()
    def trace():return json.loads(el('pre').text_content())
    def pick(s,text):
     f=el(s);o=f.locator('option').filter(has_text=text).first
     f.select_option(o.get_attribute('value'))
    def check(n,letter,kind):
     t=trace()
     assert len(t)==n,t
     entry=t[-1]
     assert entry['outcome']['status']=='reussie',entry
     assert any(x['type']==kind and (x.get('apres') or x['avant'])['letter']==letter for x in entry['r2']['rows']),entry
    def select(i):p.locator('#rows tr').nth(i).click()
    assert el('#editRule').is_disabled() and el('#deleteRule').is_disabled()
    pick('#observed','CYBERNET\\julie')
    assert 'S:' in el('#actual').inner_text()
    select(0);K('ArrowDown');K('ArrowUp');K('F5');K('Enter')
    el('#letter').select_option('T');K('Escape');assert not trace()
    click('#editRule');el('#letter').select_option('T');click('#save')
    check(1,'T','regle_lecteur')
    assert 'S:' in el('#actual').inner_text() and 'T:' in el('#rows').inner_text()
    click('#client6');pick('#sessions','CYBERNET\\julie');click('#resume')
    assert 'S:' in el('#drives').inner_text() and len(trace())==1
    click('#close');click('#yes')
    el('#account').select_option('account-2');el('#secret').fill('0');click('#submit')
    assert 'T:' in el('#drives').inner_text()
    check(3,'T','montage')
    K('Escape');pick('#observed','CYBERNET\\julie');assert 'T:' in el('#actual').inner_text()
    click('#newRule');el('#who').select_option('account-2');el('#share').select_option('share-1')
    el('#letter').select_option('T')
    assert el('#save').is_disabled() and 'Conflit' in el('#feedback').inner_text()
    el('#letter').select_option('C')
    assert 'local ou USB' in el('#feedback').inner_text()
    pick('#who','PC01\\julie');assert 'session locale' in el('#feedback').inner_text()
    el('#letter').select_option('P');click('#save')
    check(4,'P','regle_lecteur')
    assert 'PC01\\julie' in el('#rows').inner_text()
    click('#restore');assert len(trace())==4 and p.locator('#rows tr').count()==3
    select(2);click('#deleteRule')
    assert all(t in el('#summary').inner_text() for t in ['P:','PC01\\julie','SRV-FICHIERS\\Comptabilite'])
    click('#cancel');assert len(trace())==4
    click('#deleteRule');click('#save')
    check(5,'P','regle_lecteur')
    assert el('#editRule').is_disabled() and p.locator('#rows tr').count()==2
    click('#restore');assert p.locator('#rows tr').count()==2
    pick('#observed','CYBERNET\\julie');assert 'T:' in el('#actual').inner_text()
    el('#mode').select_option('local');assert el('#newRule').is_disabled()
    el('#mode').select_option('remote');assert el('#observed').is_disabled() and el('#client6').is_disabled()
    assert el('#observed').locator('option').count()==2 and len(trace())==5
    assert not errors,errors
    print(name,width,theme,'PASS',flush=True)
    p.close()
  b.close()
