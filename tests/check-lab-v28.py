"""Contrôle transitoire des miroirs tant que C2-Lab n'est pas synchronisé."""
import os
import subprocess
from pathlib import Path

# Paires de blobs Git R2D3 24af5c60 et C2-Lab fbcbd9c3, jamais un nom seul.
pending = {
    "identity-access-core.js": ("ad55d72e02b2ec3258e55543314fc77a853c9dc1", "0f3fbdf8eeeef5a00ae2bcef5a4c3c9a6582623e"),
    "asset-profiles.js": ("f69ab3f4f8b012773d1711308335e076c0ed45a4", "574ff394bec3cbe4fb7356fe5fbe7ba1ddf82322"),
    "scan-service-v1.js": ("ee1691f462bb4647e5048555b88e4ce6319f7c29", "5fd51835a76414e24df70a0dd4a9625d267a74aa"),
    "mfc-admin-ui-v1.js": ("d3dff9614e99647ec5d7c9f3ef3709545ff6b813", "bd45c3e725abef42bd185dd05cf81faa683d3d8f"),
    "mfc-admin-ui-v1.css": ("45effd1b1b9e6b7c21e1131202578802faabc878", "1db24c46e03dcd018f16efc7c5913074d89a77dd"),
    "storage-explorer-ui-v1.js": ("6d4a1e0a062a3a3ee5130a0164a00f2b85ccdd66", "b7af84a2342c94f5576022490a685c6ef96e0c3b"),
}

common = {"asset-profiles.js", "scan-service-v1.js", "mfc-admin-ui-v1.js",
          "storage-explorer-adapter-v2.js", "storage-core-v1.js"}
identity = {"identity-access-core.js": "src", "cybernet.json": "scenarios",
            "identity-login-ui-v1.js": "src", "identity-login-ui-v1.css": "src"}
a34 = common | identity.keys() | {"identity-access-host.js", "smb-scan-client-v1.js", "scan-progress-ui-v1.js",
                "mfc-admin-ui-v1.css", "device-journal-v1.js", "r2d3-core.js", "mac-address-v1.js",
                "mac-oui-registry-v1.js", "cloud-scan-client-v1.js", "cloud-core-v1.js"}
storage = common | {"storage-layout-v2.js", "storage-explorer-ui-v1.js", "raid-core.js",
                    "raid-r2d3-adapter.js", "mail-core.js"}


def blob(path):
    return subprocess.check_output(["git", "hash-object", "--no-filters", path], text=True).strip()


deferred = set()
for name in sorted(a34 | storage):
    mirror = "cloud-core-v1/" + name if name == "cloud-core-v1.js" else name
    if name in identity:
        pair = blob(Path("vendor/identity-access-v1", name)), blob(Path("c2-lab/identity-access-v1", identity[name], name))
    else:
        pair = blob(Path("src", name)), blob(Path("c2-lab/r2d3-v1", mirror))
    if pair[0] != pair[1]:
        if pair != pending.get(name):
            raise SystemExit(f"Divergence non prévue pour {name} {pair}")
        deferred.add(name)
        print(f"::warning::Synchronisation C2-Lab reportée pour {name} {pair}")

with open(os.environ["GITHUB_OUTPUT"], "a") as output, open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
    for key, files in [("a34", a34), ("storage", storage)]:
        missing = sorted(deferred & files)
        print(f"{key}={str(not missing).lower()}", file=output)
        if missing:
            print(f"**{key} – contrôle strict différé sur cet événement** pour {', '.join(missing)}. "
                  "Le lancement manuel reste strict. Voir docs/LIVRAISON_V28.md.", file=summary)
