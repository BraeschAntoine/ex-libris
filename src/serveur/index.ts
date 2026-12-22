import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { HTTPException } from 'hono/http-exception';
import { normaliserIsbn } from '../commun/isbn';
import { aujourdhui, cle, estDate } from '../commun/texte';
import { estStatut, TOMES_MAX, type Livre, type NouveauLivre, type Pret, type Statut } from '../commun/types';
import type { Base } from './base';
import { CatalogueIndisponible, chercherIsbn, chercherSerie } from './bnf';
import { identifier, type Reglages } from './identite';

export type Env = Reglages & {
  DB: Base;
  CATALOGUE_URL: string;
  /** Adresse vue par le navigateur : derrière un proxy, celle de la requête ne porte pas le https. */
  URL_PUBLIQUE: string;
};

const app = new Hono<{ Bindings: Env; Variables: { qui: string } }>().basePath('/api');

const refuser = (statut: 400 | 401 | 403 | 404 | 409 | 413 | 502, message: string): never => {
  throw new HTTPException(statut, { message });
};

app.onError((erreur, c) => {
  if (erreur instanceof HTTPException) return c.json({ message: erreur.message }, erreur.status);
  if (erreur instanceof CatalogueIndisponible) {
    console.warn(JSON.stringify({ evenement: 'catalogue_indisponible', cause: String(erreur.cause ?? erreur.message) }));
    return c.json({ message: 'Le catalogue ne répond pas' }, 502);
  }
  console.error(JSON.stringify({ evenement: 'erreur', chemin: c.req.path, erreur: String(erreur) }));
  return c.json({ message: 'Une erreur est survenue' }, 500);
});
app.notFound((c) => c.json({ message: 'Introuvable' }, 404));

app.use(async (c, suite) => {
  const qui = await identifier(c.req.raw, c.env);
  if (!qui) return refuser(401, 'Connexion requise');
  // Une autre page web ne peut pas agir à ma place avec mon cookie Access.
  const origine = c.req.header('Origin');
  if (c.req.method !== 'GET' && origine !== c.env.URL_PUBLIQUE) refuser(403, 'Origine refusée');
  c.set('qui', qui);
  await suite();
  c.header('Cache-Control', 'no-store');
});

app.use(bodyLimit({ maxSize: 1_000_000, onError: () => refuser(413, 'Requête trop longue') }));

// --- Lecture des entrées

async function corps(requete: { json(): Promise<unknown> }): Promise<Record<string, unknown>> {
  const v = await requete.json().catch(() => null);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : refuser(400, 'Requête illisible');
}
// Postgres refuse le caractère nul et les moitiés d'emoji, que la coupe peut laisser.
const texte = (v: unknown, max = 300) =>
  (typeof v === 'string' ? v.replace(/[\s\0]+/g, ' ').trim().slice(0, max).toWellFormed() : '');

function lireTome(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  return Number.isInteger(v) && Number(v) >= 1 && Number(v) <= TOMES_MAX ? Number(v) : refuser(400, 'Numéro de tome invalide');
}
function lireIsbn(v: unknown): string | null {
  const saisie = texte(v);
  return saisie ? normaliserIsbn(saisie) ?? refuser(400, "Ce numéro n'est pas un ISBN valide") : null;
}
function lireStatut(v: unknown): Statut {
  return estStatut(v) ? v : refuser(400, 'Statut inconnu');
}

// --- Livres

interface Ligne { id: string; titre: string; auteur: string; isbn: string | null; serie: string | null; tome: number | null; statut: Statut; pret_a: string | null; pret_depuis: string | null }

const LIVRES = `SELECT l.id, l.titre, l.auteur, l.isbn, l.serie, l.tome, l.statut, p.a AS pret_a, p.depuis AS pret_depuis
  FROM ex_libris.livres l LEFT JOIN ex_libris.prets p ON p.livre_id = l.id AND p.rendu_le IS NULL WHERE l.utilisateur = $1`;

const enLivre = ({ pret_a, pret_depuis, ...l }: Ligne): Livre =>
  ({ ...l, pret: pret_a && pret_depuis ? { a: pret_a, depuis: pret_depuis } : null });

async function trouver(db: Base, qui: string, id: string): Promise<Livre> {
  const { rows: [ligne] } = await db.query<Ligne>(`${LIVRES} AND l.id = $2`, [qui, id]);
  return ligne ? enLivre(ligne) : refuser(404, 'Livre introuvable');
}

/** Le même livre : même ISBN, ou même tome de la même série dans une autre édition. */
async function dejaPossede(db: Base, qui: string, l: NouveauLivre): Promise<string | null> {
  const { rows: [ligne] } = await db.query<{ id: string }>(
    'SELECT id FROM ex_libris.livres WHERE utilisateur = $1 AND (isbn = $2 OR (serie_cle = $3 AND tome = $4)) LIMIT 1',
    [qui, l.isbn, l.serie ? cle(l.serie) : null, l.tome],
  );
  return ligne?.id ?? null;
}

app.get('/livres', async (c) => {
  const { rows } = await c.env.DB.query<Ligne>(`${LIVRES} ORDER BY l.cree_le, l.tome, l.id`, [c.get('qui')]);
  return c.json(rows.map(enLivre));
});

