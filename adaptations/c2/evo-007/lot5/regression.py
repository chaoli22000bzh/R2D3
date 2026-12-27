"""Rejoue les scripts antérieurs sur une copie de banc. Aucun fichier du dépôt n’est modifié."""
from tempfile import TemporaryDirectory
from pathlib import Path
import subprocess,sys
base=Path(__file__).resolve().parents[1]
html=Path(sys.argv[1]).read_text(encoding='utf8')
# Recréer uniquement les conditions initiales du lot 4, avec les deux vues communes abonnées.
setup="""snapshot();addPane(assetId);addPane(client)
 get('consoles').open=true
 get('app').firstChild.shadowRoot.getElementById('launchNtfs').click()"""
html=html.replace('snapshot();addPane(assetId);addPane(client)',setup).replace("['account.create',{kind:'local'", """['share.setPermission',{shareId:'share-1',principalId:'group-2',level:'read'}],
    ['account.create',{kind:'local'""")
with TemporaryDirectory() as t:
    bench=Path(t)/'controle.html'
    bench.write_bytes(html.encode())
    for test in sys.argv[2:] or ['lot3/test.py','lot3/partiel.py','lot3/liaison.py','lot4/test.py','lot4/acces.py']:
        if test not in ['lot3/test.py','lot3/partiel.py','lot3/liaison.py','lot4/test.py','lot4/acces.py']:raise ValueError(test)
        # Le banc présente désormais plusieurs fenêtres contenant des listes de fichiers.
        script=(base/test).read_text(encoding='utf8').replace("p.locator('#ntfs')","p.locator('#app #ntfs')").replace("p.wait_for_selector('#ntfs[open]')","p.wait_for_selector('#app #ntfs[open]')")
        runner=Path(t)/'test.py';runner.write_bytes(script.encode())
        print(test,flush=True)
        subprocess.run([sys.executable,str(runner),str(bench)],check=True)
