"""Depuis la racine du dépôt, python tests/brother-browser.py chemin/du/parc.json"""
import http.server, json, os, sys, threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

boot="""async raw=>{
 const {open}=await import('/tests/brother-host.mjs');
 const {mountWindowsPrinters}=await import('/src/windows-printers-ui-v1.js');
 const {mountDocument}=await import('/src/windows-spool-ui-v1.js');
 const actorId=raw.users.users.find(u=>u.active&&u.supportLevel===1).id;
 const h=open({raw,actorId,storageV29:!!raw.assembly.modules.storage.usbReserveId});
 const {assembly}=h.bank;
 let serial=0,app;
 window.configure=([driver,computer])=>{
  const entry=Object.entries(raw.assembly.modules.windowsPrinters).find(([pc,s])=>(!computer||raw.assembly.modules.registry.assets.find(a=>a.id===pc)?.name===computer)&&s.devices.some(d=>d.driver===driver));
  const [assetId,s]=entry,device=s.devices.find(d=>d.driver===driver);
  const props={assembly,assetId,commandId:()=>'driver-'+ ++serial,root:document.body};
  const state=()=>assembly.query({type:"winprint.state",targetId:assetId});
  window.prefs=()=>state().state.devices.find(d=>d.id===device.id).prefs;
  window.jobs=()=>state().spool.jobs;
  window.printDialog=()=>{app?.destroy();app=mountDocument({...props,name:'Document.bin',close(){},show(){}})};
  app?.destroy();app=mountWindowsPrinters(props);
  return device.id;
 };
 window.roundTrip=()=>{
  const saved=h.save();
  if(JSON.stringify(saved).includes('"0368"'))throw Error("PIN");
  open({raw:saved,actorId,storageV29:!!saved.assembly.modules.storage.usbReserveId});
 };
}"""
def check(page,driver):
    color=driver.endswith('CDW')
    ident=page.evaluate("d=>configure(d)",[driver,os.getenv("COLOR_PC" if color else "MONO_PC")])
    click=lambda sel:page.locator(sel).click(timeout=90000)
    val=lambda sel:page.locator(sel).input_value()
    select=lambda sel,v:page.locator(sel).select_option(label=v)
    before=page.evaluate('prefs()')
    click(f'[data-do="open:{ident}"]')
    click('[data-do=preferences]')
    bounds=page.locator('#window').bounding_box()
    assert bounds and bounds['y']>=0 and bounds['y']+bounds['height']<=768 and bounds['width']<=1366,bounds
    assert page.locator('#mode').count()==int(color)
    if color:
        assert page.locator('#mode option').all_text_contents()==['Auto','Couleur','Mono']
        select('#mode','Auto')
    select('#media','Enveloppes')
    assert val('#paper')=='Enveloppe DL' and val('#first')=='Bac MU'
    assert 'Bac1' not in page.locator('#other option').all_text_contents()
    assert page.locator('#duplex').is_disabled()
    select('#paper','A4')
    assert val('#media')=='Papier ordinaire'
    click('#cancel')
    assert page.evaluate('prefs()')==before
    click('[data-do=preferences]')
    if color:select('#mode','Auto')
    select('#duplex','Recto verso')
    click('#advanced');click('#security')
    assert page.locator('#pin').count()==0
    click('#protect');click('#validatePIN');click('#ok')
    pref=page.evaluate('prefs()')
    assert pref['brother']['secure'] and pref['duplex'].endswith('long')
    page.evaluate('printDialog()')
    page.locator('#destination').select_option(str(ident))
    click('[data-spool=properties]')
    if color:select('#mode','Mono')
    click('#advanced');click('#security')
    for s in ['#pin','#repeat']:page.locator(s).fill('0368')
    click('#validatePIN');click('#security');click('#protect');click('#protect');click('#validatePIN')
    assert page.locator('#warning').inner_text()
    click('#dismiss2');click('#ok')
    click('[data-spool=print]')
    job=page.evaluate('jobs().at(-1)')
    assert job['options']['protected'] and job['options']['mode']=='mono'
    assert job['options']['origin']==('job' if color else 'driver')
    assert page.evaluate('prefs()')==pref
    page.evaluate('printDialog()')
    page.locator('#destination').select_option(str(ident))
    click('[data-spool=print]')
    assert val('#pin')==''
    click('#dismiss2')
    assert page.evaluate('jobs().at(-1).jobId')==job['jobId']

def run():
    raw=json.load(open(sys.argv[1]))
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Quiet)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        for name in sys.argv[2:] or ['chromium','firefox']:
            exe=os.getenv('CHROMIUM') if name=='chromium' else None
            b=getattr(pw,name).launch(executable_path=exe)
            p=b.new_page(viewport={'width':1366,'height':768})
            errors=[]
            p.set_default_timeout(90000)
            p.on('pageerror',lambda e: (errors.append(str(e)),print(e,flush=True)))
            p.on('response',lambda r:print(r.url,r.status) if r.status>=400 else None)
            p.goto('http://127.0.0.1:%s/package.json'%server.server_port)
            p.set_content('<!doctype html><body></body>')
            p.evaluate(boot,raw)
            for theme in ['light','dark']:
                p.evaluate("theme=>document.body.dataset.ctpTheme=theme",theme)
                for model in ['HL-L8260CDW','HL-L5210DN']:
                    check(p,'Brother '+model)
                    assert not errors,errors
                    print(name,b.version,theme,model,'PASS',flush=True)
                p.evaluate("roundTrip()")
                if theme=='light':p.reload();p.set_content('<!doctype html><body></body>');p.evaluate(boot,raw)
            b.close()
    server.shutdown()
if __name__=='__main__':run()
