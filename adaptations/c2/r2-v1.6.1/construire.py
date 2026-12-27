"""Construit le candidat C² R2.6.1 hors ligne, sur la référence immuable R2 v1.5."""
from pathlib import Path
from base64 import b64decode, b64encode
from hashlib import sha256
import argparse
import json
import re
import runpy

HERE = Path(__file__).resolve().parent
BASE = HERE.parent / "r2-v1.5"
JS = "30.1.0/src/assembly-v1.js"
MANIFEST = "30.1.0/manifest.json"
LINE = re.compile(rb"^'([^']+)'=>\['([a-f0-9]{64})','([A-Za-z0-9+/=]+)'\],$", re.M)
VERSION = "30.1.0+c2.r2v1.6.1"


def digest(data):
    return sha256(data).hexdigest()


def replace_once(text, anchor, added):
    if text.count(anchor) != 1:
        raise ValueError(f"Point de raccordement inattendu : {anchor}")
    return text.replace(anchor, added + anchor)


def resources(package):
    result = {}
    for key, expected, encoded in LINE.findall(package):
        name = key.decode()
        data = b64decode(encoded, validate=True)
        if name in result or digest(data) != expected.decode():
            raise ValueError(name)
        result[name] = data
    if len(result) != 240:
        raise ValueError("Nombre de ressources inattendu")
    return result


def build():
    package = runpy.run_path(str(BASE / "construire.py"))["build"]()
    previous = resources(package)
    helper = (HERE / "machine-memberships.mjs").read_text(encoding="utf-8")
    code = replace_once(previous[JS].decode(), "export function createAssembly(",
                        helper.replace("export function ", "function ", 1) + "\n")
    block = """    if(smb&&q.request?.type==="domain.machineMemberships"){
     return readDomainMachineMemberships(q.request,{
      query, machines:definition.identity.machines, profileFor, exportIdentity:()=>smb.exportIdentity()
     });
    }
"""
    code = replace_once(code, '    if(smb&&q.request?.type==="identity.machine"){', block)
    changed = {JS: code.encode()}
    manifest = json.loads(previous[MANIFEST])
    [entry] = [f for f in manifest["files"] if f["path"] == "src/assembly-v1.js"]
    if entry["sha256"] != digest(previous[JS]):
        raise ValueError("Mauvaise version de l'assemblage")
    entry.update(sha256=digest(changed[JS]), size=len(changed[JS]))
    manifest["localBuild"].update(id=VERSION, previousManifestSha256=digest(previous[MANIFEST]),
                                  changed=[entry["path"]])
    changed[MANIFEST] = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()

    def patch(match):
        name = match[1].decode()
        if name not in changed:
            return match[0]
        data = changed[name]
        return b"'" + match[1] + b"'=>['" + digest(data).encode() + b"','" + b64encode(data) + b"'],"

    candidate = LINE.sub(patch, package)
    files = resources(candidate)
    if files != {**previous, **changed}:
        raise ValueError("Modification hors périmètre")
    return candidate, files


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sortie", type=Path, help="Nouveau dossier local de test")
    args = parser.parse_args()
    package, files = build()
    if args.sortie:
        args.sortie.mkdir(parents=True, exist_ok=False)
        (args.sortie / "parc-3010.php").write_bytes(package)
        for key, data in files.items():
            dest = args.sortie / key
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
    print(VERSION, "240 ressources vérifiées, 238 inchangées")
    print("SHA-256 parc-3010.php", digest(package))
