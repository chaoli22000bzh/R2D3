"""Préversion locale avec le périmètre des ressources RC1 et les sources autonomes."""
from pathlib import Path
import sys,zipfile
here=Path(__file__).resolve().parent
site,dist,example,dest=map(Path,sys.argv[1:])
with zipfile.ZipFile(dest,'x',zipfile.ZIP_DEFLATED) as z:
 for src in sorted(dist.rglob('*')):
  if not src.is_file():continue
  name=src.relative_to(dist)
  if str(name) in ('manifest.json','package.json'):continue
  f=site/name
  if not f.is_file() and name.name=='LICENSE':f=src
  if not f.is_file():raise FileNotFoundError(name)
  z.write(f,'site/'+name.as_posix())
 for n in ('demarrer.py','ESSAI.txt'):z.write(here/n,n)
 z.write(example,'Parc-CyberNet-RC2.json')
