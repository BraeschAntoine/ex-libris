import { useDeferredValue, useMemo, useState } from 'react';
import { cle } from '../../commun/texte';
import { STATUTS, type Livre, type Statut } from '../../commun/types';
import { useBibliotheque } from '../donnees';
import { Alerte, Chargement, Icone, LigneLivre, pluriel } from '../elements';
import { aller } from '../navigation';

type Rayon = { serie: string | null; livres: Livre[] };
const ordre = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
const sansArticle = (t: string) => t.replace(/^(les?|la|l['’]|une?|des|the)\s*(?=\S)/i, (a) => (/['’]$|\s$/.test(a) ? '' : a));

/** Les tomes d'une même série se suivent ; les autres livres sont rangés par titre. */
function ranger(livres: Livre[]): Rayon[] {
  const series = new Map<string, Livre[]>();
  const rayons: { tri: string; rayon: Rayon }[] = [];
  for (const l of livres) {
    if (!l.serie) { rayons.push({ tri: sansArticle(l.titre), rayon: { serie: null, livres: [l] } }); continue; }
    const c = cle(l.serie);
    if (!series.has(c)) {
      series.set(c, []);
      rayons.push({ tri: sansArticle(l.serie), rayon: { serie: l.serie, livres: series.get(c)! } });
    }
    series.get(c)!.push(l);
  }
  for (const s of series.values()) s.sort((a, b) => (a.tome ?? 999) - (b.tome ?? 999) || ordre.compare(a.titre, b.titre));
  rayons.sort((a, b) => ordre.compare(a.tri, b.tri));
  // Les livres seuls qui se suivent partagent une même liste.
  return rayons.reduce<Rayon[]>((acc, { rayon }) => {
    const dernier = acc.at(-1);
    if (!rayon.serie && dernier && !dernier.serie) dernier.livres.push(...rayon.livres);
    else acc.push(rayon);
    return acc;
  }, []);
}

function tomesManquants(livres: Livre[]) {
  const presents = new Set(livres.map((l) => l.tome));
  const max = Math.max(0, ...livres.map((l) => l.tome ?? 0));
  return Array.from({ length: max }, (_, i) => i + 1).filter((n) => !presents.has(n));
}

export function Etagere() {
  const { livres, erreur, recharger } = useBibliotheque();
  const [filtre, setFiltre] = useState<Statut | 'tous'>('tous');
  const [recherche, setRecherche] = useState('');
  const mots = useDeferredValue(cle(recherche));

  const index = useMemo(() => new Map(livres?.map((l) => [l.id, cle(`${l.titre} ${l.auteur} ${l.serie ?? ''}`)])), [livres]);
  const rayons = useMemo(() => ranger((livres ?? []).filter((l) =>
    (filtre === 'tous' || l.statut === filtre) && mots.split(' ').every((m) => index.get(l.id)!.includes(m)))), [livres, index, filtre, mots]);
  const nombre = rayons.reduce((n, r) => n + r.livres.length, 0);

  return (
    <>
      <div className="titre-page">
        <h1>Bibliothèque</h1>
        <button className="principal" onClick={() => aller('/ajouter')}><Icone nom="plus" />Ajouter</button>
      </div>
      <div className="outils">
        <div className="recherche">
          <Icone nom="loupe" />
          <input type="search" aria-label="Rechercher" placeholder="Titre, auteur ou série" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
        </div>
        <fieldset className="segments">
          <legend className="invisible">Statut affiché</legend>
          {([['tous', 'Tous'], ...Object.entries(STATUTS)] as [Statut | 'tous', string][]).map(([v, nom]) => (
            <label key={v}><input type="radio" name="filtre" checked={filtre === v} onChange={() => setFiltre(v)} /><span>{nom}</span></label>
          ))}
        </fieldset>
      </div>

      {erreur && <Alerte>{erreur} <button className="lien" onClick={() => void recharger()}>Réessayer</button></Alerte>}
      {!livres && !erreur && <Chargement />}
      {livres && nombre > 0 && <p className="discret total">{pluriel(nombre, 'livre')}</p>}
      {livres && nombre === 0 && (
        <div className="vide-page">
          <p className="vide-titre">Aucun livre</p>
          <p>{livres.length === 0
            ? 'Scanne un code-barres ou ajoute une série entière pour remplir ton étagère.'
            : 'Change de statut ou modifie ta recherche.'}</p>
        </div>
      )}
      {rayons.map((r) => {
        const manquants = r.serie && filtre === 'tous' && !mots ? tomesManquants(r.livres) : [];
        return (
          <section key={r.serie ? `s:${cle(r.serie)}` : r.livres[0]!.id} className="rayon">
            {r.serie && (
              <div className="rayon-titre">
                <h2>{r.serie}</h2>
                <span className="discret">
                  {pluriel(r.livres.length, 'livre')}
                  {manquants.length > 0 && (manquants.length > 6
                    ? `, il en manque ${manquants.length}` : `, il manque ${manquants.length > 1 ? 'les tomes' : 'le tome'} ${manquants.join(', ')}`)}
                </span>
              </div>
            )}
            <ul className="lignes">
              {r.livres.map((l) => (
                <LigneLivre key={l.id} livre={l} detail={l.pret
                  ? <span className="etat pret">Prêté à {l.pret.a}</span>
                  : l.statut === 'en_cours' ? <span className="etat">En cours</span> : null} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
