"""Construit un candidat de recette hors dépôt à partir du paquet RC1 vérifié."""
from pathlib import Path
import base64, hashlib, json, re, sys
HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[3]
SHA='41f3a2393d0139ac357c040b30664b251c3f23b3dddbcc9b0567daec1a5ec8b5'
LINE=re.compile(rb"'([^']+)'=>\['([a-f0-9]{64})','([^']+)'\],")
def digest(b):return hashlib.sha256(b).hexdigest()
def decode(raw):
 files={}
 for key,h,b in LINE.findall(raw):
  name=key.decode()
  data=base64.b64decode(b,validate=True)
  if digest(data)!=h.decode() or name in files:raise ValueError(name)
  files[name]=data
 if len(files)!=240:raise ValueError(len(files))
 return files
def build(source,out):
 raw=source.read_bytes()
 if digest(raw)!=SHA:raise ValueError('Paquet RC1 non conforme')
 files=decode(raw)
 manifest='30.1.0/manifest.json'
 doc=json.loads(files[manifest])
 changed={}
 ui='assembly-identity-session-ui-v1.js'
 for module in ['assembly-v1','assembly-app-service-admin-v27','assembly-desktop-ui-v1','assembly-identity-admin-ui-v1','assembly-identity-explorer-ui-v1','assembly-identity-session-ui-v1','general-app-v28']:
  path='src/'+module+'.js'
  key='30.1.0/'+path
  data=(ROOT/path).read_bytes().replace(b'\r\n',b'\n')
  if files[key]==data:continue
  [item]=[f for f in doc['files'] if f['path']==path]
  if item['sha256']!=digest(files[key]):raise ValueError(path)
  item.update(sha256=digest(data),size=len(data))
  changed[key]=data
  edge={'from':path,'reference':'./'+ui,'to':'src/'+ui}
  if edge not in doc['imports'] and ('"./'+ui+'"').encode() in data:doc['imports'].append(edge)
 if len(changed)!=5:raise ValueError(list(changed))
 doc['localBuild'].update(id='30.1.0+c2.r2v1.6.7-rc.2-candidat',previousManifestSha256=digest(files[manifest]),changed=[k.split('/',1)[1] for k in changed])
 changed[manifest]=(json.dumps(doc,ensure_ascii=False,indent=2)+'\n').encode()
 def patch(m):
  data=changed.get(m[1].decode())
  if data is None:return m[0]
  return b"'"+m[1]+b"'=>['"+digest(data).encode()+b"','"+base64.b64encode(data)+b"'],"
 candidate=LINE.sub(patch,raw)
 if decode(candidate)!={**files,**changed}:raise ValueError('Paquet incohérent')
 out.mkdir(parents=True,exist_ok=False)
 for key,data in decode(candidate).items():
  p=out/key;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
 (out/'parc-3010.php').write_bytes(candidate)
 print(digest(candidate),' parc-3010.php')
if __name__=='__main__':build(*map(Path,sys.argv[1:]))
