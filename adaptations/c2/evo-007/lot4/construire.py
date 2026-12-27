"""Construit un module candidat isolé et un banc local hors ligne. Aucun déploiement."""
from extension import extend
from pathlib import Path
from hashlib import sha256
import argparse, json, re

HERE = Path(__file__).resolve().parent
BASE = HERE.parents[1] / 'r2-v1.5'
DIST = HERE.parents[3] / 'distribution/portails/30.1.0'
index = {k:(h,s) for h,s,k in (l.split(' ',2) for l in (BASE/'ressources.txt').read_text().splitlines())}

def source(path):
    key = '30.1.0/' + path
    digest, kind = index[key]
    p = BASE/'sources'/key if kind=='local' else DIST/path
    b = p.read_bytes()
    if sha256(b).hexdigest()!=digest:
        b = b.replace(b'\r\n',b'\n')
    if sha256(b).hexdigest()!=digest:
        raise ValueError(path)
    return b.decode()

def read(name):
    return (HERE/name).read_text(encoding='utf8')

name = 'assembly-identity-admin-ui-v1.js'
original = source('src/'+name)
marker = 'export function mountAssemblyIdentityAdmin('
if original.count(marker)!=1:
    raise ValueError(marker)
lot1=HERE.parent/'lot1'
ad=(lot1/'ad.js').read_text(encoding="utf8")
if sha256(ad.encode()).hexdigest()!='e78ea92627743e134605a20dd3c37b3e7356c3d894a66d616a393f1d0569fb6f':
    raise ValueError("Le lot 1 ne correspond plus à la RC1 validée")
local=(HERE.parent/'lot2/local.js').read_text(encoding="utf8")
if sha256(local.encode()).hexdigest()!='16b3230af94cbe445b8a7af766a43eb8038864c743bc8489579f164649fade5b':
    raise ValueError("Le lot 2 ne correspond plus à la RC1.1 validée")
candidate = '\n'.join([original.replace(marker,'function mountOriginalAdmin('),
                       ad.replace(marker,'function mountLotOne('),local.replace(marker,'function mountLotTwo('),extend((HERE.parent/'lot3/ntfs.js').read_text(encoding='utf8'),read)])
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('destination',type=Path)
out=parser.parse_args().destination
out.mkdir(parents=True,exist_ok=False)
(out/name).write_bytes(candidate.encode())

def inline(code, names):
    return '(()=>{\n'+re.sub(r'^export ', '',code,flags=re.M)+'\nreturn {'+names+'};})()'

core=source('vendor/identity-access-v1/identity-access-core.js')
trace=source('src/pedagogical-trace-v29.js')
scenario=source('vendor/identity-access-v1/cybernet.json')
assembly=source('src/assembly-v1.js')
admin_query=assembly[assembly.index('    if(smb&&q.request?.type==="identity.administration")'):assembly.index('    if(!smb||!obj(q.request)')]
ui=source('src/c2-modal-v1.js')+'\n'+source('src/asset-name-order.js')+'\n'+re.sub('^import .*$', '',candidate,flags=re.M)
js='const engine='+inline(core,'createIdentityAccessEngine,restoreIdentityAccessEngine')+';\nconst traces='+inline(trace,'createPedagogicalTrace')+';\nconst view='+inline(ui,'mountAssemblyIdentityAdmin')+';\nconst scenario='+scenario+';\n'+read('recette.js').replace('/* ADMIN_QUERY */',admin_query)
html=read('recette.html').replace('/* MODULES */',js.replace('</script','<\\/script'))
(out/'EVO-007-SMB-RC1.html').write_bytes(html.encode())
print('Module candidat',sha256(candidate.encode()).hexdigest())
