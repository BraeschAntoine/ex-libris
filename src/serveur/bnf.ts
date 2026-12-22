import { XMLParser } from 'fast-xml-parser';
import { normaliserIsbn } from '../commun/isbn';
import { cle } from '../commun/texte';
import { TOMES_MAX, type Edition, type NouveauLivre, type TomeCatalogue } from '../commun/types';

/** Le catalogue n'a pas répondu, ou pas correctement. */
export class CatalogueIndisponible extends Error {}

interface Notice extends NouveauLivre {
  serieId: string | null;
  francais: boolean;
  editeur: string;
  annee: string;
}

type Champ = { tag: string; sous: { code: string; valeur: string }[] };

const PAR_PAGE = 100;
const NOTICES_MAX = 1000;

const analyseur = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  removeNSPrefix: true,
  parseTagValue: false,
  parseAttributeValue: false,
  isArray: (nom) => ['record', 'datafield', 'subfield'].includes(nom),
});

const nettoyer = (v: string) => v
  .replace(/&#(\d{1,6});/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/:[^:]*:\+([^+]*)\+/g, '$1') // « :12 :+Douze+ » : forme de tri, puis forme à lire
  .replace(/[\u0080-\u009f]/g, '')
  .normalize('NFC').replace(/\s+/g, ' ').trim();

const nombre = (v: string | undefined) => {
  const n = Number(/^\D{0,8}(\d{1,3})\D*$/.exec(v ?? '')?.[1]);
  return n >= 1 && n <= TOMES_MAX ? n : null;
};

function lireNotice(champs: Champ[]): Notice | null {
  const un = (tag: string, code: string) => {
    for (const c of champs) if (c.tag === tag) for (const s of c.sous) if (s.code === code && s.valeur) return nettoyer(s.valeur);
    return undefined;
  };
  const titrePropre = un('200', 'a');
  if (!titrePropre) return null;

  const partie = un('200', 'h');
  const titrePartie = un('200', 'i');
  const lien = champs.find((c) => c.tag === '461' && c.sous.some((s) => s.code === 't'));
  const dansLien = (code: string) => lien?.sous.find((s) => s.code === code)?.valeur;

  let serie = lien ? nettoyer(dansLien('t')!).replace(/[\s.]+$/, '') : null;
  let tome = nombre(dansLien('v'));
  // Les notices récentes ne sont pas encore reliées : « One Piece $h 112 ».
  if (!serie && nombre(partie)) [serie, tome] = [titrePropre, nombre(partie)];

  let titre = titrePropre;
  if (serie && cle(titrePropre) === cle(serie)) titre = titrePartie ?? (tome ? `${serie}, tome ${tome}` : titrePropre);
  else if (partie && !nombre(partie)) titre = `${titrePropre}, ${partie.charAt(0).toLowerCase()}${partie.slice(1)}`;

  return {
    titre,
    auteur: [un('700', 'b'), un('700', 'a')].filter(Boolean).join(' ') || (un('200', 'f') ?? ''),
    isbn: normaliserIsbn(un('010', 'a') ?? un('073', 'a') ?? ''),
    serie,
    tome,
    serieId: dansLien('0') ?? null,
    francais: un('101', 'a') === 'fre',
    editeur: un('210', 'c') ?? un('214', 'c') ?? '',
    annee: /\d{4}/.exec(un('210', 'd') ?? un('214', 'd') ?? '')?.[0] ?? '',
  };
}

export function lireReponse(xml: string): { total: number; notices: Notice[] } {
  let racine;
  try {
    racine = analyseur.parse(xml)?.searchRetrieveResponse;
  } catch (cause) {
    throw new CatalogueIndisponible('réponse illisible', { cause });
  }
  const total = Number(racine?.numberOfRecords);
  if (!Number.isInteger(total)) throw new CatalogueIndisponible('réponse inattendue');

  const texte = (v: unknown) => (typeof v === 'object' && v ? String((v as Record<string, unknown>)['#text'] ?? '') : String(v ?? ''));
  const notices = (racine.records?.record ?? []).flatMap((r: any) => {
    const donnees = r.recordData?.record?.[0]?.datafield ?? [];
    const champs: Champ[] = donnees.map((c: any) => ({
      tag: c['@tag'],
      sous: (c.subfield ?? []).map((s: any) => ({ code: s['@code'], valeur: texte(s) })),
    }));
    return lireNotice(champs) ?? [];
  });
  return { total, notices };
}

type Reponse = ReturnType<typeof lireReponse>;
const CACHE_DUREE = 7 * 86_400_000;
const CACHE_MAX = 100;
const cache = new Map<string, { expire: number; reponse: Reponse }>();

/** Une série met jusqu'à 50 secondes : on garde les réponses récentes en mémoire. */
async function interroger(base: string, query: string, startRecord = 1): Promise<Reponse> {
  const id = JSON.stringify([base, query, startRecord]);
  const connue = cache.get(id);
  if (connue && connue.expire > Date.now()) return connue.reponse;
  const reponse = await telecharger(base, query, startRecord);
  cache.delete(id);
  // Une Map garde l'ordre d'ajout : la première clé est la plus ancienne.
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(id, { expire: Date.now() + CACHE_DUREE, reponse });
  return reponse;
}

async function telecharger(base: string, query: string, startRecord: number) {
  const params = new URLSearchParams({
    version: '1.2', operation: 'searchRetrieve', recordSchema: 'unimarcXchange',
    query, maximumRecords: String(PAR_PAGE), startRecord: String(startRecord),
  });
  // Une page de 100 notices prend souvent 15 à 30 secondes à la BnF.
  const demander = async () => {
    try {
      const reponse = await fetch(`${base}/api/SRU?${params}`, {
        signal: AbortSignal.timeout(50_000),
      });
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
      return await reponse.text();
    } catch (cause) {
      throw new CatalogueIndisponible('catalogue injoignable', { cause });
    }
  };
  const debut = Date.now();
  return lireReponse(await demander().catch((erreur) => {
    // Une erreur immédiate mérite un second essai ; un délai dépassé, non.
    if (Date.now() - debut > 15_000) throw erreur;
    return demander();
  }));
}

export async function chercherIsbn(base: string, isbn: string): Promise<NouveauLivre | null> {
  // fuzzyISBN : les notices d'avant 2007 ne portent que l'ISBN à 10 chiffres.
  const { notices } = await interroger(base, `bib.fuzzyISBN all "${isbn}"`);
  const n = notices.find((x) => x.isbn === isbn) ?? notices[0];
  return n ? { titre: n.titre, auteur: n.auteur, isbn, serie: n.serie, tome: n.tome } : null;
}

const plusFrequent = (valeurs: string[]) => {
  const compte = new Map<string, number>();
  for (const v of valeurs) if (v) compte.set(v, (compte.get(v) ?? 0) + 1);
  return [...compte].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
};

/** Range les notices par édition de la série, la française la plus complète d'abord. */
export function regrouperEditions(notices: Notice[], recherche: string): Edition[] {
  const mots = cle(recherche).split(' ');
  const utiles = notices.filter((n) => {
    const nom = ` ${cle(n.serie ?? '')} `;
    return n.serie && n.tome && mots.every((m) => nom.includes(` ${m} `));
  });

  const groupes = new Map<string, Notice[]>();
  const ajouter = (id: string, n: Notice) => groupes.set(id, [...(groupes.get(id) ?? []), n]);
  for (const n of utiles) if (n.serieId) ajouter(n.serieId, n);

  const recherchee = cle(recherche);
  const tomesDe = (g: Notice[]) => new Set(g.map((n) => n.tome)).size;
  // Le nom exact pèse double : « Harry Potter » avant « La collection Harry Potter au cinéma ».
  const poids = (g: Notice[]) => (g.some((n) => cle(n.serie!) === recherchee) ? 2 : 1);
  // Les tomes avec ISBN comptent d'abord : les collections de figurines ou de kiosque n'en ont pas.
  const avecIsbn = (g: Notice[]) => new Set(g.filter((n) => n.isbn).map((n) => n.tome)).size;
  const derniere = (g: Notice[]) => Math.max(...g.map((n) => Number(n.annee)));
  const majoritaireFr = (g: Notice[]) => g.filter((n) => n.francais).length * 2 > g.length;
  const parRang = () => [...groupes].sort(([a, x], [b, y]) =>
    Number(majoritaireFr(y)) - Number(majoritaireFr(x)) || avecIsbn(y) * poids(y) - avecIsbn(x) * poids(x)
    || tomesDe(y) * poids(y) - tomesDe(x) * poids(x) || derniere(y) - derniere(x) || a.localeCompare(b));

  // Une notice sans lien rejoint l'édition principale de même nom et de même langue.
  const orphelines = utiles.filter((n) => !n.serieId);
  const existants = parRang();
  for (const n of orphelines) {
    const hote = existants.find(([, g]) => cle(g[0]!.serie!) === cle(n.serie!) && majoritaireFr(g) === n.francais);
    ajouter(hote?.[0] ?? `sans-lien:${n.francais ? 'fr' : 'autre'}:${cle(n.serie!)}`, n);
  }

  return parRang().slice(0, 8).map(([id, g]) => {
    const serie = plusFrequent(g.map((n) => n.serie!));
    const max = Math.max(...g.map((n) => n.tome!));
    const francais = majoritaireFr(g);
    // Pour un tome absent de cette édition, une autre édition peut au moins donner le titre.
    const voisines = utiles.filter((n) => n.francais === francais && cle(n.serie!) === cle(serie));
    const tomes: TomeCatalogue[] = Array.from({ length: max }, (_, i) => {
      const candidates = g.filter((x) => x.tome === i + 1).sort((a, b) =>
        Number(!!b.serieId) - Number(!!a.serieId) || Number(!!b.isbn) - Number(!!a.isbn) || a.annee.localeCompare(b.annee));
      const n = candidates[0];
      return { tome: i + 1, titre: (n ?? voisines.find((x) => x.tome === i + 1))?.titre ?? null, isbn: n?.isbn ?? null };
    });
    const annees = g.map((n) => n.annee).filter(Boolean).sort();
    const periode = annees[0] === annees.at(-1) ? annees[0] : `${annees[0]}–${annees.at(-1)}`;
    return {
      id, serie, tomes,
      auteur: plusFrequent(g.map((n) => n.auteur)),
      detail: [plusFrequent(g.map((n) => n.editeur)), periode].filter(Boolean).join(', '),
    };
  });
}

export async function chercherSerie(base: string, nom: string): Promise<Edition[]> {
  const mots = cle(nom);
  if (!mots) return [];
  const query = `bib.title all "${mots}" and bib.doctype any "a"`;
  const premiere = await interroger(base, query);
  const debuts: number[] = [];
  for (let d = PAR_PAGE + 1; d <= Math.min(premiere.total, NOTICES_MAX); d += PAR_PAGE) debuts.push(d);
  const suite = await Promise.all(debuts.map((d) => interroger(base, query, d)));
  return regrouperEditions([premiere, ...suite].flatMap((r) => r.notices), nom);
}
