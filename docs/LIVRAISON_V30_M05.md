# V30 M05 : succession des obligations de miroir

Le workflow navigateur obligatoire utilise exclusivement le lanceur local G5. Le candidat ne dépend plus d'un checkout de laboratoire, de ses drapeaux, ni d'un serveur externe. Les déclencheurs de branches précédents sont conservés ; l'absence de filtre de chemins évite d'omettre une ressource transitive, un test, un manifeste ou un script.

## Archives (non obligatoires)

Les scripts historiques tests/browser-smoke.mjs, tests/browser-storage-v2.mjs, tests/check-lab-v28.py et le mode lab de tests/convergence-a34.mjs restent intacts au SHA d29f3d666f5dbf2c487d055acb0b99193cfe39a8 et dans le candidat. Référence figée : https://github.com/chaoli22000bzh/R2D3/tree/d29f3d666f5dbf2c487d055acb0b99193cfe39a8/tests . Seul le mode native A3.4 est appelé par les recettes obligatoires. L'ancien workflow navigateur est conservé à https://github.com/chaoli22000bzh/R2D3/blob/d29f3d666f5dbf2c487d055acb0b99193cfe39a8/.github/workflows/browser.yml . Le workflow recette-v28.yml reste manuel et explicitement historique : ni G5 ni la future M07 ne doivent le sélectionner comme recette V30.

La matrice des 24 paires conserve les 19 contrôles A3.4 et les 10 Storage (5 communs). Le nouveau contrôle vérifie les sources locales au SHA de distribution 686addde327f92bbcd7418b1ae0fe940b7c3b04d, le manifeste immuable 30.0.0 et les témoins métier existants. La parité locale ne signifie pas que les anciens miroirs sont devenus identiques. Les six écarts V29 ne deviennent pas des exceptions V30.

## Prévalidation G5

Depuis un clone R2D3 propre, historique Git disponible, Node 22 et Playwright 1.58.2/Chromium déjà installés : `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/prevalidate-g5-v30.ps1`. Le même lanceur Node est utilisé par le workflow. Il démarre ses serveurs locaux 8766/3000, refuse les ports occupés et s'arrête dès le premier processus en échec. Aucun npm test global, aucune M07. Les rapports statiques sont écrits dans un répertoire temporaire annoncé. Un résultat positif local reste soumis à validation du coordinateur. Aucun test non exécuté ne doit être considéré comme réussi.
