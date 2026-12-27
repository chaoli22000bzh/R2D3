"""Étape 3. Construit les modules candidats et un banc autonome sans toucher à la référence."""
from pathlib import Path
import sys,runpy,tempfile,hashlib,contextlib,io
here=Path(__file__).resolve().parent
base=here.parent/'etapes-1-2'
ref,out=Path(sys.argv[1]),Path(sys.argv[2])
def own(n):return (here/n).read_text(encoding='utf-8')
for line in (base/'SHA256SUMS.txt').read_text().splitlines():
 sha,name=line.split()
 if hashlib.sha256((base/name).read_bytes().replace(b'\r\n',b'\n')).hexdigest()!=sha:raise ValueError(name)
with tempfile.TemporaryDirectory() as tmp,contextlib.redirect_stdout(io.StringIO()):
 args=sys.argv
 try:
  sys.argv=['construire.py',str(ref),str(Path(tmp)/'rc1')]
  v=runpy.run_path(str(base/'construire.py'))
 finally:sys.argv=args
once,strip,mods,desk,session=[v[k] for k in ('once','strip','mods','desk','session')]
s=mods[session]
s=once(s,'onSession=()=>{}','onFeedback=()=>{},onSession=()=>{}')
s=once(s,"function say(msg,bad=false){","function say(msg,bad=false){onFeedback(msg,bad);")
s=once(s,' *{box-sizing:border-box}', ''' *{box-sizing:border-box}
 section.compact{border:none!important;padding:0!important;margin:0!important}
 section.compact>header, section.compact>main{display:none}
 ''')
s=once(s,'return {destroy(){disposed=true;',"""return {
  compact(value){
   ui.querySelector('section').classList.toggle('compact',value)
   if(value){secret.value='';account.value='';sessions.value='';say('');refresh()}
  },
  focusChoice(){(sessions.disabled?account:sessions).focus()},
  requestClose(){$('close').click()},
  destroy(){disposed=true;""")
d=mods[desk]
native=next(line for line in d.splitlines() if 'desktop=new window.C2Windows11' in line)
new=own('bureau.js').replace('  /* MONTAGE NATIF */',native)
d=once(d,' function refresh(){',' if(identityEnabled){\n'+new+' }\n function refresh(){')
js=v['js']
js=once(js,strip(mods[session]),strip(s))
js=once(js,strip(mods[desk]),strip(d))
js=once(js,v['own']('banc.js'),own('banc.js'))
# Les applications réseau ne sont pas incluses dans le banc mono-fichier.
js=once(js,'const mountAssemblyIpScanner=null,mountAssemblyVpnClient=null,mountAssemblyWebBrowser=null,mountAssemblyWindowsNetwork=null;', '''function demoApp({root}){
 root.style.padding='18px'
 root.textContent='Cette application est disponible dans R2D3. Ce banc permet de tester sa fenêtre et la barre des tâches.'
}
const mountAssemblyIpScanner=demoApp,mountAssemblyVpnClient=demoApp,mountAssemblyWebBrowser=demoApp,mountAssemblyWindowsNetwork=demoApp;''')
mods[session]=s;mods[desk]=d
out.mkdir(exist_ok=False,parents=True)
def write(n,s):
 b=s.encode();(out/n).write_bytes(b);print(hashlib.sha256(b).hexdigest(),n)
for n,s in mods.items():write(n,s)
write('EVO-007-V1.1-Etape-3.html',own('banc.html').replace('/* CSS */',v['src']('windows-c2.css')).replace('/* JS */',js.replace('</script','<\\/script')))
