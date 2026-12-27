"""Construit R2.6.6 hors ligne à partir de R2.6.5."""
import argparse
import json
import runpy
from base64 import b64encode
from pathlib import Path

HERE = Path(__file__).resolve().parent
PARENT = runpy.run_path(str(HERE.parent / "r2-v1.6.5" / "construire.py"))
BASE = PARENT["BASE"]
digest = BASE["digest"]
VERSION = "30.1.0+c2.r2v1.6.6"
PREFIX = "30.1.0/src/"


def once(text, key, replacement):
    if text.count(key) != 1:
        raise ValueError(key)
    return text.replace(key, replacement)


def build():
    package, old = PARENT["build"]()
    if digest(package) != "221ff46e3bd6a4c8b9739cfc6a9c099a736e8f400e8bfecd7ec02e53ce0a94c6":
        raise ValueError("Base R2.6.5 inattendue")
    trace = PREFIX + "pedagogical-trace-v29.js"
    code = old[trace].decode()
    code = once(code, " let c2Bytes=0;", " const segments=new WeakMap();\n let c2Bytes=0;")
    code = once(code, "  let done=false;", "  if(capture?.enter)segments.set(e,capture);\n  let done=false;")
    code = once(code, "   parent.effects.push(effect);", """   const segment=segments.get(parent);
   segment?.enter(parent.effects.length);
   parent.effects.push(effect);""")
    code = once(code, "  }\n  const op=start(spec);if(!op)", """   finally{segment?.leave();}
  }
  const op=start(spec);if(!op)""")
    code = once(code, " const before=collect();", """ if(kind==="smb")return smbSegments(collect);
 const before=collect();""")
    code = once(code, ' if((a==="identity.query"&&', """ const simulation=a==="identity.query"&&cmd==="access.evaluateSmb"&&["read","write"].includes(args.operation);
 if(simulation||(a==="identity.query"&&""")
    code = once(code, "  return Object.assign(()=>({v:1,access:target})",
                """  if(simulation)target.simulation=args.operation;
  return Object.assign(()=>({v:1,access:target})""")
    code += "\n" + (HERE / "smb.mjs").read_text(encoding="utf-8")
    changed = {trace: code.encode()}
    manifest = BASE["MANIFEST"]
    doc = json.loads(old[manifest])
    for key, data in changed.items():
        [entry] = [f for f in doc["files"] if "30.1.0/" + f["path"] == key]
        if entry["sha256"] != digest(old[key]):
            raise ValueError(key)
        entry.update(sha256=digest(data), size=len(data))
    doc["localBuild"].update(id=VERSION, previousManifestSha256=digest(old[manifest]),
                             changed=[k.split("/", 1)[1] for k in changed])
    changed[manifest] = (json.dumps(doc, ensure_ascii=False, indent=2) + "\n").encode()

    def patch(m):
        data = changed.get(m[1].decode())
        if data is None:
            return m[0]
        return b"'" + m[1] + b"'=>['" + digest(data).encode() + b"','" + b64encode(data) + b"'],"

    candidate = BASE["LINE"].sub(patch, package)
    files = BASE["resources"](candidate)
    if files != {**old, **changed} or sum(old[k] != files[k] for k in old) != 2:
        raise ValueError("Périmètre inattendu")
    return candidate, files


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sortie", type=Path)
    folder = parser.parse_args().sortie
    package, files = build()
    if folder:
        folder.mkdir(parents=True, exist_ok=False)
        (folder / "parc-3010.php").write_bytes(package)
        for key, data in files.items():
            dest = folder / key
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(data)
    print(VERSION, "240 ressources vérifiées, 238 inchangées", digest(package))
