"""Construit depuis les sorties de l'étape 4 et les sources R2.6.7 vérifiées."""
from pathlib import Path
import sys,runpy,tempfile,hashlib,contextlib,io
here=Path(__file__).resolve().parent
base=here.parent/'etape-4'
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
mods={**prev['prev']['mods'],prev['name']:prev['s']}
for name in [v['admin'],v['explorer']]:
 old=mods[name]
 a=old.index('function mountNtfs(')
 b=old.index('const unsubscribe=assembly.subscribe(()=>sync())',a)
 s=old[a:b]
 s=once(s,'commandId,smbClientSessionId','commandId,remote=false,smbTests=false')
 s=s[:s.index(' const client=!reason')]+s[s.index(' return {pc,ad,ids,dirs,reason,'):]
 s=s[:s.index('  client:clientHost')]+s[s.index('  shares:reason?'):]
 s=s[:s.index(' client=s.client')]+s[s.index(' folders.clear()'):]
 s=once(s,'let client\n','')
 s=once(s,'</style><button id="launchNtfs"',own('style.css')+'</style><button id="launchNtfs"')
 s=once(s,'if(changed&&opened().length){abandon(s);return false}',"""if(changed&&opened().some(d=>d!==popup)){abandon(s);return false}""")
 s=once(s,' if(changed)adopt(s)',' if(changed)adopt(s)\n updateTests(changed)')
 proof=s[s.index('   const args={sessionId:client.id,shareId:selected}'):s.index('   const why=({share_insufficient_permission:')]
 s=s[:s.index("$('client').onclick=")]+once(own('tests-smb.js'),'   /* PREUVE_R2 */',proof)+s[s.index("$('launchNtfs').onclick="):]
 s=once(s,'if(!frame.open||disposed||busy)return false','if(disposed||busy)return false\n if(!frame.open){updateTests();return false}')
 m=old[:a]+s+'updateTests()\n'+old[b:]
 if name==v['admin']:
  m=m[:m.index('  // La vue distante ne délègue')]+"""  stops.push(show(mountNtfs,{...options,smbTests:true}))
 }
 """+m[m.index('// Les règles de lecteurs et la délégation restent accessibles'):]
 js=once(js,strip(old),strip(m))
 mods[name]=m
js=once(js,prev['own']('banc.js'),own('banc.js'))
out.mkdir(exist_ok=False,parents=True)
def write(n,s):
 b=s.encode();(out/n).write_bytes(b);print(hashlib.sha256(b).hexdigest(),n)
for n,m in mods.items():write(n,m)
write('EVO-007-V1.1-Etape-5.html',own('banc.html').replace('/* CSS */',v['src']('windows-c2.css')+v['src']('c2-modal-v1.css')).replace('/* JS */',js.replace('</script','<\\/script')))
