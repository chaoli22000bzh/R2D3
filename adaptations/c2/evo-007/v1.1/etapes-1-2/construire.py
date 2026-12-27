"""Construit quatre modules candidats et un banc séparé. Aucune écriture dans le paquet source."""
from pathlib import Path
import base64,hashlib,re,sys
here=Path(__file__).resolve().parent
def own(n):return (here/n).read_text(encoding="utf-8")
def digest(b):return hashlib.sha256(b).hexdigest()
raw=Path(sys.argv[1]).read_bytes().replace(b'\r\n',b'\n')
if digest(raw)!='41f3a2393d0139ac357c040b30664b251c3f23b3dddbcc9b0567daec1a5ec8b5':raise ValueError('R2.6.7 RC1 attendu')
files={}
for name,sha,b in re.findall(rb"'30.1.0/([^']+)'=>\['(\w+)','([^']+)'",raw):
 data=base64.b64decode(b)
 if digest(data)!=sha.decode():raise ValueError(name)
 files[name.decode()]=data
def src(n):return files['src/'+n].decode()
def once(s,a,b):
 if s.count(a)!=1:raise ValueError(a)
 return s.replace(a,b)
session='assembly-identity-session-ui-v1.js'
admin='assembly-identity-admin-ui-v1.js'
desk='assembly-desktop-ui-v1.js'
explorer='assembly-identity-explorer-ui-v1.js'
mods={session:own('fenetres.js')+'\n'+own('sessions.js')}
for name in [admin,explorer]:
 s=src(name)
 for marker in (["frame=$('console'), menu=$('menu');","frame=$('local');"] if name==admin else [])+["frame=$('ntfs')\n"]:
  s=once(s,marker,marker+"\nconst detachFrame=consoleFrame(frame,assembly,assetId,session)\n")
 s=s.replace('observer.disconnect();unsub();for(const d of dialogs()', 'detachFrame();observer.disconnect();unsub();for(const d of dialogs()')
 s=s.replace('observer.disconnect();unsubscribe();for(const d of','detachFrame();observer.disconnect();unsubscribe();for(const d of')
 if s.count('detachFrame();')!=(3 if name==admin else 1):raise ValueError('cycle de vie')
 s=once(s,'login:actor?.login','login:actor?qualified(assembly,assetId,actor):null')
 if name==admin:
  s=once(s,'esc(data.actor?.login)','esc(qualified(assembly,assetId,data.actor))')
  s=once(s,"machine.name+' · '+account.login+' ('+x.id+')'","machine.name+' · '+qualified(assembly,assetId,account)+' · Session '+(choices.length+1)")
 else:
  s=s.replace('state.actor.login','qualified(assembly,assetId,state.actor)').replace("'SMB · '+user.login","'SMB · '+qualified(assembly,assetId,user)")
 mods[name]='import {consoleFrame,qualified} from "./'+session+'";\n'+s
s=src(desk).replace('import {mountAssemblyIdentitySession}', 'import {mountAssemblyIdentitySession,desktopFrame,qualified}')
s=once(s,'account.displayName??account.login','qualified(assembly,assetId,account)')
s=once(s,'return mountIdentityExplorer({root:host,assembly,assetId,session,commandId,remote});','''{
    const view=mountIdentityExplorer({root:host,assembly,assetId,session,commandId,remote});
    const detach=desktopFrame(host,assembly,assetId,session);
    return {destroy(){detach();view.destroy()}};
   }''')
mods[desk]=s
out=Path(sys.argv[2]);out.mkdir(parents=True,exist_ok=False)
def write(n,s):
 b=s.encode();(out/n).write_bytes(b);print(digest(b),n)
for n,s in mods.items():write(n,s)
def strip(s):return re.sub(r'^export ','',re.sub(r'^import .*$', '',s,flags=re.M),flags=re.M)
def wrap(s,n):return '(()=>{\n'+strip(s)+'\nreturn '+n+'})();\n'
vendor=lambda n:files['vendor/identity-access-v1/'+n].decode()
js='const engine='+wrap(vendor('identity-access-core.js'),'{createIdentityAccessEngine,restoreIdentityAccessEngine}')
js+='const traces='+wrap(src('pedagogical-trace-v29.js'),'{createPedagogicalTrace}')
js+='const makeStorage='+wrap(src('storage-core-v1.js'),'createStorageCore')
js+='const adapt='+wrap(src('storage-explorer-adapter-v2.js'),'createVolumeExplorerStorage')
js+='const reserve='+wrap(src('storage-usb-reserve-v29.js'),'{ensureUsbReserve,renewUsbReserveAfterMount}')
js+='const scenario='+vendor('cybernet.json')+';\n'+strip(mods[session])+'\n'
js+='const view='+wrap(src('c2-modal-v1.js')+'\n'+src('asset-name-order.js')+'\n'+mods[admin],'{mountAssemblyIdentityAdmin}')
js+='const mountIdentityExplorer='+wrap(mods[explorer],'mountIdentityExplorer')
js+=src('windows-c2.js')+'\nconst mountAssemblyIpScanner=null,mountAssemblyVpnClient=null,mountAssemblyWebBrowser=null,mountAssemblyWindowsNetwork=null;\n'
js+=strip(mods[desk])+'\n'
assembly=src('assembly-v1.js')
query=assembly[assembly.index('    if(smb&&q.request?.type==="identity.administration")'):assembly.index('    if(!smb||!obj(q.request)')]
bank=(here.parents[1]/'lot5/recette.js').read_text(encoding='utf-8')
if digest(bank.encode())!='ca68275283f6acde0fb5191f2e3beefdaa6702703c238cbb8cbbfc25102782f6':raise ValueError('Banc du lot 5 inattendu')
bank=bank[:bank.index('function start(previous)')]
bank=bank.replace(" if(q.type==='asset.list')", """ if(q.type==='asset.get')return {asset:assets.find(x=>x.id===q.targetId)}
 if(q.type==='asset.list')""")
js+=bank.replace('/* ADMIN_QUERY */',query)+own('banc.js')
write('EVO-007-V1.1-Etapes-1-2.html',own('banc.html').replace('/* CSS */',src('windows-c2.css')).replace('/* JS */',js.replace('</script','<\\/script')))
