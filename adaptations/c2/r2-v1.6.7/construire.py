"""Préparation locale EVO-007. Aucun déploiement."""
from pathlib import Path
import runpy
import argparse
import json
from base64 import b64encode

HERE = Path(__file__).resolve().parent
PARENT = runpy.run_path(str(HERE.parent / "r2-v1.6.6" / "construire.py"))
BASE = PARENT["BASE"]
digest = BASE["digest"]
once = PARENT["once"]
VERSION = "30.1.0+c2.r2v1.6.7-pre.1"
PREFIX = "30.1.0/src/"
ADMIN = "assembly-identity-admin-ui-v1.js"
EXPLORER = "assembly-identity-explorer-ui-v1.js"
DESKTOP = "assembly-desktop-ui-v1.js"
PINS = {
    ADMIN: "ca57f68b5448b134042bcf3c7ac11e3c412812fcfe3ff34fb67939c1fc2b1359",
    EXPLORER: "6cfaecd6194a862e573f4aba40a5f984200df6894e4f1fb63f59ce0b2d3e67d0",
    DESKTOP: "cbde46987bfcd9a8d77e6e70c177d4eac06fcdefd743f72889b3451f8c0f567d",
}


def pinned(folder, name):
    raw = (folder / name).read_bytes().replace(b"\r\n", b"\n")
    if digest(raw) != PINS[name]:
        raise ValueError("Version EVO-007 non validée pour ce banc : " + name)
    return raw.decode()


def inspect_clicks(text):
    start = "   const r=ask('access.evaluateSmb',{...args,operation:write?'write':'read'})"
    i = text.index(start)
    j = text.index("   const why=", i)
    snippet = HERE.parent / "r2-v1.6.6" / "inspection.js"
    return once(text, text[i:j], snippet.read_text(encoding="utf-8"))


def build(lot4, lot5):
    package, old = PARENT["build"]()
    if digest(package) != "7c7735447ce1eb020cec9bf032e01abd02c94da099b780448ae015d4c575a719":
        raise ValueError("Base R2.6.6 inattendue")
    admin = pinned(lot4, ADMIN)
    start = admin.index("function mountOriginalAdmin(")
    current = old[PREFIX + ADMIN].decode()
    current = once(current, "export function mountAssemblyIdentityAdmin(", "function mountOriginalAdmin(")
    # Conserver les imports du module actuel et ses contrôles de sélection.
    if not current.startswith(admin[:start]):
        raise ValueError("Imports incompatibles")
    end = admin.index("function mountLotOne(", start)
    admin = current + "\n" + admin[end:]
    # Les fonctions absentes des consoles (dont les règles de lecteur)
    # restent disponibles pendant la qualification.
    admin = once(admin, " const classic=mountOriginalAdmin(options);", """
 const classic=mountOriginalAdmin(options);
 if(sessionAvailable(options)){
  const details=options.root.ownerDocument.createElement('details');
  const label=options.root.ownerDocument.createElement('summary');
  label.textContent='Fonctions complémentaires et administration classique';
  details.append(label,...options.root.childNodes);
  options.root.append(details);
 }
 function sessionAvailable(o){return o.session&&!o.accountId&&(!o.role||['identity','ad-ds','smb'].includes(o.role))}
""")
    changed = {PREFIX + ADMIN: inspect_clicks(admin).encode(),
               PREFIX + EXPLORER: inspect_clicks(pinned(lot5, EXPLORER)).encode(),
               PREFIX + DESKTOP: pinned(lot5, DESKTOP).encode()}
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
    for name in ("lot4", "lot5", "sortie"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    candidate, files = build(args.lot4, args.lot5)
    args.sortie.mkdir(parents=True, exist_ok=False)
    for key, data in files.items():
        dest = args.sortie / key
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    print(VERSION, "236 ressources inchangées sur 240. SHA-256 en mémoire", digest(candidate))
