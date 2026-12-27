"""Contrôles instrumentés. Banc hors ligne, bureau Windows du dépôt, applications tierces non ouvertes."""
from pathlib import Path
import re,sys,os
from playwright.sync_api import sync_playwright
here=Path(__file__).resolve().parent
src=here.parents[3]/'distribution/portails/30.1.0/src'
out=Path(sys.argv[1])
def read(path):return path.read_text(encoding='utf-8')
desktop=re.sub('^import .*$','',read(out/'assembly-desktop-ui-v1.js'),flags=re.M).replace('export function','function')
explorer=read(out/'assembly-identity-explorer-ui-v1.js').replace('export function','function')
hook="""
const mountAssemblyIpScanner=null,mountAssemblyVpnClient=null,mountAssemblyWebBrowser=null,mountAssemblyWindowsNetwork=null
const surface=document.createElement('div')
surface.id='desktop';document.body.prepend(surface)
const acteur=()=>core.exportState().sessions.find(x=>x.accountId==='account-2'&&x.active)
const desk=mountAssemblyDesktop({root:surface,assembly,assetId:client,identityEnabled:true,fixedSessionId:acteur().id,commandId})
const normal=assembly.query
let collision=false
window.lab={
 remote(){
  desk.destroy()
  mountAssemblyDesktop({root:surface,assembly,assetId:client,identityEnabled:true,remote:true,fixedSessionId:acteur().id,commandId})
 },
 journal:()=>trace.exportState().entries.length,
 collide(){collision=true;assembly.query=q=>{
  const r=normal(q)
  if(q.type==='storage.readers'&&q.targetId===client&&collision)
   r.readers.push({letter:'S:',name:'Données',spaceId:'test',type:'local',available:true})
  return r
 }},
 usbConflict(){collision=false;assembly.query=q=>{
  const r=normal(q)
  if(q.request?.type==='session.list')for(const s of r.data.items)if(s.id===acteur().id)s.mappedDrives.push({shareId:'share-1',letter:'D'})
  return r
 }},
 restore(){assembly.query=normal},
 inject(type,params){
  const r=assembly.dispatch({type:'identity.command',commandVersion:1,targetId:'identity',id:commandId(),expectedRevision:revision(),
   params:{request:{type,params,actorSessionId:session.id}}})
  if(r.status!=='applied')throw Error(r.code)
 },
 close(){this.inject('session.close',{sessionId:acteur().id})},
 stale(){const orig=assembly.dispatch;assembly.dispatch=c=>{assembly.dispatch=orig;return {status:'rejected',code:'revision_conflict'}}},
 files:()=>core.exportState().files
}
"""
html=read(out/'EVO-007-Explorateur-RC1.1.html').replace('start();\n</script>','start();\n'+read(src/'windows-c2.js')+'\n'+explorer+'\n'+desktop+'\n'+hook+'\n</script>')
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  p=b.new_page(viewport={'width':1366,'height':768},color_scheme='dark',offline=True)
  errors=[]
  p.on('pageerror',lambda e:(print(e,e.stack,flush=True),errors.append(str(e))))
  p.set_default_timeout(3700);p.set_content(html)
  p.add_style_tag(content=read(src/'windows-c2.css'))
  root=p.locator('#desktop');root.locator('[data-c2=explorer]').first.click()
  app=root.locator('[data-hosted-window=explorer]')
  def tool(k):app.locator('#'+k).click()
  def tree(s):return app.locator('#tree button').filter(has_text=s).first
  K=p.keyboard.press
  tree('(S:)').click()
  assert app.locator('#list tr').count()==1
  count=p.evaluate('lab.journal()');assert count==1,count
  tool('refresh');assert p.evaluate('lab.journal()')==count
  p.evaluate('lab.collide()');tool('refresh')
  assert app.locator('#tree button:disabled').count()==2
  assert not app.locator('#list tr').count() and app.locator('#file').is_disabled()
  p.evaluate('lab.usbConflict()');tool('refresh');tool('usb')
  assert app.locator('dialog[open] .ok').is_disabled(),app.inner_text();K('Escape')
  p.evaluate('lab.restore()');tool('refresh')
  row=app.locator('#list tr').first;row.dblclick()
  app.locator('textarea').fill('Jamais enregistré');p.evaluate('lab.stale()')
  app.locator('.ok').click()
  assert 'abandonnées' in app.locator('#msg').inner_text() and p.evaluate('lab.files()[0].content')=='Budget fictif CyberNet'
  row.dblclick();p.evaluate("""lab.inject('ntfs.setPermission',{folderId:'folder-2',principalId:'group-2',level:'read',inheritable:true})""")
  assert not app.locator('textarea').count() and app.locator('#file').is_disabled()
  row.dblclick();assert not app.locator('textarea').is_editable();K('Escape')
  p.evaluate("""lab.inject('share.removePermission',{shareId:'share-1',principalId:'group-2'})""")
  assert not app.locator('#list tr').count() and 'refusé' in app.locator('#where').inner_text()
  p.evaluate('lab.remote()')
  root.locator('[data-c2=explorer]').first.click()
  assert app.locator('#usb').is_disabled() and app.locator('#physical').is_visible()
  assert 'sur place' in app.locator('#physical').inner_text()
  p.evaluate('lab.close()')
  assert not app.count() and 'indisponible' in root.inner_text().lower()
  assert not errors,errors
  print(browser,'PASS bureau, traces, conflits, révocations et session',flush=True)
  b.close()
