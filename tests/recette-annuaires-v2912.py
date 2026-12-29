from playwright.sync_api import sync_playwright
from pathlib import Path
import os,json,sys
from urllib.parse import urlparse
# python tests/recette-annuaires-v2912.py firefox /chemin/CyberNet-1.0.6.json
# Le parc reste sur la machine. Les modifications ont lieu dans le contexte jetable Playwright.
root=Path(os.environ.get("TEST_ROOT",Path(__file__).resolve().parents[1])).resolve()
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
 b=c.new_page();b.set_default_timeout(12000)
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
 cards=b.locator('.v12-overview button')
 def check_cards(target,n):
  assert cards.count()==n
  for i in range(n):
   card=cards.nth(i);card.click()
   assert card.get_attribute("aria-pressed")=="true"
   assert target.count()==int(card.locator("strong").inner_text()),card.inner_text()
  cards.first.click()
  for width in [390,1160,1820]:
   b.set_viewport_size(dict(width=width,height=820))
   assert b.evaluate("document.body.scrollWidth<=innerWidth+1")
   assert cards.evaluate_all("a=>a.every(x=>x.scrollWidth<=x.clientWidth+1)")
  b.set_viewport_size(dict(width=1160,height=820))
 for theme in ['pure','dark']:
  b.select_option('#demo-theme',theme)
  nav('Parc')
  assets=b.locator('a.parc-asset-link')
  check_cards(assets,6)
  cards.last.click()
  b.locator('.r2-table-filters select').select_option(label="En stock")
  assert set(assets.all_inner_texts())=={'ECRAN30','ECRAN31','ECRAN32','ECRAN33','ECRAN34'}
  click('Effacer les filtres')
  assert assets.count()==int(cards.first.locator('strong').inner_text())
  nav('Utilisateurs')
  rows=b.locator('.v12-grid tbody tr[data-user-id]')
  rows.first.wait_for();check_cards(rows,5)
  print(theme,rows.count(),rows.first.inner_text(),b.evaluate('[document.body.scrollWidth,document.querySelector(".v12-grid").offsetWidth]'))
  assert rows.count()==50
  click('Filtres par colonne')
  b.get_by_label('Filtrer Nom et prénom',exact=True).fill('emilie')
  assert rows.count()==1
  click('MASSON Émilie');assert not cards.first.is_visible();click('Retour aux utilisateurs')
  click('Effacer les filtres')
  assert rows.count()==50
  click('Nom et prénom')
  assert b.locator('th[aria-sort=descending]').count()==1
  nav('Techniciens');rows.first.wait_for();check_cards(rows,5)
  assert b.evaluate("document.body.scrollWidth<=innerWidth")
  click('Filtres par colonne')
  b.get_by_label('Filtrer Niveau',exact=True).select_option('N2')
  assert rows.count() and all('N2' in v for v in rows.all_inner_texts())
  b.get_by_label('Filtrer Disponibilité',exact=True).select_option('Disponible')
  assert rows.count() and all('Disponible' in v and 'N2' in v for v in rows.all_inner_texts())
  click('Effacer les filtres')
  rows.first.locator('button').click();click('Retour aux utilisateurs')
  nav('Techniciens');b.locator('.v12-grid a').first.click()
  b.locator('.d3-assignee-scope').wait_for()
  assert 'COLIN' in b.locator('.d3-assignee-scope').inner_text()
  nav('Techniciens');click('Voir le ticket 92')
  click('Retour aux tickets')
  assert not errs
  print('PASS',browser,theme)
