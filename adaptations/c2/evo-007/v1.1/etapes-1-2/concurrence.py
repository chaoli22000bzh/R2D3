"""Conflits sans notification, perte de session, purge. Instrumentation en mémoire uniquement."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os
src=Path(sys.argv[1]).read_text(encoding="utf-8")
hook="""
window.lab={
 add:id=>core.command({type:'session.open',params:{machineId:assetId,accountId:id,credentialRevision:0}}).success,
 forget:()=>core.command({type:'session.close',actorSessionId:current.id,params:{sessionId:current.id}}).success,
 count:()=>ia(assembly,'session.list',{machineId:assetId}).items.filter(s=>s.active).length,
 size:()=>caches.get(assembly)?.memory.size||0,
 notify
}
"""
with sync_playwright() as pw:
 for name in sys.argv[2:] or ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if name=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(pw,name).launch(**opts)
  p=b.new_page(offline=True)
  p.set_default_timeout(4500)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_content(src.replace('start()\n</script>', 'start()\n'+hook+'</script>'))
  ev=p.evaluate
  def el(s):return p.locator(s).first
  def click(s):el(s).click()
  click('#launchLocal')
  win=el('#launchers #local[open]')
  win.locator('[data-evo=max]').click()
  p.set_viewport_size({'width':800,'height':520})
  assert abs(win.bounding_box()['width']-800)<2
  win.get_by_label('Fermer la console').click()
  assert ev('lab.size()')==1
  el('#login #account').select_option('account-2')
  el('#login #secret').fill('0')
  assert ev("lab.add('account-2')")
  click('#login #submit')
  assert ev('lab.count()')==2 and 'admin' in el('#active').inner_text()
  assert 'existe déjà' in el('#msg').inner_text()
  click('#login #close')
  assert ev("lab.add('account-6')")
  click('#yes')
  assert ev('lab.count()')==3 and 'annulée' in el('#msg').inner_text()
  assert ev('lab.forget()')
  ev('lab.notify()')
  assert ev('lab.size()')==0 and el('#login #close').is_disabled()
  assert 'Aucune' in el('#active').inner_text() and el('#launchLocal').count()==0
  click('#reset');click('#launchLocal');win.get_by_label('Fermer la console').click()
  assert ev('lab.size()')==1
  click('#reset');assert ev('lab.size()')==0
  assert not errors,errors
  print(name,'PASS concurrence, perte de session et purge')
  b.close()
