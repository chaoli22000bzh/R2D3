"""Parcours sur le banc livré, sans instrumentation."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  for scheme in ['dark','light']:
   p=b.new_page(viewport={'width':1366,'height':768},color_scheme=scheme,offline=True)
   errors=[]
   p.on('pageerror',lambda e:(print(e,e.stack,flush=True),errors.append(str(e))))
   p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
   p.set_default_timeout(3400)
   p.goto(Path(sys.argv[1]).resolve().as_uri())
   A=p.locator('article');a,c=A.nth(0),A.nth(1)
   def D(x):return x.locator('dialog[open]').last
   def C(x,k):x.locator('#'+k).first.click()
   def ok(x):D(x).locator('.ok').click()
   def row(x,s):return x.locator('#list').get_by_text(s,exact=True)
   def create(x,kind,name):
    C(x,kind);D(x).locator('input').fill(name);ok(x)
   def tree(x,s):x.locator('#tree button').filter(has_text=s).first.click()
   K=p.keyboard.press
   assert c.locator('#ntfs').evaluate("e=>e.classList.contains('dark')")==(scheme=='dark')
   assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
   row(a,'Comptabilite').click();C(a,'props')
   def button(s):D(a).get_by_role('button',name=s,exact=True).click()
   button('Sécurité');assert 'DL_Comptabilite' in D(a).inner_text()
   button('Partage');button('Partage avancé…');button('Autorisations…')
   D(a).locator('tbody tr').first.click();D(a).locator('[value="1"]').check()
   button('OK');button('Appliquer');assert c.locator('#file').is_disabled()
   button('OK');button('OK');a.get_by_label('Fermer la console').click()
   row(c,'Budget.txt').dblclick();assert not D(c).locator('textarea').is_editable();K('Escape')
   p.click('#reset')
   row(a,'Comptabilite').dblclick();row(c,'Budget.txt').dblclick();D(c).locator('textarea').fill('Perdu')
   row(a,'Budget.txt').dblclick()
   D(a).locator('textarea').fill('Version serveur');ok(a)
   assert not D(c).count() and 'abandonnées' in c.locator('#msg').inner_text()
   row(c,'Budget.txt').dblclick();assert D(c).locator('textarea').input_value()=='Version serveur'
   D(c).locator('textarea').fill('Version Julie');ok(c)
   create(c,'folder','Essai');row(a,'Essai').dblclick();row(c,'Essai').click();K('F2')
   D(c).locator('input').fill('Essai2');ok(c);assert 'Essai2' in a.locator('#path').inner_text()
   row(c,'Essai2').click();K('F5');assert c.locator('#list .sel').count()==1
   K('Delete');assert 'Essai2' in D(c).inner_text();ok(c)
   assert 'indisponible' in a.locator('#path').inner_text().lower() or a.locator('#file').is_disabled()
   create(c,'file','Essai.txt');row(c,'Essai.txt').click();K('F2');D(c).locator('input').fill('Essai2.txt');ok(c)
   row(c,'Essai2.txt').click();K('Delete');ok(c);assert not row(c,'Essai2.txt').count()
   C(c,'auth');D(c).locator('select').select_option('account-1');D(c).locator('input').fill('729834');ok(c)
   assert 'credential_rejected' in c.locator('#where').inner_text() and not c.locator('#list tr').count()
   C(c,'auth');D(c).locator('input').fill('0');ok(c);assert row(c,'Budget.txt').count()
   tree(c,'Dossiers locaux');row(c,'Travail').dblclick();create(c,'file','Notes.txt')
   row(c,'Notes.txt').click();K('Enter');D(c).locator('textarea').fill('Local');ok(c)
   tree(c,'Système');create(c,'file','Fichier.txt');assert row(c,'Fichier.txt').count()
   C(c,'usb');D(c).locator('select').first.select_option('key1');ok(c);assert row(c,'Consignes.txt').count()
   create(c,'file','Clé.txt')
   p.click('#plus');z=A.nth(2);tree(z,'CyberNet');C(z,'usb');ok(z)
   assert not c.locator('#list tr').count() and c.locator('#file').is_disabled()
   C(a,'usb');D(a).locator('select').first.select_option('key1');ok(a);assert row(a,'Clé.txt').count()
   tree(z,'(S:)');row(z,'Budget.txt').dblclick();z.locator('.logout').click()
   assert not D(z).count() and not c.locator('#list tr').count() and not z.locator('#list tr').count()
   c.locator('.logout').click();assert row(z,'Budget.txt').count()
   assert '729834' not in p.locator('pre').text_content()
   p.click('#resume');row(c,'Budget.txt').dblclick()
   assert D(c).locator('textarea').input_value()=='Version Julie';K('Escape')
   tree(a,'CyberNet');assert row(a,'Clé.txt').count()
   tree(c,'Système');assert row(c,'Fichier.txt').count()
   assert not errors,errors
   print(browser,scheme,'PASS',flush=True);p.close()
  b.close()
