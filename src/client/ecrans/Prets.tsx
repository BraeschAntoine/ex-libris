import { useState } from 'react';
import { joursDepuis } from '../../commun/texte';
import { api, messageDe } from '../api';
import { useBibliotheque } from '../donnees';
import { Alerte, Chargement, dateLongue, duree, LigneLivre } from '../elements';

export function Prets() {
  const { livres, erreur, recharger } = useBibliotheque();
  const [echec, setEchec] = useState<string | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const prets = livres?.filter((l) => l.pret).sort((a, b) => a.pret!.depuis.localeCompare(b.pret!.depuis));

  async function rendre(id: string) {
    setEnCours(id);
    setEchec(null);
    try { await api.rendre(id); } catch (e) { setEchec(messageDe(e)); }
    await recharger();
    setEnCours(null);
  }

  return (
    <>
      <div className="titre-page"><h1>Prêts</h1></div>
      {(echec ?? erreur) && <Alerte>{echec ?? erreur}</Alerte>}
      {!prets && !erreur && <Chargement />}
      {prets?.length === 0 && (
        <div className="vide-page">
          <p className="vide-titre">Aucun prêt en cours</p>
          <p>Pour prêter un livre, ouvre sa fiche depuis ta bibliothèque.</p>
        </div>
      )}
      <ul className="lignes une-colonne">
        {prets?.map((l) => (
          <LigneLivre key={l.id} livre={l}
            detail={<span><strong>{l.pret!.a}</strong>, depuis le {dateLongue(l.pret!.depuis)} ({duree(joursDepuis(l.pret!.depuis))})</span>}
            action={<button disabled={enCours !== null} aria-label={`${l.titre} est rendu`} onClick={() => void rendre(l.id)}>Rendu</button>} />
        ))}
      </ul>
    </>
  );
}
