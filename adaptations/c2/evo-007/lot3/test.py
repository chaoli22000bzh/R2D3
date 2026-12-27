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
       params:{request:{actorSessionId:session.id,type:'ntfs.setPermission',params:{folderId:'folder-2',principalId:'account-5',level:'read',inheritable:true}}}});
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
     sel.select_option('account-6');D.locator('[name=realm]').last.check()
     assert sel.input_value()=='' and D.locator('.yes').is_disabled()
    sel.select_option(id);C('OK')
   def restart(button):
    L.get_by_label('Fermer la console').click();p.click('#'+button)
   K=p.keyboard.press
   create('Essai');a=folder('Essai')
   assert a['acl']==[dict(principalId='account-1',level='admin',inheritable=True)] and 'dossier' in str(trace()[0]['r2'])
   row('Essai').dblclick();create('Enfant');assert folder('Enfant')['acl']==[]
   sec();assert 'Héritée' in D.inner_text();C('Modifier…')
   D.locator('tbody tr').first.click();assert D.locator('[data-del]').is_disabled()
   add('account-2',True);K('Escape');assert len(trace())==2
   C('Modifier…');add('group-4');D.locator('[value="2"]').check();D.locator('[data-prop]').uncheck();K('F5');C('Appliquer');C('OK')
   assert len(trace())==3 and 'droit' in str(trace()[-1]['r2']) and not folder('Enfant')['acl'][0]['inheritable']
   C('OK');tool('rename');D.locator('input').fill('Nouveau');C('OK');assert folder('Nouveau')
   tool('up');tool('delete');C('OK');assert 'contient' in D.inner_text();C('Annuler')
   row('Essai').dblclick();row('Nouveau').click();tool('delete');C('OK');assert not folder('Nouveau')
   tool('up');row('DossiersEntreprise').dblclick();row('Comptabilite').click();sec()
   C('Droits effectifs');D.locator('select').select_option('account-2');assert 'Écriture' in D.inner_text();C('OK')
   C('Avancé');C('Désactiver l’héritage');D.locator('.prompt').first.click();C('Appliquer')
   def dl():return [a for a in folder('Comptabilite')['acl'] if a['principalId']=='group-2']
   assert len(dl())==2
   D.locator('tbody tr').filter(has_text='DL_Comptabilite').filter(has_text='Convertie').click()
   C('Supprimer');assert 'convertie' in D.inner_text();C('OK');C('Appliquer')
   assert len(dl())==1 and dl()[0]['level']=='write'
   C('Activer l’héritage');C('Appliquer');C('Désactiver l’héritage');D.locator('.prompt').first.click();C('Appliquer')
   D.locator('tbody tr').filter(has_text='Directe').filter(has_text='DL_Comptabilite').click()
   C('Supprimer');C('OK');C('OK');C('OK')
   assert len(dl())==1 and dl()[0]['converted']
   old=trace();restart('resume');assert trace()==old and dl()[0]['converted']
   for before in [True,False]:
    restart('reset');row('DossiersEntreprise').dblclick();row('Comptabilite').click();sec();C('Modifier…')
    add('account-2',True);p.evaluate('b=>lab.inject(b)',before);C('Appliquer')
    assert not D.count() and 'concurrente' in L.locator('#msg').inner_text()
    acl=folder('Comptabilite')['acl'];assert any(x['principalId']=='account-5' for x in acl)
    assert any(x['principalId']=='account-2' for x in acl)!=before
    assert 'removePermission' not in str(trace())
    restart('resume');assert folder('Comptabilite')['acl']==acl
   restart('reset');row('DossiersEntreprise').dblclick();row('Comptabilite').click();sec();C('Avancé')
   C('Désactiver l’héritage');D.locator('.prompt').last.click();C('Appliquer')
   assert not folder('Comptabilite')['inheritanceEnabled'] and len(dl())==1
   add('account-6');C('Appliquer');assert 'autorisations nécessaires' in D.inner_text() and 'ntfs_insufficient_permission' in str(trace()[-1])
   p.evaluate('lab.notify()');assert 'autorisations nécessaires' in D.inner_text()
   p.evaluate("lab.core.command({type:'session.close',actorSessionId:lab.session.id,params:{sessionId:lab.session.id}});lab.notify()")
   assert not D.count() and L.locator('#new').is_disabled()
   assert not errors,errors
   print(browser,scheme,'PASS',flush=True);p.close()
  b.close()
