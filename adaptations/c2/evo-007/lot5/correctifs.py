"""C1 et C2, HTML livré sans instrumentation, deux fenêtres sur PC01."""
from pathlib import Path
import sys,os
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  for scheme in ['light','dark']:
   p=b.new_page(viewport={'width':1366,'height':768},color_scheme=scheme,offline=True)
   p.set_default_timeout(5000)
   errors=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
   p.goto(Path(sys.argv[1]).resolve().as_uri())
   a,c=p.locator('article').nth(0),p.locator('article').nth(1)
   usb=c.locator('#usb');d=c.locator('dialog[open]');key=d.locator('select').first;ok=d.locator('.ok')
   def local():c.locator('#tree button').filter(has_text='Dossiers locaux').click()
   def reserve():
    assert 'vierge disponible' in key.locator('option:checked').inner_text() and ok.is_enabled()
    return key.input_value()
   def mounted(i):
    assert key.input_value()==i and ok.inner_text()=='Éjecter' and ok.is_enabled()
    assert 'Aucun port libre' not in d.inner_text()
   local();usb.click();first=reserve()
   assert first!='key1' and key.locator('option').count()==2
   ok.click();local();usb.click();mounted(first)
   assert key.locator('option').count()==3
   p.keyboard.press('Escape')
   a.locator('#usb').click();other=a.locator('dialog[open] select').first
   assert other.input_value()!=first and 'vierge' in other.locator('option:checked').inner_text()
   p.keyboard.press('Escape')
   p.click('#resume');local();usb.click();mounted(first);p.keyboard.press('Escape')
   a.locator('.bar select').select_option('asset-pc01')
   before=p.locator('pre').text_content()
   a.locator('.remote').check()
   assert a.locator('#usb').is_disabled() and a.locator('#physical').is_visible()
   assert 'sur place' in a.locator('#physical').inner_text()
   assert a.locator('#list').get_by_text('Budget.txt').count()==1
   a.locator('#tree button').filter(has_text='Clé USB 1').click()
   assert 'Clé USB 1' in a.locator('#path').inner_text()
   assert p.locator('pre').text_content()==before
   usb.click();mounted(first);ok.click()
   assert a.locator('#usb').is_disabled() and a.locator('#file').is_disabled()
   usb.click();assert reserve()!=first
   p.keyboard.press('Escape');a.locator('.remote').uncheck()
   assert a.locator('#usb').is_enabled() and not a.locator('#physical').is_visible()
   assert not errors,errors
   print(browser,scheme,'PASS C1 et C2',flush=True);p.close()
  b.close()
