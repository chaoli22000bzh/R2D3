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
   p.set_content(html.replace('start();\n</script>','start(); window.lab={notify,get core(){return core},assembly,get session(){return session},host,local(){start();const a=core.command({type:"domain.leaveMachine",actorSessionId:session.id,params:{machineId:assetId}});if(!a.success)throw Error(a.code);admin.destroy();session=core.command({type:"session.open",params:{accountId:"account-5",machineId:assetId}}).data.session;admin=view.mountAssemblyIdentityAdmin({root:get("app"),assembly,assetId,session,commandId:()=>"local-"+(trace.exportState().entries.length+1)});get("app").firstChild.shadowRoot.getElementById("launchLocal").click()}};\n</script>'))
   p.wait_for_selector('#local[open]')
   L=p.locator('#local');K=p.keyboard.press
   assert L.evaluate("e=>e.classList.contains('dark')")==(scheme=='dark')
   def D():return L.locator('dialog[open]').last
   def C(s):D().get_by_role('button',name=s,exact=True).click()
   def row(s):return L.locator('#list').get_by_text(s,exact=True)
   def action(s):L.locator('[data-menu=action]').click();L.locator('#menu').get_by_text(s,exact=True).click()
   def trace():return json.loads(p.locator('pre').text_content())
   def field(key):return D().locator('[data-field='+key+']')
   def add(key):
    D().locator('[data-add]').click()
    selector=D().locator('[data-objects]')
    assert not selector.input_value()
    if key.startswith('domain:'):
     D().locator('[value=domain]').click()
    selector.select_option(key.split(':')[1]);C('OK')
   def create(name):
    L.locator('#new').click();field('name').fill(name);C('Créer')
   def state():return p.evaluate('lab.core.exportState()')
   assert row('julie').count()==1 and not trace()
   create('JULIE');assert 'déjà' in D().inner_text();field('name').fill('nom/test');C('Créer');assert '159' in D().inner_text()
   field('name').fill('paul');field('full').fill('Paul Test');K('ArrowLeft');p.evaluate('lab.notify()');K('F5')
   assert field('full').evaluate('e=>e.selectionStart')==8
   C('Créer');assert 'compte' in str(trace()[-1]['r2'])
   row('paul').dblclick();field('name').fill('paul2');D().locator('[data-disabled]').check();D().locator('[data-locked]').check()
   D().locator('[data-reset]').click();C('OK');C('Appliquer');C('OK')
   assert len(trace())==5 and 'Désactivé' in L.locator('#list').inner_text()
   assert next(a for a in state()['accounts'] if a['login']=='paul2')['credentialRevision']==1
   row('paul2').dblclick();D().locator('[data-disabled]').uncheck();D().locator('[data-locked]').uncheck();C('OK')
   action('Accorder le rôle administrateur local');C('OK')
   action('Supprimer');C('OK');assert 'account_referenced' in str(trace()[-1]) and 'références' in D().inner_text();C('Annuler')
   action('Retirer le rôle administrateur local');C('OK');action('Supprimer');C('OK');assert not row('paul2').count()
   L.locator('#groups').click();create('Autre');row('Atelier').dblclick()
   D().locator('[data-add]').click();sel=D().locator('[data-objects]')
   assert sel.locator('option').count()==2
   sel.select_option('account-6');D().locator('[value=domain]').click()
   assert not sel.input_value() and D().locator('.yes').is_disabled()
   assert 'Groupe de domaine local' in sel.inner_text() and sel.locator('option').count()==4
   sel.select_option('account-2');C('OK');add('local:account-6');add('domain:group-1');add('domain:group-2')
   n=len(trace());C('Appliquer');C('OK');assert len(trace())==n+4 and 'membre' in str(trace()[n]['r2'])
   assert 'membre' not in str(trace()[-1].get('r2'))
   row('Atelier').dblclick();box=D().locator('.box');box.get_by_text('CYBERNET\\julie',exact=True).click();K('ArrowDown');K('Tab');K('Shift+Tab');K('F5')
   assert 'SRV-FICHIERS' in box.locator('.sel').inner_text()
   D().locator('[data-remove]').click();assert 'SRV-FICHIERS\\julie' in D().inner_text();C('OK');assert D().locator('[data-remove]').is_disabled()
   K('Escape');assert len(trace())==n+4
   L.locator('#users').click();row('julie').dblclick();C('Membre de');assert 'Atelier' in D().inner_text();C('OK')
   L.locator('#groups').click();action('Supprimer');C('OK');assert 'group_referenced' in str(trace()[-1]);C('Annuler')
   before=trace();L.get_by_label('Fermer la console').click();p.click('#resume');assert trace()==before
   L.locator('#groups').click();row('Atelier').dblclick();assert D().locator('tbody tr').count()==4
   D().locator('tbody tr').first.click();D().locator('[data-remove]').click();C('OK');C('Appliquer');C('OK')
   assert 'membre' in str(trace()[-1]['r2'])
   row('Atelier').dblclick();field('name').fill('Brouillon')
   p.evaluate("""lab.assembly.dispatch({type:'identity.command',id:'external',targetId:'identity',expectedRevision:lab.core.getSnapshot().revision,params:{request:{type:'group.rename',actorSessionId:lab.session.id,params:{groupId:'group-4',name:'Concurrent'}}}})""")
   assert 'abandonnées' in L.locator('#msg').inner_text() and not D().count() and row('Concurrent').count()
   row('Autre').click();p.evaluate("""lab.core.command({type:'group.delete',actorSessionId:lab.session.id,params:{groupId:'group-5'}});lab.notify()""")
   assert L.locator('#props').is_disabled()
   L.get_by_label('Fermer la console').click();p.click('#launch');assert p.locator('#console #list').get_by_text('GG_Comptabilite').count()
   p.locator('#console').get_by_label('Fermer la console').click();p.click('#launchLocal')
   p.evaluate("lab.core.command({type:'session.close',actorSessionId:lab.session.id,params:{sessionId:lab.session.id}});lab.notify()")
   assert L.locator('#new').is_disabled() and not L.locator('#list').inner_text()
   first=len(trace())
   # Machine non membre, administrateur local. Le moteur décide des refus.
   p.evaluate('lab.local()')
   assert 'Administrateur' in L.locator('#actor').inner_text()
   L.locator('#groups').click();row('Atelier').dblclick()
   field('name').fill('Atelier2');add('domain:account-2');add('domain:group-1');C('Appliquer')
   assert 'déjà appliquée' in D().inner_text() and 'membership_scope_invalid' in str(trace()[-1])
   assert len(trace())==3 and 'membre' in str(trace()[1]['r2'])
   C('OK');assert len(trace())==4 and 'membership_scope_invalid' in str(trace()[-1])
   C('Annuler');row('Atelier2').dblclick();assert D().locator('tbody tr').count()==1
   assert 'CYBERNET' in D().locator('tbody').inner_text()
   C('OK');p.evaluate("lab.host.getServiceStatus=()=>({status:'unavailable'});lab.notify()")
   row('Atelier2').dblclick();D().locator('[data-add]').click()
   assert D().locator('[value=domain]').is_disabled()
   C('Annuler');C('Annuler');assert not errors,errors
   print(browser,scheme,'PASS',first,'+',len(trace()),flush=True);p.close()
  b.close()
