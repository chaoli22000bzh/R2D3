"""Reconstitue la distribution C² depuis les ressources versionnées, hors réseau."""
from hashlib import sha256
from pathlib import Path
from base64 import b64encode
import argparse

ROOT = Path(__file__).resolve().parent
DIST = ROOT.parents[2] / "distribution" / "portails" / "30.1.0"
EXPECTED = "af05ba2a2d339a19a25303ccf723363b0aa944d55e2f694af584a141d73275b4"


def build():
    rows = []
    seen = set()
    for line in (ROOT / "ressources.txt").read_text(encoding="utf-8").splitlines():
        digest, source, key = line.split(" ", 2)
        if key in seen or ".." in key or "'" in key or key.startswith("/"):
            raise ValueError(key)
        seen.add(key)
        if source == "local":
            path = ROOT / "sources" / key
        elif source == "dist" and key.startswith("30.1.0/"):
            path = DIST / key[7:]
        else:
            raise ValueError(key)
        data = path.read_bytes()
        if sha256(data).hexdigest() != digest:
            # Git pour Windows peut convertir les fins de ligne à l'extraction.
            data = data.replace(b"\r\n", b"\n")
            if sha256(data).hexdigest() != digest:
                raise ValueError(f"Empreinte incorrecte pour {key}")
        rows.append(f"'{key}'=>['{digest}','".encode() + b64encode(data) + b"'],\n")
    template = (ROOT / "parc.php.in").read_bytes()
    result = template.replace(b"@@RESSOURCES@@", b"".join(rows))
    if len(rows) != 240 or sha256(result).hexdigest() != EXPECTED:
        raise ValueError("Distribution différente de la version validée")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sortie", type=Path, help="Nouveau fichier local facultatif")
    args = parser.parse_args()
    package = build()
    if args.sortie:
        with args.sortie.open("xb") as target:
            target.write(package)
    print("PASS 240 ressources, parc-3010.php", EXPECTED)
