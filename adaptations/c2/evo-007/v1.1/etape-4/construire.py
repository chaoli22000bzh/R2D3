"""Construit depuis les sorties de l'étape 3 et les sources R2.6.7 vérifiées."""
from pathlib import Path
import sys,runpy,tempfile,hashlib,contextlib,io
here=Path(__file__).resolve().parent
base=here.parent/'etape-3'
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
src,once,strip,wrap=[v[k] for k in ('src','once','strip','wrap')]
name='assembly-app-service-admin-v27.js'
s=src(name)
s=once(s,'section(role.title),identityPort=portChoice(identity,identitySection);\n   if(!identity)', 'section("Identités et accès"),identityPort=portChoice(identity,identitySection);\n   if(!identity)')
s=s.replace('Raccorder Identity Access','Raccorder les identités et les accès')
s=once(s,' let disposed=false',""" const managerCss=`"""+own('style.css')+"""`
 let selected=null,editingInstalled=false,shortcut='',outlet=container
 let disposed=false""")
s=once(s,'container.append(n);return n;', 'outlet.append(n);return n;')
s=once(s,'container.append(nativeRoot)','outlet.append(nativeRoot)')
s=once(s,'activeRole=action==="uninstall"?null:service;',"""selected=service;activeRole=action==="install"?service:null;editingInstalled=true;shortcut='';""")
s=once(s,'protectedFor(bank.serviceDefinitions().identity)});',"""protectedFor(bank.serviceDefinitions().identity)});
   if(['drives','delegation'].includes(shortcut)){const extra=admin.querySelector(':scope > details');if(extra)extra.open=true}""")
s=s[:s.index('  for(const installed of')]+own('gestionnaire.js')+'  outlet=content;\n'+s[s.index('  if(["dns","dhcp"].includes(role.id))'):]
s=once(s,'if(e.type==="convergence.restore"||e.targetId===assetId)render();',"""if(e?.type==="convergence.restore"||e?.targetId===assetId||!canConfigure())render();""")
s=once(s,'if(!canConfigure()){container.append', 'if(!canConfigure()){activeRole=null;shortcut="";notice.textContent="";container.append')
s=once(s,'if(disposed||pending||!canConfigure())return;\n  pending=true;\n  try{','''if(disposed||pending||!canConfigure())return;
  const revision=assembly.getSnapshot().revision;
  pending=true;
  try{''')
s=once(s,'   bank.configureServices(','''   if(revision!==assembly.getSnapshot().revision){notice.textContent="La configuration a changé. Vérifiez le rôle avant de recommencer.";return;}
   bank.configureServices(''')
s=once(s,'   const response=assembly.dispatch','''   if(expectedRevision!==assembly.getSnapshot().revision){notice.textContent="Le serveur a changé. Action annulée.";return;}
   const response=assembly.dispatch''')
s=once(s,'notice.textContent=response.result?.message??response.message;', 'notice.textContent=response.result?.message??response.message??"Action refusée. Vérifiez le serveur et vos droits.";')
out.mkdir(exist_ok=False,parents=True)
def write(n,s):
 b=s.encode();(out/n).write_bytes(b);print(hashlib.sha256(b).hexdigest(),n)
for n,m in prev['mods'].items():write(n,m)
write(name,s)
# Le banc isolé ne remplace jamais les dépendances des modules candidats.
js=prev['js'].split(prev['own']('banc.js'))[0]
js=once(js,'return {mountAssemblyIdentityAdmin}', 'return {mountAssemblyIdentityAdmin,protectedFor}')
js+='const {mountAssemblyIdentityAdmin,protectedFor}=view;\n'
js+=strip(src('c2-modal-v1.js').replace('if(![...doc.querySelectorAll','if(false&&![...doc.querySelectorAll'))
profile=src('asset-profiles.js')
js+=strip(profile[profile.index('const standaloneDhcp='):profile.index('function validAssetDnsServer')])
js+='const normalizeDhcpExclusions='+wrap(src('switch-dhcp-service-v1.js'),'normalizeDhcpExclusions')
js+=strip(src('assembly-standalone-services-ui-v1.js'))+'\n'+strip(s)+'\n'
js+=own('banc.js')
write('EVO-007-V1.1-Etape-4.html',own('banc.html').replace('/* CSS */',src('windows-c2.css')+src('c2-modal-v1.css')).replace('/* JS */',js.replace('</script','<\\/script')))
