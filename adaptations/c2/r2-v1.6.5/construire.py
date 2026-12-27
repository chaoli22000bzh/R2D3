"""Construit R2.6.5 hors ligne à partir du module livré dans C² R2.6.4."""
import argparse
import json
import runpy
from base64 import b64encode
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = runpy.run_path(str(HERE.parent / "r2-v1.6.2" / "construire.py"))
digest = BASE["digest"]
VERSION = "30.1.0+c2.r2v1.6.5"
PREFIX = "30.1.0/src/"


def splice(text, start, end, replacement):
    if text.count(start) != 1:
        raise ValueError(start)
    a = text.index(start)
    return text[:a] + replacement + text[text.index(end, a):]


def build():
    package, old = BASE["build"]()
    if digest(package) != "992ccd9bd396856d808867adb88cfda74d0abf8b9dbdfd92eaf77f60163a7278":
        raise ValueError("Base R2.6.4 inattendue")
    service = PREFIX + "assembly-app-service-admin-v27.js"
    admin = PREFIX + "assembly-identity-admin-ui-v1.js"
    trace = PREFIX + "pedagogical-trace-v29.js"
    # serverRoles contrôle déjà l’éligibilité. Le second calcul utilisait une variable hors portée.
    roles = splice(old[service].decode(), "   const eligible=hostedServer(a,", " const domain=assembly.query", "  ")
    ui = splice(old[admin].decode(), "   const osec=section(", "   const dsec=section(",
                (HERE / "ou.js").read_text(encoding="utf-8"))
    code = old[trace].decode()
    start = code.index("function collectIdentityRows(")
    part = splice(code[start:], " for(const x of i.folders){", "function c2R2Begin(",
                  " collectNtfsRows(i,cmd,args,put);\n}\n" + (HERE / "ntfs.mjs").read_text(encoding="utf-8") + "\n")
    code = code[:start] + part
    anchor = r"ntfs\.(setPermission|removePermission)"
    if code.count(anchor) != 1:
        raise ValueError(anchor)
    code = code.replace(anchor, anchor[:-1] + "|disableInheritance|enableInheritance)")
    changed = {service: roles.encode(), admin: ui.encode(), trace: code.encode()}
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
    if files != {**old, **changed} or sum(old[k] != files[k] for k in old) != 4:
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
    print(VERSION, "240 ressources vérifiées, 236 inchangées", digest(package))
