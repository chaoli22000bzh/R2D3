"""Raccordement EVO-007 à R2.6.6. Construction hors ligne."""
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
VERSION = "30.1.0+c2.r2v1.6.7-rc.1"
PREFIX = "30.1.0/src/"
ADMIN = "assembly-identity-admin-ui-v1.js"
EXPLORER = "assembly-identity-explorer-ui-v1.js"
DESKTOP = "assembly-desktop-ui-v1.js"
PINS = {
    ADMIN: "ca57f68b5448b134042bcf3c7ac11e3c412812fcfe3ff34fb67939c1fc2b1359",
    EXPLORER: "4799f3046a34941cb44d0712c50b68b0f06ea5d05950b613c92429fd82cb6b61",
    DESKTOP: "3250e21129f7a18b62904555f8ffe37825f1805421f11ba6e0a85daf81838fd5",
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
    current = once(current, 'accountId,role=null}', 'accountId,role=null,complements=false,protectedLocalObjects=[]}')
    current = once(current, 'if(visible)body.append(d);', """if(visible&&(!complements||["Lecteurs réseau","Rôles administratifs"].includes(title)))body.append(d);""")
    current = once(current, 'principal=select(principals)', """principal=select(principals.filter(([id])=>!protectedLocalObjects.some(o=>o.type==="account"&&o.id===id)))""")
    current = once(current, 'function command(type,params){', """function command(type,params){
  const target=type.startsWith('account.')?params.accountId:type.startsWith('administrator.')?params.principalId:null
  if(target&&protectedLocalObjects.some(o=>o.type==='account'&&o.id===target)){
   notice.textContent='Ce compte local est protégé.';return
  }
 """)
    domain = admin[admin.index("function mountDomainConsole("):admin.index("// Lot 2.")]
    domain = once(domain, 'return {domain,actor,objects,edges,blocked};', """
  const memberships=blocked?[]:q('domain.machineMemberships',{sourceMachineId:assetId,actorSessionId:session.id})?.items||[];
  return {domain,actor,objects,edges,blocked,memberships};""")
    domain = once(domain, 'state.blocked,state.domain,', 'state.blocked,state.domain,state.memberships,')
    domain = once(domain, '<p>Ordinateurs du parc. La liste ne précise pas leur appartenance actuelle au domaine.</p>',
                  '<p data-current-ou role="status"></p>')
    domain = once(domain, ' }\n function edit(k,o)', (HERE/'ordinateurs.js').read_text(encoding="utf-8")+' }\n function edit(k,o)')
    local = admin[admin.index("function mountLocal("):admin.index("// Adaptation de présentation.")]
    ntfs = admin[admin.index("function mountNtfs("):]
    admin = "\n".join([current,domain,local,ntfs,(HERE/'liaison.js').read_text(encoding="utf-8")])
    desktop = once(pinned(lot5, DESKTOP), "app.mount({root:host,assembly,assetId,session,commandId})",
                   "app.mount({root:host,assembly,assetId,session,commandId,remote})")
    changed = {PREFIX + ADMIN: inspect_clicks(admin).encode(),
               PREFIX + EXPLORER: inspect_clicks(pinned(lot5, EXPLORER)).encode(),
               PREFIX + DESKTOP: desktop.encode()}
    for name in ['assembly-app-service-admin-v27.js','general-app-v28.js']:
        key = PREFIX + name
        code = once(old[key].decode(), 'import {mountAssemblyIdentityAdmin}', 'import {mountAssemblyIdentityAdmin,protectedFor}')
        if name.startswith('assembly'):
            code = once(code, 'commandId,session,role});',
                        'commandId,session,role,protectedLocalObjects:protectedFor(bank.serviceDefinitions().identity)});')
        else:
            code = once(code, 'mount:mountAssemblyIdentityAdmin}', 'mount:args=>mountAssemblyIdentityAdmin({...args,protectedLocalObjects:protectedFor(definitions.identity)})}')
            code = once(code, 'accountId:reference.id});','accountId:reference.id,protectedLocalObjects:protectedFor(bank.serviceDefinitions().identity)});')
        changed[key] = code.encode()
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
    if files != {**old, **changed} or sum(old[k] != files[k] for k in old) != 6:
        raise ValueError("Périmètre inattendu")
    return candidate, files


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("lot4", "lot5", "sortie"):
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    candidate, files = build(args.lot4, args.lot5)
    args.sortie.mkdir(parents=True, exist_ok=False)
    (args.sortie / "parc-3010.php").write_bytes(candidate)
    for key, data in files.items():
        dest = args.sortie / key
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(data)
    print(VERSION, "234 ressources inchangées sur 240. SHA-256 en mémoire", digest(candidate))
