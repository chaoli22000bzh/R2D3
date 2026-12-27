"""Vérification des deux plafonds et de la fermeture de session cliente."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,os,json
with sync_playwright() as w:
 for browser in ['chromium','firefox']:
  opts={'executable_path':os.environ['CHROME_BIN'],'args':['--no-sandbox','--disable-gpu']} if browser=='chromium' and 'CHROME_BIN' in os.environ else {}
  b=getattr(w,browser).launch(**opts)
  p=b.new_page(viewport={'width':1366,'height':768},color_scheme='dark',offline=True)
  errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:errors.append(r.url) if r.url.startswith('http') else None)
  p.set_default_timeout(3000)
  p.set_content(Path(sys.argv[1]).read_text(encoding='utf8').replace('start();\n</script>','start();window.lab={core,session,notify};\n</script>'))
  L=p.locator('#ntfs');D=L.locator('dialog[open]').last
  def test(reason):
   L.locator('#client').click();D.locator('tbody tr').first.click()
   D.locator('[data-write]').click()
   assert reason in D.inner_text(),D.inner_text()
  test('share_insufficient_permission')
  p.evaluate("""()=>{
    for(const [type,params] of [['share.setPermission',{shareId:'share-1',level:'write',principalId:'group-2'}],
     ['ntfs.setPermission',{folderId:'folder-2',level:'read',principalId:'group-2',inheritable:true}]]){
     const result=lab.core.command({type,params,actorSessionId:lab.session.id})
     if(!result.success)throw Error(result.code)
    }
    lab.notify()
  }""")
  assert not D.count()
  test('ntfs_insufficient_permission')
  p.evaluate("""()=>{
   const id=lab.core.exportState().sessions.find(x=>x.accountId==='account-2').id
   lab.core.command({type:'session.close',params:{sessionId:id},actorSessionId:id});lab.notify()
  }""")
  assert not D.count() and L.locator('#client').is_disabled() and not errors,errors
  print(browser,'PASS SMB, NTFS et session cliente');b.close()
