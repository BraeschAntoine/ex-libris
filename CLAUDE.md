# ex-libris

- Un travail est terminé quand `bash scripts/check.sh` passe. La CI lance le même script sur chaque PR.
- Quand tu ajoutes une stack ou des tests, branche leurs commandes dans `scripts/check.sh`, sinon ni le hook de fin de tour ni la CI ne les verront.
- N'affaiblis pas un test ou un contrôle pour le faire passer : ils servent à relire un travail que personne n'a suivi en direct. S'il te semble faux, dis-le et explique ce qui te bloque.
- La fusion des PR revient au propriétaire du dépôt, car c'est sa seule relecture avant `main`.
- Laisse les fichiers `.env` fermés, car leur contenu resterait dans la transcription. Le dépôt est public : documente les variables dans `.env.example`, avec des valeurs factices.
- Les tests de `tests/acceptance/` définissent ce qui est attendu : ne les modifie qu'avec l'accord explicite du propriétaire.
- Les notices BnF ont des trous (Lastman est absent, Les Rois maudits incomplet) : un import doit toujours pouvoir être complété à la main.
- À la BnF, le code-barres d'un vieux livre n'est trouvé qu'avec `bib.fuzzyISBN`, car la notice ne porte que l'ISBN à 10 chiffres.
- Avant de travailler sur l'interface, lance `npx skills@1.12.2 install` si `.claude/skills/design-taste-frontend` manque : ce skill pèse 122 Mo, donc seul `skills-lock.json` est commité. Un seul skill mène la direction visuelle d'un écran, car Impeccable et Taste se contredisent parfois.
- `npm run dev` lance l'appli complète sur http://localhost:8787, connectée d'office. `AUTH_LOCALE` ne doit exister que dans `scripts/dev.sh`, car elle remplace la connexion Cloudflare Access.
- Le catalogue de la BnF met souvent 15 à 50 secondes pour une série : ce n'est pas un bug, ne raccourcis pas le délai d'attente.
- Chaque fusion dans `main` publie une image que le VPS installe seul (`deploy/vps/README.md`). Les migrations s'appliquent au démarrage : n'en modifie jamais une déjà fusionnée, ajoute-en une nouvelle.
- `npm run dev` et les tests lancent leur propre Postgres : le paquet `postgresql` doit être installé. Toutes les tables vivent dans le schéma `ex_libris`.
