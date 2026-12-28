"""Recette V29.4.2. Python 3.10+ avec Playwright. Arguments : racine du dépôt, parc CyberNet D3-01 1.0.2, chromium firefox."""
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
  assert p.locator('.parc-version').inner_text()=='V29.4.2'
  p.get_by_text('Sauvegardes',exact=True).first.click()
  p.locator('input[type=file]').last.set_input_files(park)
  p.get_by_text('Restaurer',exact=True).last.click()
  def btn(s):return p.get_by_role('button',name=s,exact=True).last
  def nav(n):p.locator('.parc-nav').get_by_text(n,exact=True).first.click()
  page.set_default_timeout(10000)
  page.wait_for_timeout(450)
  def check_total(selector, expected=None):
   total=p.locator(selector+' .r2-list-total').first
   total.scroll_into_view_if_needed()
   assert total.evaluate("""e=>{
    const t=e.previousElementSibling, r=e.getBoundingClientRect();
    return t.matches('.parc-scroll') && t.querySelector('table') &&
     r.top>=t.getBoundingClientRect().bottom-1 && r.width>=e.scrollWidth-1 &&
     e.parentElement.querySelectorAll('.r2-list-total').length===1
   }""")
   visible,all_rows=map(int,total.inner_text().split()[:3:2])
   assert visible==p.locator(selector+' tbody tr:visible:not(:has(td[colspan]))').count(),total.inner_text()
   if expected is not None:assert (visible,all_rows)==expected
   return all_rows
  nav('Parc')
  for theme in ['pure','dark']:
   p.locator('#demo-theme').select_option(theme)
   search=p.locator('.r2-search-box input').first
   search.fill('')
   parc='.parc-ui:has(.parc-inventory-table)'
   n=check_total(parc)
   assert n>1
   check_total(parc,(n,n))
   table23=p.locator('.parc-inventory-table')
   fields23=table23.locator('.r2-column-filters input')
   def column(label):return table23.get_by_label('Filtrer '+label,exact=True)
   for section in ['Ordinateurs','Matériels réseau','Imprimantes','Caméras IP','Écrans','Parc']:
    nav(section)
    assert not fields23.first.is_visible()
    full=check_total(parc)
    btn('Filtres par colonne').click()
    assert fields23.count()==table23.locator('th[scope=col]').count()-1
    assert fields23.first.is_visible()
    first=table23.locator('.parc-asset-link').first.inner_text()
    column('Nom').fill(first.lower())
    assert table23.locator('.parc-asset-link').first.inner_text()==first
    column('Nom').fill('zzzz-introuvable-023')
    check_total(parc,(0,full))
    btn('Effacer les filtres').click()
    check_total(parc,(full,full))
    if section=='Ordinateurs':
     column('Nom').press_sequentially('pc')
     assert column('Nom').input_value()=='pc'
     column('IPv4/CIDR').fill('192.168.10.20/')
     check_total(parc,(1,full))
     assert table23.locator('.parc-asset-link').first.inner_text()=='PC01'
     ram=table23.locator('td[data-column^="field:"]').all_text_contents()
     i=next(i for i,v in enumerate(ram) if v.strip())
     field=fields23.nth(8+i)
     field.fill(ram[i])
     check_total(parc,(1,full))
     field.fill('absent-023')
     check_total(parc,(0,full))
   column('Nom').fill('PC')
   names=table23.locator('.parc-asset-link')
   before=names.all_inner_texts()
   assert len(before)>1
   sort=table23.locator('th button').first
   sort.click()
   assert names.all_inner_texts()==before[::-1]
   sort.click()
   assert names.all_inner_texts()==before
   search.fill('192.168.10.20')
   check_total(parc,(1,n))
   btn('Masquer les filtres').click()
   assert fields23.first.is_hidden()
   search.fill('')
   assert names.all_inner_texts()==before
   p.locator('.r2-table-filters select').select_option('En service')
   assert all(v=='En service' for v in table23.locator('.parc-status').all_text_contents())
   btn('Effacer les filtres').click()
   check_total(parc,(n,n))
   assert search.input_value()=='' and not any(fields23.evaluate_all('fs=>fs.map(f=>f.value)'))
   print('PASS EVO-023',browser,theme,flush=True)
   p.locator(parc+' th button').first.click()
   check_total(parc,(n,n))
   assert p.locator(parc+' .r2-table-filters select').is_visible()
   search.fill('zzzz-introuvable-022')
   check_total(parc,(0,n))
   search.fill('192.168.10.20')
   check_total(parc,(1,n))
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
   tech='.d3-technicians'
   m=check_total(tech)
   check_total(tech,(m,m))
   p.locator('.d3-technicians input[type=search]').first.fill('riedones')
   assert p.locator('.d3-technicians tbody tr:visible').count()==1
   check_total(tech,(1,m))
   p.locator(tech+' th button').first.click()
   check_total(tech,(1,m))
   btn('Filtres par colonne').click()
   p.locator('.r294-filters input').nth(1).fill('Niveau 2')
   assert p.locator('.d3-technicians tbody tr:visible').count()==0
   check_total(tech,(0,m))
   btn('Effacer les filtres').click()
   check_total(tech,(m,m))
   assert p.locator('.d3-technicians tbody tr:visible').count()>1
   nav('Parc')
  p.locator('#demo-role').select_option('user-11')
  nav('Tickets')
  def action(label):
   return p.locator('.d3-treatment-button').filter(has_text=label).first
  def check(label,icon,kind):
   q=action(label)
   q.wait_for()
   for theme in ['pure','dark']:
    p.locator('#demo-theme').select_option(theme)
    q.scroll_into_view_if_needed()
    data=q.evaluate("""(b,kind)=>{
     const span=b.querySelector('span'),s=getComputedStyle(b),i=getComputedStyle(span);
     return [span.textContent,b.classList.contains('d3-treatment-'+kind),s.borderTopColor,i.color,s.backgroundColor,getComputedStyle(document.querySelector('.d3-ticket-heading button')).backgroundColor,s.color,i.display,span.offsetWidth]
    }""",kind)
    if icon=='Ⅱ':
     assert q.locator('span').evaluate("e=>getComputedStyle(e).borderInlineStartWidth==='3px' && getComputedStyle(e).borderInlineEndWidth==='3px'")
    assert data[0]==icon and data[1] and data[7]!='none' and data[8]>0
    if kind=='primary':assert data[4]==data[5] and data[3]==data[6]
    else:
     assert data[2]==data[3] and data[4]!=data[5]
     if kind!='neutral':assert data[2]=={'progress':'rgb(8, 145, 178)','warning':'rgb(217, 119, 6)','success':'rgb(22, 163, 74)','danger':'rgb(220, 38, 38)'}[kind]
  def open_status(status):
   rows=p.locator('.d3-table tbody tr').filter(has_text=status)
   (rows.filter(has_text='RIEDONES').first if rows.filter(has_text='RIEDONES').count() else rows.first).locator('.d3-title-link').click()
  open_status('Résolu')
  check('Clôturer','■','neutral');check('La panne persiste','↻','warning')
  btn('Retour aux tickets').click()
  open_status('En attente')
  check('Reprendre','▶','progress')
  btn('Retour aux tickets').click()
  open_status('Nouveau')
  check('M’attribuer','＋','primary')
  action('M’attribuer').click()
  check('Prendre en charge','▶','progress')
  action('Prendre en charge').click()
  check('Mettre en attente','Ⅱ','warning')
  check('Le problème est réglé','✓','success')
  check('Je ne peux pas régler','!','danger')
  action('Mettre en attente').click()
  p.locator('.d3-treatment-extra input').wait_for()
  btn('Annuler').click()
  assert not p.locator('.d3-treatment-extra input').count()
  assert not errors,errors
  print('PASS UI',browser)
  b.close()
