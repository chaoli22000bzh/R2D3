"""Construit uniquement une vue temporaire de recette à partir de la RC1 et du parc R2.6.6."""
from pathlib import Path
from hashlib import sha256
import sys

here = Path(__file__).parent
rc, parent, candidate, output = map(Path, sys.argv[1:])
source = rc.read_bytes().replace(b"\r\n", b"\n")
if sha256(source).hexdigest() != "ca57f68b5448b134042bcf3c7ac11e3c412812fcfe3ff34fb67939c1fc2b1359":
    raise ValueError("Module lot 4 RC1 inattendu")
text = source.decode()
def original(root):
    path = root / "30.1.0/src/assembly-identity-admin-ui-v1.js"
    return path.read_text(encoding="utf-8").replace("export function mountAssemblyIdentityAdmin(", "function mountOriginalAdmin(")
old = original(parent)
if text.count(old) != 1:
    raise ValueError("Socle historique introuvable")
text = text.replace(old, original(candidate))
i = text.index("   const r=ask('access.evaluateSmb'")
j = text.index("   const why=", i)
with output.open("x", encoding="utf-8", newline="\n") as out:
    out.write(text[:i] + (here / "inspection.js").read_text(encoding="utf-8") + text[j:])
