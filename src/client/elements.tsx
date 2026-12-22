import type { ReactNode } from 'react';
import { cle } from '../commun/texte';
import { STATUTS, type Livre, type Statut } from '../commun/types';
import { Lien } from './navigation';

const TRACES = {
  livres: 'M5 4h3v16H5zM10 4h3v16h-3zM15.5 5.2l2.9-.8 3.6 14.8-2.9.8z',
  prets: 'M4 8h13l-3.5-3.5M20 16H7l3.5 3.5',
  plus: 'M12 5v14M5 12h14',
  retour: 'M14 6l-6 6 6 6',
  camera: 'M4 8V5h3M17 5h3v3M20 16v3h-3M7 19H4v-3M8 8.5v7M11 8.5v7M13.5 8.5v7M16 8.5v7',
  serie: 'M4 6h16M4 10h16M4 15h9M17 13v6M14 16h6',
  crayon: 'M5 19l1-4L16.5 4.5l3 3L9 18z',
  loupe: 'M10.5 5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11M15 15l4.5 4.5',
} as const;

export const Icone = ({ nom }: { nom: keyof typeof TRACES }) => (
  <svg className="icone" viewBox="0 0 24 24" aria-hidden="true"><path d={TRACES[nom]} /></svg>
);

const TOILES = 8;
/** Même série, même couleur de dos. */
const toile = (l: Pick<Livre, 'serie' | 'titre' | 'auteur'>) => {
  let h = 7;
  for (const c of cle(l.serie ?? (l.auteur || l.titre))) h = (h * 31 + c.codePointAt(0)!) >>> 0;
  return h % TOILES;
};

/** Le dos du livre ; un livre prêté laisse son emplacement vide. */
export const Dos = ({ livre, grand }: { livre: Pick<Livre, 'serie' | 'titre' | 'auteur' | 'tome'> & { pret?: unknown }; grand?: boolean }) => (
  <span className={`dos toile-${toile(livre)}${livre.pret ? ' vide' : ''}${grand ? ' grand' : ''}`} aria-hidden="true">{livre.tome}</span>
);

export const nomTome = (l: Pick<Livre, 'serie' | 'tome'>) => (l.serie && l.tome ? `${l.serie}, tome ${l.tome}` : l.serie);

export function LigneLivre({ livre, detail, action }: { livre: Livre; detail?: ReactNode; action?: ReactNode }) {
  const tome = nomTome(livre);
  return (
    <li className="ligne">
      <Dos livre={livre} />
      <div className="ligne-texte">
        <Lien className="ligne-titre" href={`/livres/${livre.id}`}>{livre.titre}</Lien>
        <span className="discret">
          {livre.auteur}{tome && tome !== livre.titre && <>{livre.auteur && ' · '}<span className="insecable">{tome}</span></>}
        </span>
        {detail}
      </div>
      {action}
    </li>
  );
}

export function ChoixStatut({ valeur, onChange, id = 'statut' }: { valeur: Statut; onChange: (s: Statut) => void; id?: string }) {
  return (
    <div className="champ">
      <label htmlFor={id}>Statut</label>
      <select id={id} value={valeur} onChange={(e) => onChange(e.target.value as Statut)}>
        {Object.entries(STATUTS).map(([v, nom]) => <option key={v} value={v}>{nom}</option>)}
      </select>
    </div>
  );
}

export const Retour = ({ href, children }: { href: string; children: ReactNode }) => (
  <Lien className="retour" href={href}><Icone nom="retour" />{children}</Lien>
);

export const Alerte = ({ children }: { children: ReactNode }) => <p className="alerte" role="alert">{children}</p>;

export const Chargement = () => (
  <div className="squelette" role="status" aria-label="Chargement">{[0, 1, 2, 3].map((i) => <span key={i} />)}</div>
);

export const dateLongue = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const duree = (j: number) => (j <= 0 ? "aujourd'hui" : j === 1 ? '1 jour' : `${j} jours`);
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
