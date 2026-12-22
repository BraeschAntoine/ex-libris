# Ex-libris sur le VPS

Une fusion dans `main` construit l'image `ghcr.io/braeschantoine/ex-libris`, et Watchtower l'installe en 5 minutes environ. L'appli applique elle-même ses migrations au démarrage.

## Première installation

Il faut Docker, le réseau `web` et l'accès à GHCR (dépôt `infra`), et une première image publiée.

```bash
mkdir -p ~/ex-libris && cd ~/ex-libris
# copier ici docker-compose.yml, puis :
(umask 077; echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)" > .env)
docker compose up -d
docker compose ps        # « app » et « db » doivent être « healthy »
```

Le mot de passe est fixé à la création de la base : le changer ensuite dans `.env` ne suffit pas.

## Accès par internet

`libris.vimaire.me` doit passer par Cloudflare, sinon Access ne peut pas demander la connexion. L'appli vérifie aussi chaque jeton elle-même : l'atteindre sans passer par Access ne donne aucune donnée.

## Sauvegardes

Une copie par jour, et une à chaque démarrage, dans `~/ex-libris/sauvegardes`, gardées 30 jours. **Elles sont sur le même disque que la base** : il faut aussi les envoyer ailleurs.

Restaurer remplace toute la bibliothèque par la copie choisie :

```bash
docker compose stop app
docker compose exec sauvegarde ls /sauvegardes
docker compose exec sauvegarde pg_restore --clean --if-exists --single-transaction -d ex_libris /sauvegardes/FICHIER.dump
docker compose start app
```

## Revenir à une version précédente

Remplacer `:latest` par `:<sha du commit>` dans `docker-compose.yml`, puis `docker compose up -d app`. Une migration déjà appliquée n'est pas annulée.
