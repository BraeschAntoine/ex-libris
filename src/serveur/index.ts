import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { normaliserIsbn } from '../commun/isbn';
import { aujourdhui, cle, estDate } from '../commun/texte';
import { estStatut, TOMES_MAX, type Livre, type NouveauLivre, type Pret, type Statut } from '../commun/types';
import { CatalogueIndisponible, chercherIsbn, chercherSerie } from './bnf';
import { identifier, type Reglages } from './identite';

type Env = Reglages & { DB: D1Database; CATALOGUE_URL: string };

const app = new Hono<{ Bindings: Env; Variables: { qui: string } }>().basePath('/api');

const refuser = (statut: 400 | 401 | 403 | 404 | 409 | 502, message: string): never => {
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
  if (c.req.method !== 'GET' && origine !== new URL(c.req.url).origin) refuser(403, 'Origine refusée');
  c.set('qui', qui);
  await suite();
  c.header('Cache-Control', 'no-store');
});

// --- Lecture des entrées

async function corps(requete: { json(): Promise<unknown> }): Promise<Record<string, unknown>> {
  const v = await requete.json().catch(() => null);
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : refuser(400, 'Requête illisible');
}
const texte = (v: unknown, max = 300) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');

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
  FROM livres l LEFT JOIN prets p ON p.livre_id = l.id AND p.rendu_le IS NULL WHERE l.utilisateur = ?1`;

const enLivre = ({ pret_a, pret_depuis, ...l }: Ligne): Livre =>
  ({ ...l, pret: pret_a && pret_depuis ? { a: pret_a, depuis: pret_depuis } : null });

async function trouver(db: D1Database, qui: string, id: string): Promise<Livre> {
  const ligne = await db.prepare(`${LIVRES} AND l.id = ?2`).bind(qui, id).first<Ligne>();
  return ligne ? enLivre(ligne) : refuser(404, 'Livre introuvable');
}

/** Le même livre : même ISBN, ou même tome de la même série dans une autre édition. */
async function dejaPossede(db: D1Database, qui: string, l: NouveauLivre): Promise<string | null> {
  const ligne = await db.prepare(
    'SELECT id FROM livres WHERE utilisateur = ?1 AND (isbn = ?2 OR (serie_cle = ?3 AND tome = ?4)) LIMIT 1',
  ).bind(qui, l.isbn, l.serie ? cle(l.serie) : null, l.tome).first<{ id: string }>();
  return ligne?.id ?? null;
}

app.get('/livres', async (c) => {
  const { results } = await c.env.DB.prepare(LIVRES).bind(c.get('qui')).all<Ligne>();
  return c.json(results.map(enLivre));
});

app.post('/livres', async (c) => {
  const b = await corps(c.req);
  const livre: NouveauLivre = {
    titre: texte(b.titre) || refuser(400, 'Le titre est obligatoire'),
    auteur: texte(b.auteur), isbn: lireIsbn(b.isbn), serie: texte(b.serie) || null, tome: lireTome(b.tome),
  };
  const id = crypto.randomUUID();
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO livres (id, utilisateur, titre, auteur, isbn, serie, serie_cle, tome, statut)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  ).bind(id, c.get('qui'), livre.titre, livre.auteur, livre.isbn, livre.serie, livre.serie && cle(livre.serie), livre.tome,
    lireStatut(b.statut ?? 'a_lire')).run();
  if (!meta.changes) refuser(409, 'Déjà dans ta bibliothèque');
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
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO livres (id, utilisateur, titre, auteur, isbn, serie, serie_cle, tome, statut)
     SELECT value ->> 'id', ?1, value ->> 'titre', ?2, value ->> 'isbn', ?3, ?4, value ->> 'tome', ?5
     FROM json_each(?6) WHERE true ON CONFLICT DO NOTHING`,
  ).bind(c.get('qui'), texte(b.auteur), serie, cle(serie), lireStatut(b.statut ?? 'a_lire'), JSON.stringify(tomes)).run();
  return c.json({ ajoutes: meta.changes }, 201);
});

app.get('/livres/:id', async (c) => {
  const livre = await trouver(c.env.DB, c.get('qui'), c.req.param('id'));
  const { results } = await c.env.DB.prepare(
    'SELECT id, a, depuis, rendu_le AS renduLe FROM prets WHERE livre_id = ? ORDER BY depuis DESC, rendu_le IS NOT NULL, rendu_le DESC',
  ).bind(livre.id).all<Pret>();
  return c.json({ ...livre, historique: results });
});

app.patch('/livres/:id', async (c) => {
  const statut = lireStatut((await corps(c.req)).statut);
  const { meta } = await c.env.DB.prepare('UPDATE livres SET statut = ? WHERE id = ? AND utilisateur = ?')
    .bind(statut, c.req.param('id'), c.get('qui')).run();
  if (!meta.changes) refuser(404, 'Livre introuvable');
  return c.json({ statut });
});

app.delete('/livres/:id', async (c) => {
  const { meta } = await c.env.DB.prepare('DELETE FROM livres WHERE id = ? AND utilisateur = ?')
    .bind(c.req.param('id'), c.get('qui')).run();
  if (!meta.changes) refuser(404, 'Livre introuvable');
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
  const { meta } = await c.env.DB.prepare('INSERT INTO prets (id, livre_id, a, depuis) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING')
    .bind(crypto.randomUUID(), livre.id, a, depuis).run();
  if (!meta.changes) {
    const { pret } = await trouver(c.env.DB, c.get('qui'), livre.id);
    refuser(409, pret ? `Ce livre est déjà prêté à ${pret.a}` : 'Ce prêt a changé entre-temps, réessaie');
  }
  return c.json({ a, depuis }, 201);
});

app.post('/livres/:id/retour', async (c) => {
  const livre = await trouver(c.env.DB, c.get('qui'), c.req.param('id'));
  const { meta } = await c.env.DB.prepare('UPDATE prets SET rendu_le = ? WHERE livre_id = ? AND rendu_le IS NULL')
    .bind(aujourdhui(), livre.id).run();
  if (!meta.changes) refuser(409, "Ce livre n'est pas prêté");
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
