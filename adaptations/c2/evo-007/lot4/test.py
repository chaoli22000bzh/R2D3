"""Recette ciblée. Argument : HTML produit par construire.py. Python Playwright."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys,json
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  for scheme in ['dark','light']:
   p=b.new_page(viewport={'width':1366,'height':768},color_scheme=scheme,offline=True)
   errors=[]
   p.on('pageerror',lambda e:errors.append(str(e)))
   p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
   p.set_default_timeout(2200)
   # Instruments de test réservés à cette page en mémoire.
   html=Path(sys.argv[1]).read_text(encoding='utf8')
   hook="""start();window.lab={assembly,notify,get core(){return core},get session(){return session},
    inject(before){
     const orig=assembly.dispatch;
     assembly.dispatch=cmd=>{
      assembly.dispatch=orig;
      const add=()=>orig({id:'other',type:'identity.command',commandVersion:1,targetId:'identity',expectedRevision:revision(),
       params:{request:{actorSessionId:session.id,type:'share.setPermission',params:{shareId:'share-1',principalId:'account-5',level:'read',inheritable:true}}}});
      if(before)add();
      const r=orig(cmd);if(!before)add();return r
     }
    }};"""
   p.set_content(html.replace('start();\n</script>',hook+'\n</script>'))
   L=p.locator('#ntfs');D=L.locator('dialog[open]').last
   p.wait_for_selector('#ntfs[open]')
   assert L.evaluate("e=>e.classList.contains('dark')")==(scheme=='dark')
   def C(s):D.get_by_role('button',name=s,exact=True).click()
   def tool(s):L.locator('#'+s).click()
   def row(s):return L.locator('#list').get_by_text(s,exact=True)
   def folder(s):return p.evaluate('s=>lab.core.exportState().folders.find(x=>x.name===s)',s)
   def trace():return json.loads(p.locator('pre').text_content())
   def sec():tool('props');C('Sécurité')
   def create(s):tool('new');D.locator('input').fill(s);C('OK')
   def add(id,domain=False):
    C('Ajouter…');sel=D.locator('select')
    assert 'account-3' not in sel.locator('option').evaluate_all('a=>a.map(x=>x.value)')
    if domain:
     sel.select_option('account-5');D.locator('[name=realm]').last.check()
     assert sel.input_value()=='' and D.locator('.yes').is_disabled()
    sel.select_option(id);C('OK')
   def restart(button):
    L.get_by_label('Fermer la console').click();p.click('#'+button)
   K=p.keyboard.press
   def shares():return p.evaluate('lab.core.exportState().shares')
   def client(allowed):
    tool('client');D.locator('tbody tr').filter(has_text='Comptabilite').click();C('Ouvrir')
    assert 'Lecture autorisée' in D.inner_text(),D.inner_text()
    C('Tester l’écriture')
    assert ('Écriture autorisée' if allowed else 'Écriture refusée') in D.inner_text(),D.inner_text()
    D.locator('[data-close]').click()
   def page():
    row('DossiersEntreprise').dblclick();row('Comptabilite').click();tool('props');C('Partage')
   def adv():C('Partage avancé…')
   def enable():D.locator('[data-enable]').click()
   def rights():C('Autorisations…')
   def name(s):D.locator('[data-name]').fill(s)
   client(False);page();adv();rights()
   assert D.evaluate('e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1')
   D.locator('tbody tr').first.click();K('ArrowDown');K('ArrowUp');K('F5');K('Tab')
   assert D.locator('[data-add]').evaluate('e=>e.matches(":focus")')
   D.locator('[name=smb][value="2"]').check();C('OK');C('Appliquer');C('OK');C('OK')
   assert len(trace())==1;client(True);restart('resume');client(True)
   page();adv();enable();C('OK');C('OK')
   assert 'share_referenced' in D.inner_text() and len(shares())==1
   C('Annuler');C('Nouveau partage…');enable();name('COMPTABILITE');C('Appliquer')
   assert 'existe déjà' in D.inner_text()
   name('Atelier');C('Appliquer');assert shares()[1]['acl']==[]
   rights();add('account-6');add('account-2',True);C('OK');C('Appliquer')
   assert len(shares()[1]['acl'])==2
   rights();D.locator('tbody tr').first.click();C('Supprimer')
   assert 'SRV-FICHIERS' in D.inner_text();C('OK');assert D.locator('[data-remove]').is_disabled()
   K('Escape');assert len(shares()[1]['acl'])==2
   rights();D.locator('tbody tr').first.click();C('Supprimer');C('OK');C('OK');name('Atelier2');C('Appliquer')
   assert shares()[1]['name']=='Atelier2' and shares()[1]['acl'][0]['principalId']=='account-2'
   old=folder('Comptabilite');enable();C('OK');C('OK');assert len(shares())==1 and folder('Comptabilite')==old
   C('OK')
   for before in [True,False]:
    restart('reset');page();adv();name('Nouveau');p.evaluate('b=>lab.inject(b)',before);C('Appliquer')
    assert not D.count() and 'concurrente' in L.locator('#msg').inner_text()
    acl=shares()[0]['acl'];assert any(x['principalId']=='account-5' for x in acl)
    assert (shares()[0]['name']=='Nouveau')!=before
    assert 'removePermission' not in str(trace())
    restart('resume');assert shares()[0]['acl']==acl
   restart('reset');page();adv();name('Compta');rights();add('account-6');C('OK')
   p.evaluate("""()=>{const f=lab.assembly.dispatch;lab.assembly.dispatch=c=>{
     if(c.params.request.type==='share.setPermission'){lab.assembly.dispatch=f;return {status:'rejected',code:'forbidden'}}
     return f(c)}}""")
   C('Appliquer');assert 'déjà appliquée' in D.inner_text() and len(trace())==1
   C('OK');assert len(trace())==2 and len(shares()[0]['acl'])==3
   C('Nouveau partage…');enable();name('Concurrent');C('Appliquer')
   p.evaluate("""lab.core.command({type:'share.delete',actorSessionId:lab.session.id,params:{shareId:lab.core.exportState().shares[1].id}})""")
   K('F5');assert not D.count() and 'abandonnées' in L.locator('#msg').inner_text(),(D.count(),L.locator('#msg').inner_text(),shares(),errors)
   tool('props');C('Partage')
   p.evaluate("lab.core.command({type:'session.close',actorSessionId:lab.session.id,params:{sessionId:lab.session.id}});lab.notify()")
   assert not D.count() and L.locator('#new').is_disabled()
   assert not errors,errors
   print(browser,scheme,'PASS SMB',flush=True);p.close()
  b.close()
