"""Construit deux modules candidats du bureau, sans modifier la distribution."""
from pathlib import Path
from hashlib import sha256
from tempfile import TemporaryDirectory
import sys, subprocess, re
here=Path(__file__).resolve().parent
lot4=here.parent/'lot4'
dist=here.parents[3]/'distribution/portails/30.1.0/src'
base=here.parents[1]/'r2-v1.5'
def read(p):return p.read_text(encoding='utf8')
def own(n):return read(here/n)
def verify(p,h):
    s=read(p)
    if sha256(s.encode()).hexdigest()!=h:raise ValueError(p)
    return s
for line in read(lot4/'SHA256SUMS.txt').splitlines():
    h,n=line.split();verify(lot4/n,h)
index={l.split()[-1]:l.split()[0] for l in read(base/'ressources.txt').splitlines()}
def source(name):return verify(dist/name,index['30.1.0/src/'+name])
with TemporaryDirectory() as temp:
    tmp=Path(temp)/'banc'
    subprocess.run([sys.executable,'-B',str(lot4/'construire.py'),str(tmp)],check=True)
    admin=verify(tmp/'assembly-identity-admin-ui-v1.js','ca57f68b5448b134042bcf3c7ac11e3c412812fcfe3ff34fb67939c1fc2b1359')
    bank=read(tmp/'EVO-007-SMB-RC1.html')
def part(s,a,b):return s[s.index(a):s.index(b,s.index(a))]
nt=admin[admin.index('function mountNtfs('):]
# Réutilisation des propriétés validées, dans un espace isolé de la vue commune.
nt=nt.replace("$('launchNtfs').onclick=()=>{frame.showModal();sync(true)}","""$('launchNtfs').onclick=()=>{
 frame.showModal();sync(true)
 const id=ui.host.dataset.folder
 if(!blocked&&reachable(id)&&id!=='disk')properties(id)
}""")
css=part(nt,'<style>','</style>')[7:]
helpers=part(nt,'const folder=', 'function win(')
common=own('explorateur.js').replace('/* OUTILS */',helpers).replace('/* THEME */',css+own('explorateur.css'))+'\n'+nt
desk='assembly-desktop-ui-v1.js'
desktop=source(desk).replace('if(id==="explorer"){','''if(id==="explorer"&&identityEnabled)
   return mountIdentityExplorer({root:host,assembly,assetId,session,commandId,remote});
  if(id==="explorer"){''')
# Le chemin historique sans Identity Access conserve aussi la consultation à distance.
desktop=desktop.replace('if(hasUsb&&(!identityEnabled||session)){','''if(hasUsb&&remote){
    const reason=doc.createElement("p");
    reason.textContent="En prise en main distante, le branchement et l’éjection des clés USB nécessitent une intervention sur place.";
    host.insertBefore(reason,explorerRoot);
   }
   if(hasUsb&&!remote&&(!identityEnabled||session)){''')
out=Path(sys.argv[1]);out.mkdir(exist_ok=False,parents=True)
def write(n,s):
    (out/n).write_bytes(s.encode());print(n,sha256(s.encode()).hexdigest())
write(desk,desktop)
write('assembly-identity-explorer-ui-v1.js',common)
def wrap(s):return '(()=>{'+re.sub('^export ','',s,flags=re.M)+'\n})();'
modules=part(bank,'const engine=', '// Adaptateur réservé au banc')
modules+='const mountCommon='+wrap(common+'\nreturn mountIdentityExplorer')
modules+='const makeStorage='+wrap(source('storage-core-v1.js')+'\nreturn createStorageCore')
modules+='const adapt='+wrap(source('storage-explorer-adapter-v2.js')+'\nreturn createVolumeExplorerStorage')
assembly=source('assembly-v1.js')
query=part(assembly,'    if(smb&&q.request?.type==="identity.administration")','    if(!smb||!obj(q.request)')
modules+='const reserve='+wrap(source('storage-usb-reserve-v29.js')+'\nreturn {ensureUsbReserve,renewUsbReserveAfterMount}')
modules+=own('recette.js').replace('/* ADMIN_QUERY */',query)
write('EVO-007-Explorateur-RC1.1.html',own('recette.html').replace('/* MODULES */',modules.replace('</script','<\\/script')))
