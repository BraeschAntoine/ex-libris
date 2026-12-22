import type { Edition, Livre, LivreDetaille, NouveauLivre, Statut, TomeCatalogue } from '../commun/types';

export class ErreurApi extends Error {
  constructor(message: string, readonly statut: number) { super(message); }
}

async function appeler<T>(methode: string, chemin: string, corps?: unknown): Promise<T> {
  const body = corps === undefined ? undefined : JSON.stringify(corps);
  let reponse: Response;
  try {
    reponse = await fetch(`/api${chemin}`, {
      method: methode, body,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      // L'enregistrement aboutit même si on quitte la page juste après (limite du navigateur : 64 Ko).
      keepalive: methode !== 'GET' && (body?.length ?? 0) < 20_000,
      // Session Access expirée : la redirection vers la connexion ne doit pas passer pour une réponse.
      redirect: 'manual',
    });
  } catch {
    throw new ErreurApi('Pas de connexion. Vérifie ton réseau et réessaie.', 0);
  }
  if (reponse.type === 'opaqueredirect') throw new ErreurApi('Ta session a expiré. Recharge la page pour te reconnecter.', 401);
  const contenu = await reponse.json().catch(() => null) as (T & { message?: string }) | null;
  if (!reponse.ok || !contenu) throw new ErreurApi(contenu?.message ?? 'Une erreur est survenue', reponse.status);
  return contenu;
}

const id = encodeURIComponent;
export const api = {
  livres: () => appeler<Livre[]>('GET', '/livres'),
  livre: (l: string) => appeler<LivreDetaille>('GET', `/livres/${id(l)}`),
  ajouter: (l: NouveauLivre & { statut: Statut }) => appeler<{ id: string }>('POST', '/livres', l),
  ajouterSerie: (s: { serie: string; auteur: string; statut: Statut; tomes: TomeCatalogue[] }) =>
    appeler<{ ajoutes: number }>('POST', '/series', s),
  changerStatut: (l: string, statut: Statut) => appeler('PATCH', `/livres/${id(l)}`, { statut }),
  supprimer: (l: string) => appeler('DELETE', `/livres/${id(l)}`),
  preter: (l: string, a: string, depuis: string) => appeler('POST', `/livres/${id(l)}/prets`, { a, depuis }),
  rendre: (l: string) => appeler('POST', `/livres/${id(l)}/retour`),
  chercherIsbn: (isbn: string) => appeler<{ livre: NouveauLivre; possede: string | null }>('GET', `/catalogue/isbn/${id(isbn)}`),
  chercherSerie: (nom: string) => appeler<Edition[]>('GET', `/catalogue/series?nom=${id(nom)}`),
};

export const messageDe = (e: unknown) => (e instanceof Error ? e.message : 'Une erreur est survenue');
