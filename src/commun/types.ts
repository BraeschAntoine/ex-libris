export const STATUTS = { a_lire: 'À lire', en_cours: 'En cours', lu: 'Lu' } as const;
export type Statut = keyof typeof STATUTS;
export const estStatut = (v: unknown): v is Statut => typeof v === 'string' && Object.hasOwn(STATUTS, v);

export interface PretEnCours { a: string; depuis: string }
export interface Pret extends PretEnCours { id: string; renduLe: string | null }

export interface NouveauLivre {
  titre: string;
  auteur: string;
  isbn: string | null;
  serie: string | null;
  tome: number | null;
}
export interface Livre extends NouveauLivre { id: string; statut: Statut; pret: PretEnCours | null }
export interface LivreDetaille extends Livre { historique: Pret[] }

export interface TomeCatalogue { tome: number; titre: string | null; isbn: string | null }
export interface Edition { id: string; serie: string; auteur: string; detail: string; tomes: TomeCatalogue[] }

export const TOMES_MAX = 300;
