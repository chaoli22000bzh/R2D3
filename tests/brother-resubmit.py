"""Recette native R19, depuis le bureau. Le contenu de la feuille reste en mémoire."""
import http.server, json, os, threading, uuid
from pathlib import Path
from playwright.sync_api import sync_playwright

base=Path('tests/fixtures/brother-r21')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def run(page):
    raw=json.loads((base/'r19/initial.json').read_text())
    s=raw['assembly']['modules']['storage']['spaces'][0]
    # Document de test, envoyé deux fois sans modification. Palette des pixels rendus.
    inks=page.evaluate("""()=>{
     const c=document.createElement('canvas');c.width=640;c.height=900;
     const g=c.getContext('2d');
     g.fillStyle='white';g.fillRect(0,0,c.width,c.height);
     g.fillStyle='#153662';g.font='32px sans-serif';g.fillText('Bilan trimestriel',60,90);
     [160,225,123].forEach((v,i)=>{g.fillStyle=['#138882','#32639e','#f2a932'][i];g.fillRect(70+i*145,400-v,100,v)});
     const pixels=g.getImageData(0,0,c.width,c.height).data,colors=new Set();
     for(let i=0;i<pixels.length;i+=4)colors.add('#'+((pixels[i]<<16)+(pixels[i+1]<<8)+pixels[i+2]).toString(16).padStart(6,'0'));
     return [...colors];
    }""")
    name='Bilan.png'
    ref=str(uuid.uuid4())
    s.update(files=[name],printSources=[dict(name=name,version=1,inks=inks,documentRef=ref)])
    page.evaluate("""async raw=>{
      const {open}=await import('/tests/brother-host.mjs');
      const {mountAssemblyDesktop}=await import('/src/assembly-desktop-ui-v1.js');
      const boot=raw=>open({raw,actorId:'user-4',storageV29:false});
      const {bank,save}=boot(raw),{assembly}=bank;
      const assetId=Object.keys(raw.assembly.modules.windowsPrinters)[0];
      window.jobs=()=>assembly.query({type:'winprint.state',targetId:assetId}).spool.jobs;
      window.snapshot=save;
      window.reimport=()=>boot(save()).save();
      let serial=0;
      mountAssemblyDesktop({root:document.body,assembly,assetId,commandId:()=>'resubmit-'+ ++serial});
    }""",raw)
    initial=page.evaluate('snapshot()')
    def click(sel):page.locator(sel).first.click(timeout=5500)
    click('[data-c2=explorer]')
    click('[data-usb-readers] button')
    def submit(label):
        click('[data-usb-files] button')
        click('[data-spool=properties]')
        page.locator('#mode').select_option(label=label)
        click('#ok')
        click('[data-spool=print]')
    submit('Couleur')
    page.wait_for_function("jobs()[0]?.reason==='color_toner_empty'")
    page.locator('[data-job="1"]').click(button='right')
    click('[data-spool="cancel:1"]')
    click('[data-spool=yes]')
    click('[data-hosted-window^="print-queue"] [data-close]')
    submit('Mono')
    page.wait_for_function("jobs()[1]?.status==='printed'")
    final=page.evaluate('snapshot()')
    restored=page.evaluate('reimport()')
    for k in ['windowsPrinters','windowsSpool','print']:
        assert restored['assembly']['modules'][k]==final['assembly']['modules'][k]
    assert restored['pedagogicalTrace']['entries']==final['pedagogicalTrace']['entries']
    trace=final['pedagogicalTrace']
    assert all(t.get('r2',{}).get('detail033',{}).get('documentRef')==ref for t in trace['entries']
               if t.get('r2',{}).get('detail033',{}).get('requestedMode'))
    out=Path(os.environ.get('R19_OUTPUT','tmp-r19-resubmit-mono'))
    out.mkdir(exist_ok=True)
    for k,v in [('initial',initial),('final',final),('trace',trace)]:
        (out/(k+'.json')).write_text(json.dumps(v,ensure_ascii=False,separators=(',',':'))+'\n')
    print('R19 PASS',len(trace['entries']),out)
if __name__=='__main__':
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Quiet)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
        page=browser.new_page(viewport={'width':1366,'height':768})
        page.on('pageerror',lambda e: print(e))
        page.on('response',lambda r:print(r.url,r.status) if r.status>=400 else None)
        page.goto('http://127.0.0.1:%s/package.json'%server.server_port)
        page.set_content('<!doctype html><body></body>')
        run(page)
        browser.close()
    server.shutdown()
