"""Parcours sur le fichier HTML livré sans instrumentation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os,json
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  p=b.new_page(viewport={'width':1366,'height':768},color_scheme='dark',offline=True)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
  p.set_default_timeout(3000)
  p.goto(Path(sys.argv[1]).resolve().as_uri())
  nt=p.locator('#ntfs');local=p.locator('#local');ad=p.locator('#console')
  nt.get_by_label('Fermer la console').click();p.click('#launch')
  ad.locator('#tools').get_by_role('button',name='Utilisateur',exact=True).click()
  d=ad.locator('dialog[open]').last
  d.locator('input').first.fill('liaison');d.locator('input').last.fill('Liaison AD')
  d.locator('.yes').click();ad.get_by_label('Fermer la console').click()
  p.click('#launchLocal');local.locator('#groups').click();local.get_by_text('Atelier',exact=True).dblclick()
  q=local.locator('dialog[open]').last
  q.locator('[data-add]').click();q.locator('[value=domain]').click()
  q.locator('[data-objects]').select_option(label='CYBERNET\\liaison')
  q.locator('.yes').click();q.locator('.yes').click()
  local.get_by_label('Fermer la console').click();p.click('#launchNtfs')
  D=nt.locator('dialog[open]').last
  def C(s):D.get_by_role('button',name=s,exact=True).click()
  def security():
   nt.locator('#list tr').first.click();nt.locator('#props').click();C('Sécurité')
  security();C('Modifier…');C('Ajouter…')
  D.locator('select').select_option('group-4');C('OK');D.locator('[value="2"]').check()
  assert D.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1')
  C('OK');C('OK')
  nt.get_by_label('Fermer la console').click();p.click('#resume')
  security();C('Droits effectifs')
  D.locator('select').select_option(label='CYBERNET\\liaison')
  assert 'Écriture' in D.inner_text()
  assert len(json.loads(p.locator('pre').text_content()))==3 and not errors,errors
  print(browser,'PASS AD → Atelier → NTFS → reprise → Écriture');b.close()