app.post('/livres', async (c) => {
  const b = await corps(c.req);
  const livre: NouveauLivre = {
    titre: texte(b.titre) || refuser(400, 'Le titre est obligatoire'),
    auteur: texte(b.auteur), isbn: lireIsbn(b.isbn), serie: texte(b.serie) || null, tome: lireTome(b.tome),
  };
  const id = crypto.randomUUID();
  const { rowCount } = await c.env.DB.query(
    `INSERT INTO ex_libris.livres (id, utilisateur, titre, auteur, isbn, serie, serie_cle, tome, statut)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) ON CONFLICT DO NOTHING`,
    [id, c.get('qui'), livre.titre, livre.auteur, livre.isbn, livre.serie, livre.serie && cle(livre.serie), livre.tome,
      lireStatut(b.statut ?? 'a_lire')],
  );
  if (!rowCount) refuser(409, 'Déjà dans ta bibliothèque');
  return c.json({ id }, 201);
});

app.post('/series', async (c) => {
  const b = await corps(c.req);
  const serie = texte(b.serie) || refuser(400, 'Le nom de la série est obligatoire');
  if (!Array.isArray(b.tomes) || !b.tomes.length || b.tomes.length > TOMES_MAX) refuser(400, 'Aucun tome choisi');
  const tomes = (b.tomes as Record<string, unknown>[]).map((t) => {
    const tome = lireTome(t?.tome) ?? refuser(400, 'Numéro de tome invalide');
    return { id: crypto.randomUUID(), tome, titre: texte(t.titre) || `${serie}, tome ${tome}`, isbn: lireIsbn(t.isbn) };
  });
  // Une seule requête pour toute la série ; les tomes déjà possédés sont laissés tels quels.
  const { rowCount } = await c.env.DB.query(
    `INSERT INTO ex_libris.livres (id, utilisateur, titre, auteur, isbn, serie, serie_cle, tome, statut)
     SELECT t.id, $1, t.titre, $2, t.isbn, $3, $4, t.tome, $5
     FROM json_to_recordset($6::json) AS t (id text, titre text, isbn text, tome integer) ON CONFLICT DO NOTHING`,
    [c.get('qui'), texte(b.auteur), serie, cle(serie), lireStatut(b.statut ?? 'a_lire'), JSON.stringify(tomes)],
  );
  return c.json({ ajoutes: rowCount ?? 0 }, 201);
});

app.get('/livres/:id', async (c) => {
  const livre = await trouver(c.env.DB, c.get('qui'), c.req.param('id'));
  const { rows } = await c.env.DB.query<Pret>(
    'SELECT id, a, depuis, rendu_le AS "renduLe" FROM ex_libris.prets WHERE livre_id = $1 ORDER BY depuis DESC, rendu_le IS NOT NULL, rendu_le DESC',
    [livre.id],
  );
  return c.json({ ...livre, historique: rows });
});

app.patch('/livres/:id', async (c) => {
  const statut = lireStatut((await corps(c.req)).statut);
  const { rowCount } = await c.env.DB.query('UPDATE ex_libris.livres SET statut = $1 WHERE id = $2 AND utilisateur = $3',
    [statut, c.req.param('id'), c.get('qui')]);
  if (!rowCount) refuser(404, 'Livre introuvable');
  return c.json({ statut });
});

app.delete('/livres/:id', async (c) => {
  const { rowCount } = await c.env.DB.query('DELETE FROM ex_libris.livres WHERE id = $1 AND utilisateur = $2',
    [c.req.param('id'), c.get('qui')]);
  if (!rowCount) refuser(404, 'Livre introuvable');
  return c.json({ supprime: true });
});

// --- Prêts

app.post('/livres/:id/prets', async (c) => {
  const b = await corps(c.req);
  const a = texte(b.a, 100) || refuser(400, 'Indique à qui tu prêtes ce livre');
  const depuis = texte(b.depuis);
  if (!estDate(depuis)) refuser(400, 'La date est invalide');
  if (depuis > aujourdhui()) refuser(400, 'La date ne peut pas être dans le futur');
  const livre = await trouver(c.env.DB, c.get('qui'), c.req.param('id'));
  const { rowCount } = await c.env.DB.query('INSERT INTO ex_libris.prets (id, livre_id, a, depuis) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
    [crypto.randomUUID(), livre.id, a, depuis]);
  if (!rowCount) {
    const { pret } = await trouver(c.env.DB, c.get('qui'), livre.id);
    refuser(409, pret ? `Ce livre est déjà prêté à ${pret.a}` : 'Ce prêt a changé entre-temps, réessaie');
  }
  return c.json({ a, depuis }, 201);
});

app.post('/livres/:id/retour', async (c) => {
  const livre = await trouver(c.env.DB, c.get('qui'), c.req.param('id'));
  const { rowCount } = await c.env.DB.query('UPDATE ex_libris.prets SET rendu_le = $1 WHERE livre_id = $2 AND rendu_le IS NULL',
    [aujourdhui(), livre.id]);
  if (!rowCount) refuser(409, "Ce livre n'est pas prêté");
  return c.json({ rendu: true });
});

// --- Catalogue

app.get('/catalogue/isbn/:isbn', async (c) => {
  const isbn = lireIsbn(c.req.param('isbn')) ?? refuser(400, "Ce numéro n'est pas un ISBN valide");
  const livre = await chercherIsbn(c.env.CATALOGUE_URL, isbn);
  const possede = await dejaPossede(c.env.DB, c.get('qui'), livre ?? { titre: '', auteur: '', isbn, serie: null, tome: null });
  if (!livre && !possede) return refuser(404, 'Livre introuvable dans le catalogue');
  return c.json({ livre: livre ?? (await trouver(c.env.DB, c.get('qui'), possede!)), possede });
});

app.get('/catalogue/series', async (c) => {
  const nom = texte(c.req.query('nom'), 100) || refuser(400, 'Le nom de la série est obligatoire');
  return c.json(await chercherSerie(c.env.CATALOGUE_URL, nom));
});

export default app;
