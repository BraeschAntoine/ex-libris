CREATE TABLE livres (
  id TEXT PRIMARY KEY,
  utilisateur TEXT NOT NULL,
  titre TEXT NOT NULL,
  auteur TEXT NOT NULL DEFAULT '',
  isbn TEXT,
  serie TEXT,
  serie_cle TEXT,
  tome INTEGER,
  statut TEXT NOT NULL DEFAULT 'a_lire' CHECK (statut IN ('a_lire', 'en_cours', 'lu')),
  cree_le TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX livres_utilisateur ON livres (utilisateur);
-- Un seul exemplaire par livre et par personne.
CREATE UNIQUE INDEX livres_isbn ON livres (utilisateur, isbn) WHERE isbn IS NOT NULL;
CREATE UNIQUE INDEX livres_tome ON livres (utilisateur, serie_cle, tome) WHERE serie_cle IS NOT NULL AND tome IS NOT NULL;

CREATE TABLE prets (
  id TEXT PRIMARY KEY,
  livre_id TEXT NOT NULL REFERENCES livres (id) ON DELETE CASCADE,
  a TEXT NOT NULL,
  depuis TEXT NOT NULL,
  rendu_le TEXT
);
CREATE INDEX prets_livre ON prets (livre_id);
-- Un livre ne peut avoir qu'un prêt en cours.
CREATE UNIQUE INDEX prets_en_cours ON prets (livre_id) WHERE rendu_le IS NULL;
