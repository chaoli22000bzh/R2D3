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
   p.set_content(html.replace('start();\n</script>','start(); window.lab={notify,get core(){return core},assembly,get session(){return session},host};\n</script>'))
   p.wait_for_selector('#console[open]')
   assert p.locator('#console').evaluate("e=>e.classList.contains('dark')")==(scheme=='dark')
   def D():return p.locator('#console dialog[open]').last
   def C(s):D().get_by_role('button',name=s,exact=True).click()
   def tool(s):p.locator('#tools').get_by_role('button',name=s,exact=True).click()
   def action(s):p.click('#action');p.locator('#menu').get_by_text(s,exact=True).click()
   def row(s):return p.locator('#list').get_by_text(s,exact=True)
   def trace():return json.loads(p.locator('pre').text_content())
   K=p.keyboard.press
   row('GG_Comptabilite').dblclick();C('Membres');D().get_by_text('Julie Martin').click();K('F5')
   assert 'Julie' in D().locator('.sel').inner_text() and not trace()
   C('Membre de');assert 'DL_Comptabilite_Modification' in D().inner_text();C('Annuler')
   tool('Utilisateur');inp=D().locator('input').first;inp.fill('nadia');K('ArrowLeft');p.evaluate('lab.notify()');K('F5')
   assert inp.evaluate('e=>e.selectionStart')==4
   D().locator('input').last.fill('Nadia Test');C('OK')
   assert row('Nadia Test').count()==1,(errors,D().inner_text() if D().count() else '')
   assert 'compte' in str(trace()[-1]['r2'])
   tool('Utilisateur');D().locator('input').first.fill('NADIA');C('OK')
   assert 'déjà' in D().inner_text() and 'duplicate_account' in str(trace()[-1]);C('Annuler')
   row('GG_Comptabilite').dblclick();C('Membres');C('Ajouter…')
   assert D().locator('option').count()==2
   D().locator('select').select_option(index=1);C('OK');assert len(trace())==2
   C('Appliquer');assert 'membre' in str(trace()[-1]['r2']);C('OK');assert len(trace())==3
   row('GG_Comptabilite').dblclick();C('Membres');D().get_by_text('Julie Martin').click();K('ArrowDown');K('Tab')
   assert D().locator('.sel').inner_text().startswith('Nadia')
   C('Supprimer');assert 'Nadia Test' in D().inner_text();C('OK');K('Escape');assert len(trace())==3
   row('GG_Comptabilite').dblclick();C('Membres');D().get_by_text('Nadia Test').click();C('Supprimer');C('OK');C('Appliquer');C('OK')
   assert len(trace())==4 and 'membre' in str(trace()[-1]['r2'])
   tool('Groupe');D().locator('input').first.fill('GG_Test');C('OK');assert 'groupe' in str(trace()[-1]['r2'])
   row('DL_Comptabilite_Modification').dblclick();C('Membres');C('Ajouter…');assert D().locator('option').count()==1
   D().locator('select').select_option(index=0);C('OK');C('OK')
   row('GG_Test').click();action('Supprimer');C('OK');assert 'utilisé' in D().inner_text();C('Annuler')
   tool('Unité d’organisation');D().locator('input').fill('Atelier');C('OK')
   row('Nadia Test').click();action('Déplacer…');D().locator('select').select_option(index=2);C('OK')
   row('Atelier').dblclick();row('Nadia Test').click();action('Désactiver');C('OK')
   assert 'Désactivé' in p.inner_text('#list')
   tool('Parent');row('GG_Comptabilite').dblclick();C('Membres');D().get_by_text('Julie Martin').click();C('Supprimer');C('OK')
   p.evaluate("""lab.assembly.dispatch({commandVersion:1,id:'other',type:'identity.command',targetId:'identity',expectedRevision:lab.core.getSnapshot().revision,params:{request:{type:'group.addMember',actorSessionId:lab.session.id,params:{memberType:'account',groupId:'group-1',memberId:'account-1'}}}})""")
   assert 'abandonnés' in p.inner_text('#msg') and not D().count()
   before=trace();K('Escape');p.click('#resume');assert trace()==before
   row('GG_Comptabilite').dblclick();C('Membres');assert 'Julie' in D().inner_text() and 'Administrateur fictif' in D().inner_text()
   C('OK');row('Atelier').dblclick();assert 'Désactivé' in p.inner_text('#list')
   row('Nadia Test').click()
   for title in ['Activer','Verrouiller','Déverrouiller','Réinitialiser le code fictif']:
    action(title);C('OK');assert trace()[-1]['outcome']['status']=='reussie'
   action('Renommer');D().locator('input').first.fill('nadia2');C('OK')
   assert 'nadia2' in p.inner_text('#list')
   action('Supprimer');C('OK');assert not row('Nadia Test').count()
   tool('Parent');row('Atelier').click();action('Supprimer');C('OK');assert not row('Atelier').count()
   action('Ordinateurs du domaine…');D().locator('select').first.select_option('asset-pc02')
   C('Quitter');assert 'Après la sortie' in D().inner_text();C('OK');assert trace()[-1]['outcome']['status']=='reussie'
   action('Ordinateurs du domaine…');D().locator('select').first.select_option('asset-pc02')
   C('Joindre');C('OK');assert 'administrator_required' in str(trace()[-1]) and 'sur la machine' in D().inner_text()
   C('Annuler');D().get_by_text('Fermer',exact=True).click()
   tool('Utilisateur');D().locator('input').first.fill('en-attente')
   p.evaluate("lab.host.getServiceStatus=()=>({status:'unavailable'});lab.notify()")
   assert not D().count() and 'indisponible' in p.inner_text('#msg') and not p.inner_text('#list')
   p.evaluate("lab.host.getServiceStatus=()=>({status:'available'});lab.notify()")
   row('Julie Martin').click();action('Accorder le rôle administrateur du domaine');C('OK')
   action('Retirer le rôle administrateur du domaine');C('OK')
   assert trace()[-1]['outcome']['status']=='reussie'
   p.evaluate("lab.core.command({type:'session.close',actorSessionId:lab.session.id,params:{sessionId:lab.session.id}});lab.notify()")
   assert 'Session fermée' in p.inner_text('#msg') and not p.inner_text('#list')
   assert not errors,errors
   print(browser,scheme,'PASS',len(trace()),'commandes',flush=True);p.close()
  b.close()
