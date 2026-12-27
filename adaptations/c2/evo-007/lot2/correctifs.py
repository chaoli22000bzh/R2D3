"""Reproduction des deux courses RC1 et contrôles C2/C3 sur le banc livré."""
import os,sys,json
from pathlib import Path
from playwright.sync_api import sync_playwright
source=Path(sys.argv[1]).read_text(encoding="utf8")
hook="""
start();
window.lab={assembly,get core(){return core},get trace(){return trace.exportState().entries},
 inject(before){
  const original=assembly.dispatch;
  assembly.dispatch=cmd=>{
   if(cmd.params.request.type!=='group.rename')return original(cmd);
   assembly.dispatch=original;
   const add=()=>original({commandVersion:1,id:'autre',type:'identity.command',targetId:'identity',
     expectedRevision:revision(),params:{request:{type:'group.addMember',actorSessionId:session.id,
      params:{groupId:'group-4',memberType:'account',memberId:'account-6'}}}});
   if(before)add();
   const r=original(cmd);
   if(!before)add();
   return r;
  };
 },
 leave(){
  const r=core.command({type:'domain.leaveMachine',actorSessionId:session.id,params:{machineId:assetId}});
  if(!r.success)throw Error(r.code);
  admin.destroy();
  session=core.command({type:'session.open',params:{machineId:assetId,accountId:'account-5'}}).data.session;
  admin=view.mountAssemblyIdentityAdmin({root:get('app'),assembly,assetId,session,commandId:()=>crypto.randomUUID?.()||'test-'+trace.exportState().entries.length});
  get('app').firstChild.shadowRoot.getElementById('launchLocal').click();
 }
};
"""
probe='--probe' in sys.argv
with sync_playwright() as w:
 for browser in (['chromium'] if probe else ['chromium','firefox']):
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  for scheme in (['dark'] if probe else ['dark','light']):
   p=b.new_page(viewport={'width':1366,'height':768},color_scheme=scheme,offline=True)
   p.set_default_timeout(3000)
   errors=[];p.on('pageerror',lambda e:errors.append(str(e)))
   p.set_content(source.replace('start();\n</script>',hook+'</script>'))
   L=p.locator('#local');D=L.locator('dialog[open]').last
   def click(s): D.get_by_role('button',name=s,exact=True).click()
   def row(s):return L.locator('#list').get_by_text(s,exact=True)
   def restart(button):
    L.get_by_label('Fermer la console').click();p.click('#'+button)
   def members():return p.evaluate("lab.core.query({type:'group.members',groupId:'group-4'}).data.members.map(x=>x.memberId)")
   def journal():return p.evaluate('lab.trace')
   for before in (True,False):
    L.locator('#groups').click();row('Atelier').dblclick()
    D.locator('[data-field=name]').fill('Compta')
    p.evaluate('before=>lab.inject(before)',before)
    click('Appliquer')
    if not probe:
     assert not D.count() and 'concurrente' in L.locator('#msg').inner_text()
     assert members()==['account-6']
    if not D.count():row('Atelier' if before else 'Compta').dblclick()
    D.locator('[data-field=name]').fill('Nouvelle validation');click('OK')
    entries=journal();commands=[e['request']['params']['request']['type'] for e in entries]
    observed=members()
    restart('resume')
    print(browser,scheme,'conflit' if before else 'succès',commands,observed,members(),flush=True)
    if not probe:
     assert observed==members()==['account-6'] and entries==journal()
     assert commands.count('group.addMember')==1 and commands.count('group.rename')==2
     assert 'group.removeMember' not in commands and 'membre' in json.dumps(entries)
     assert ('revision_conflict' in json.dumps(entries))==before
     L.locator('#groups').click();row('Nouvelle validation').dblclick()
     assert 'SRV-FICHIERS\\julie' in D.locator('.box').inner_text()
     click('OK')
    restart('reset')
   if not probe:
    row('Administrateur').dblclick()
    assert D.locator('[data-field=name]').evaluate('e=>e.readOnly') and not D.locator('[data-reset]').count()
    click('OK');L.locator('[data-menu=action]').click()
    assert L.locator('#menu').get_by_text('Supprimer',exact=True).is_disabled()
    p.keyboard.press('Escape')
    assert journal()==[]
    # Renommage par un autre administrateur. Le nom libéré ne transmet pas la protection.
    p.evaluate("""() => {
     for(const [type,params] of [['account.rename',{accountId:'account-5',login:'Secours'}],
      ['account.create',{kind:'local',ownerId:'asset-files',login:'Administrateur',displayName:'Autre compte'}]]){
      const r=lab.assembly.dispatch({type:'identity.command',commandVersion:1,id:type,targetId:'identity',
       expectedRevision:lab.core.getSnapshot().revision,params:{request:{type,actorSessionId:lab.core.getSnapshot().sessions.find(s=>s.machineId==='asset-files').id,params}}})
      if(r.status!=='applied')throw Error(r.code)
     }
    }""")
    for login,locked in [('Secours',True),('Administrateur',False)]:
     row(login).dblclick()
     assert D.locator('[data-field=name]').evaluate('e=>e.readOnly')==locked
     click('OK')
    L.locator('#groups').click();row('Atelier').dblclick()
    D.locator('[data-add]').click();D.locator('[value=domain]').click()
    D.locator('select').select_option('group-1');click('OK');click('OK')
    p.evaluate('lab.leave()');L.locator('#groups').click();row('Atelier').dblclick()
    D.locator('.box tr[data-row]').click();D.locator('[data-remove]').click();click('OK');click('Appliquer')
    msg=D.locator('[data-alert]').inner_text()
    assert 'retir' in msg.lower() and 'ajout' not in msg and 'membership_scope_invalid' in json.dumps(journal()[-1])
    assert members()==['group-1']
    print(browser,scheme,'C1 C2 C3 PASS',flush=True)
   assert not errors,errors
   p.close()
  b.close()
