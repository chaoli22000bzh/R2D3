# Convergence fonctionnelle V26

[Contrat C2](https://github.com/chaoli22000bzh/C2/blob/main/docs/CONTRAT_CONVERGENCE_PARC_USERS_D3_V26.md)

La branche `feat/v26-parc-users-d3` part de `2c2693d7c0706bb1fcf76019de4e7747b3e3179c`, base réseau provisoire autorisée par la coordination le 7 décembre 2026.

| Source des composants | Révision figée |
| --- | --- |
| Users | `ab82fd84bf16565d65849ba5208d7cad0903161b` |
| Parc V1.0.4 | `aac09f21a378134e4037454425fccc551a2172c7` |
| D3 V1.0.4 | `6141829ce7cb7f202a6c5c75741e419a02af751a` |

Les sources importées correspondent octet pour octet aux fichiers homologues des trois distributions autonomes héritées de la base réseau. Le scénario du banc commun reprend la définition initiale du banc Parc. Il passe par le registre et l'assemblage canoniques.

Premier lot vérifié sous Node 24.22.3 avec `node --test tests/{users-*,parc-v1,d3-core-v1}.test.mjs` sous Bash. Les 35 tests passent, dont 15 scénarios D3 sous Node natif. La campagne réseau de référence reste celle du socle.
