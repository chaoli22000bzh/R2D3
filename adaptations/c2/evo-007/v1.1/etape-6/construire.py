"""Construit depuis les sorties de l'étape 5 et les sources R2.6.7 vérifiées."""
from pathlib import Path
import sys,runpy,tempfile,hashlib,contextlib,io
here=Path(__file__).resolve().parent
base=here.parent/'etape-5'
ref,out=Path(sys.argv[1]),Path(sys.argv[2])
def own(n):return (here/n).read_text(encoding='utf-8')
for line in (base/'SHA256SUMS.txt').read_text().splitlines():
 sha,name=line.split()
 if hashlib.sha256((base/name).read_bytes().replace(b'\r\n',b'\n')).hexdigest()!=sha:raise ValueError(name)
with tempfile.TemporaryDirectory() as tmp,contextlib.redirect_stdout(io.StringIO()):
 args=sys.argv
 try:
  sys.argv=['construire.py',str(ref),str(Path(tmp)/'rc1')]
  prev=runpy.run_path(str(base/'construire.py'))
 finally:sys.argv=args
v=prev['v']
once,strip=[v[k] for k in ('once','strip')]
js=prev['js']
mods=prev['mods'].copy()
name=v['admin']
old=mods[name]
s=once(old,'role=null,complements=false','role=null,remote=false,complements=false')
s=once(s,'let driveDraft=null,activeShare="";','let activeShare="";')
a=s.index('  const rules=section("Lecteurs réseau")')
b=s.index('function mountDomainConsole',a)
s=s[:a]+""" }
 const drives=(!role||role==='smb')?mountDriveRules(root.appendChild(el('div')),{assembly,assetId,session,commandId,remote}):null
 if(role==='smb'&&complements){
  body.remove();notice.remove();root.querySelector('h3')?.remove()
  return {destroy(){drives.destroy();root.replaceChildren()}}
 }
 const unsub=assembly.subscribe(refresh);refresh();return {destroy(){drives?.destroy();unsub();root.replaceChildren();}};
}
"""+once(own('lecteurs.js'),'/* STYLE */',own('style.css'))+'\n'+s[b:]
mods[name]=s
js=once(js,strip(old),strip(s))
js=once(js,prev['own']('banc.js'),own('banc.js'))
out.mkdir(exist_ok=False,parents=True)
def write(n,s):
 b=s.encode();(out/n).write_bytes(b);print(hashlib.sha256(b).hexdigest(),n)
for n,m in mods.items():write(n,m)
write('EVO-007-V1.1-Etape-6.html',own('banc.html').replace('/* JS */',js.replace('</script','<\\/script')))
