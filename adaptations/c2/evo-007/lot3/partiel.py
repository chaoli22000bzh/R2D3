"""Refus partiel réel après perte du droit Administration et disparition de cible."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  p=b.new_page(viewport={'width':1366,'height':768},offline=True)
  errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
  p.set_default_timeout(3000)
  p.set_content(Path(sys.argv[1]).read_text(encoding='utf8').replace('start();\n</script>','start();window.lab={core,assembly,session};\n</script>'))
  L=p.locator('#ntfs');D=L.locator('dialog[open]').last
  def C(s):D.get_by_role('button',name=s,exact=True).click()
  def create(s):L.locator('#new').click();D.locator('input').fill(s);C('OK')
  def edit():L.locator('#props').click();C('Sécurité');C('Modifier…')
  def add():C('Ajouter…');D.locator('select').select_option('account-6');C('OK')
  create('Disparition');edit();add()
  p.evaluate("""lab.assembly.dispatch({type:'identity.command',commandVersion:1,targetId:'identity',id:'autre',expectedRevision:lab.core.getSnapshot().revision,
   params:{request:{type:'folder.delete',actorSessionId:lab.session.id,params:{folderId:'folder-4'}}}})""")
  assert not D.count() and L.locator('#props').is_disabled() and 'abandonnées' in L.locator('#msg').inner_text()
  create('Partiel');edit();D.locator('tbody tr').first.click();D.locator('[value="1"]').check();add();C('Appliquer')
  assert 'déjà appliquée' in D.inner_text()
  C('OK');entries=json.loads(p.locator('pre').text_content())
  assert len(entries)==6 and all('ntfs_insufficient_permission' in str(x) for x in entries[-2:])
  acl=p.evaluate("lab.core.exportState().folders.find(x=>x.name==='Partiel').acl")
  assert len(acl)==1 and acl[0]['level']=='read' and not errors,errors
  print(browser,'PASS suppression, refus partiel sans répétition');b.close()
