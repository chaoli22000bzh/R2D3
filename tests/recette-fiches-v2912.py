from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json,sys
from urllib.parse import urlparse
# python tests/recette-fiches-v2912.py firefox /chemin/CyberNet-1.0.6.json
# Le parc reste sur la machine. Les modifications ont lieu dans le contexte jetable Playwright.
root=Path(__file__).resolve().parents[1]
browser=sys.argv[1]
def route(r):
 u=urlparse(r.request.url)
 f=(root / (u.path.lstrip('/') or 'index.html')).resolve()
 if u.hostname!='local.test' or not f.is_relative_to(root):return r.abort()
 if not f.is_file():print('missing',u.path);return r.abort()
 r.fulfill(path=f)
with sync_playwright() as pw:
 br=getattr(pw,browser).launch(**({'executable_path':os.environ['CHROME_BIN']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}))
 c=br.new_context(viewport={'width':1160,'height':820});c.route('**/*',route)
 b=c.new_page();b.set_default_timeout(15000)
 errs=[];b.on('pageerror',lambda e:(errs.append(str(e)),print('ERROR',e.stack[:360])))
 b.on('console',lambda m:print(m.text[:210]) if m.type=='error' else None)
 b.goto('https://local.test/')
 def click(t):b.get_by_text(t,exact=True).first.click()
 def nav(t):b.locator('.parc-nav').get_by_text(t,exact=True).first.click()
 def shot(t):
  b.wait_for_timeout(180)
  print(t,b.evaluate('[document.body.scrollWidth,window.scrollY]'))
 nav('Sauvegardes')
 b.locator('input[type=file]').first.set_input_files(dict(name='test.json',mimeType='application/json',buffer=Path(sys.argv[2]).read_bytes()))
 click('Restaurer');b.wait_for_timeout(550);nav('Parc')
 def asset(t):b.get_by_role('link',name=t,exact=True).first.click();b.locator('.v12-layout').wait_for()
 b.select_option('#demo-theme','dark')
 asset('DC01');shot('dc')
 assert '192.168.10.23' in b.locator('.r294-network').inner_text()
 b.get_by_role('button',name='Détails WIFI1').click()
 assert '14-02-EC-61-AA-52' in b.locator('.r294-network').inner_text()
 b.get_by_role('button',name='Détails LAN1').click()
 click('Modifier');b.locator('.v12-editor input[aria-label=Nom]').fill('essai');b.locator('.parc-detail + .parc-actions').get_by_text('Annuler').click()
 assert 'DC01' in b.locator('.r2-detail-header').inner_text()
 b.locator('.r2-detail-header').get_by_text('Administration',exact=True).click()
 shot('admin')
 b.locator('[data-server-role="ad-ds"] button').first.click();shot('ad')
 b.locator('[name=credential-revision]').fill('0');click('Ouvrir la session');shot('opened');assert 'Session active' in b.locator('.v12-session').inner_text()
 click('Gérer les sessions');click('Gérer les sessions')
 b.get_by_role('button',name='Fermer l’administration',exact=True).click()
 click('Retour au parc');asset('PC01');b.locator('.r2-detail-header').get_by_text('Administration',exact=True).click();shot('pc')
 assert b.locator('.c2win-desktop').is_visible();shot('desktop')
 b.get_by_role('button',name='Fermer l’administration',exact=True).click()
 nav('Écrans');asset('ECRAN30')
 def picker():
  click('Ajouter un utilisateur')
  return b.locator('.v12-picker input[type=search]')
 def check(q,name):
  q.fill(name)
  assert b.locator('.v12-results label').count()==1
  b.locator('.v12-results input').check()
 def count(n):assert b.locator('.v12-assigned .v12-person').count()==n
 def save():b.locator('.parc-detail + .parc-actions').get_by_text('Enregistrer',exact=True).click()
 def undo():b.locator('.parc-detail + .parc-actions').get_by_text('Annuler',exact=True).click()
 q=picker();shot('picker');check(q,'emilie');q.fill('direction')
 assert b.locator('.v12-results input:checked').count()==1
 check(q,'maryam');shot('many');b.keyboard.press('Escape');count(0)
 q=picker();check(q,'masson');check(q,'ali maryam');click('Ajouter');count(2);undo();count(0)
 q=picker();check(q,'masson');check(q,'maryam');click('Ajouter');save();count(2)
 assert b.locator('.v12-assigned img').count()==2
 shot('saved');click('Retour au parc');asset('ECRAN30');count(2)
 b.select_option('#demo-theme','pure')
 q=picker();q.fill('logistique');shot('service');b.locator('.v12-picker').get_by_text('Annuler',exact=True).click()
 count(2)
 click('Modifier')
 b.get_by_role('button',name='Dissocier Maryam ALI').click();count(1)
 b.locator('.v12-editor select[aria-label=Statut]').select_option(label='En service')
 b.locator('.parc-detail + .parc-actions').get_by_text('Enregistrer',exact=True).click()
 shot('after')
 nav('Utilisateurs');shot('dir');click('MASSON Émilie');shot('emilie')
 assert 'ECRAN30' in b.locator('.v12-userbody').inner_text()
 assert 'PORTABLE08' in b.locator('.v12-userbody').inner_text()
 click('Modifier');shot('useredit')
 b.locator('.users-form input[aria-label=Mobile]').fill('0600000000')
 b.locator('.users-form').get_by_text('Enregistrer',exact=True).click()
 assert '0600000000' in b.locator('.v12-userbody').inner_text()
 click('Ouvrir ECRAN30')
 b.select_option('#demo-theme','pure');shot('light')
 for name in 'PC01 PORTABLE08 TOUT-EN-UN01 MOBILE01 TABLETTE01 SRV-DHCP SRV-DNS RTR-DHCP SW-L3 SW-L2 AP01 SW-SMB MFC01 IMP-MONO01 IMP-COULEUR01 CAM01 ECRAN30 ECRAN34 ECRAN31 VIDEO01 VIDEO02'.split():
  nav('Parc');asset(name)
  assert b.locator('.v12-side').is_visible()
  assert b.evaluate('document.body.scrollWidth <= innerWidth'),name
  print('PASS',name)
 assert not errs,errs
 print('PASS');br.close()
