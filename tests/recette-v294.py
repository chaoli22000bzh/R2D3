"""Recette V29.4.1. Python 3.10+ avec Playwright. Arguments : racine du dépôt, parc CyberNet D3-01 1.0.2, chromium firefox."""
from pathlib import Path
import os, sys, mimetypes, time
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(sys.argv[1]).resolve()
park = Path(sys.argv[2]).resolve()
assert park.is_file() and (root / "index.html").is_file()

def route(r):
    url = urlparse(r.request.url)
    f = (root / (url.path.lstrip("/") or "index.html")).resolve()
    if url.hostname != "recette.invalid" or not f.is_relative_to(root) or not f.is_file():
        return r.abort()
    mime = "text/javascript" if f.suffix in (".mjs", ".js") else mimetypes.guess_type(str(f))[0]
    r.fulfill(body=f.read_bytes(), content_type=mime or "application/octet-stream")

import json
with sync_playwright() as pw:
 for browser in sys.argv[3:]:
  opts={'executable_path':os.environ['CHROME_BIN']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,browser).launch(**opts)
  page=b.new_page(viewport={'width':1024,'height':600})
  page.route('**/*',route)
  page.set_default_timeout(12000)
  errors=[]
  page.on("pageerror",lambda e: errors.append(str(e)))
  page.goto('https://recette.invalid/');page.wait_for_function("document.getElementById('startup-status').hidden")
  p=page
  assert p.locator('.parc-version').inner_text()=='V29.4.1'
  p.get_by_text('Sauvegardes',exact=True).first.click()
  p.locator('input[type=file]').last.set_input_files(park)
  p.get_by_text('Restaurer',exact=True).last.click()
  def btn(s):return p.get_by_role('button',name=s,exact=True).last
  def nav(n):p.locator('.parc-nav').get_by_text(n,exact=True).first.click()
  page.set_default_timeout(10000)
  page.wait_for_timeout(450)
  nav('Parc')
  for theme in ['pure','dark']:
   p.locator('#demo-theme').select_option(theme)
   search=p.locator('.r2-search-box input').first
   search.fill('192.168.10.20')
   p.locator('.parc-asset-link').filter(has_text='PC01').first.click()
   info=p.locator('.r294-network').first.inner_text()
   for value in ['192.168.10.20','255.255.255.0','192.168.10.53','192.168.10.1','Wi-Fi','Ethernet']:assert value in info
   assert p.locator('.r294-network').first.evaluate('e=>e.scrollWidth<=e.clientWidth')
   table=p.locator('.parc-ports').first
   assert table.locator('th').all_text_contents()==['Port',"Type d'interface",'État'],table.inner_text()
   assert table.locator('.r2-port-link').all_text_contents()==['LAN1','WIFI1','USB01','HDMI1']
   assert table.evaluate('t=>Array.from(t.rows).every(r=>r.cells.length===3)')
   table.locator('.r2-port-link').first.click()
   nav('Parc')
   search.fill('RTR-DHCP')
   p.locator('.parc-asset-link').filter(has_text='RTR-DHCP').first.click()
   assert table.locator('th').all_text_contents()==['Port',"Type d'interface",'Adresse MAC','IPv4/CIDR','État']
   assert table.evaluate('t=>Array.from(t.rows).every(r=>r.cells.length===5)')
   nav('Parc')
   for term in ['D0-43-1E-BC-98-32','D0431EBC9832','D0-43-1E-41-5E-5B','REN-25-0001']:
    search.fill(term)
    assert p.locator('.parc-asset-link').first.inner_text()=='PC01'
   assert p.locator('.parc-asset-link').first.inner_text()=='PC01'
   search.fill('DC01')
   p.locator('.parc-asset-link').filter(has_text='DC01').first.click()
   btn('Administration').click()
   p.wait_for_timeout(300)
   rows=p.locator('.r2-admin-content [data-server-role]')
   print(browser,theme,rows.count(),rows.first.evaluate('e=>[getComputedStyle(e).display,e.clientWidth,e.scrollWidth]'),flush=True)
   assert rows.count()==8 and rows.evaluate_all("rs=>rs.every(e=>getComputedStyle(e).display=='grid'&&e.scrollWidth<=e.clientWidth+1)")
   assert p.locator('.device-tabs').first.evaluate("e=>getComputedStyle(e).backgroundColor")!='rgb(255, 255, 255)'
   btn('Administrer Services de domaine AD DS').click()
   p.locator('[name=credential-revision]').first.fill('888')
   btn('Ouvrir la session').click()
   message=p.locator('.r294-session').first.inner_text()
   print(message,flush=True)
   assert 'Code fictif incorrect' in message
   btn('Fermer l’administration').click()
   nav('Techniciens')
   p.locator('.d3-technicians input[type=search]').first.fill('riedones')
   assert p.locator('.d3-technicians tbody tr:visible').count()==1
   btn('Filtres par colonne').click()
   p.locator('.r294-filters input').nth(1).fill('Niveau 2')
   assert p.locator('.d3-technicians tbody tr:visible').count()==0
   btn('Effacer les filtres').click()
   assert p.locator('.d3-technicians tbody tr:visible').count()>1
   nav('Parc')
  assert not errors,errors
  print('PASS UI',browser)
  b.close()
