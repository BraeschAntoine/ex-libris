import { useState, type FormEvent } from 'react';
import { TOMES_MAX, type Statut } from '../../commun/types';
import { normaliserIsbn } from '../../commun/isbn';
import { api, messageDe } from '../api';
import { useBibliotheque } from '../donnees';
import { Alerte, ChoixStatut, Retour } from '../elements';
import { aller } from '../navigation';

export function AjouterMain() {
  const { recharger } = useBibliotheque();
  const [champs, setChamps] = useState(() => ({ titre: '', auteur: '', serie: '', tome: '', isbn: String(history.state?.isbn ?? '') }));
  const [statut, setStatut] = useState<Statut>('a_lire');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const champ = (nom: keyof typeof champs) => ({
    id: `livre-${nom}`, value: champs[nom], autoComplete: 'off',
    onChange: (e: { target: { value: string } }) => setChamps({ ...champs, [nom]: e.target.value }),
  });

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    const tome = champs.tome ? Number(champs.tome) : null;
    if (!champs.titre.trim()) return setErreur('Le titre est obligatoire');
    if (tome !== null && !(Number.isInteger(tome) && tome >= 1 && tome <= TOMES_MAX)) return setErreur(`Le tome va de 1 à ${TOMES_MAX}`);
    if (tome && !champs.serie.trim()) return setErreur('Indique le nom de la série pour ce tome');
    if (champs.isbn.trim() && !normaliserIsbn(champs.isbn)) return setErreur("Ce numéro n'est pas un ISBN valide");
    setErreur(null);
    setEnvoi(true);
    try {
      await api.ajouter({ ...champs, tome, statut });
      await recharger();
      aller('/');
    } catch (x) { setErreur(messageDe(x)); setEnvoi(false); }
  }

  return (
    <>
      <Retour href="/ajouter">Retour</Retour>
      <h1>Saisie à la main</h1>
      <form className="formulaire" onSubmit={envoyer} noValidate>
        <div className="champ"><label htmlFor="livre-titre">Titre</label><input {...champ('titre')} autoFocus /></div>
        <div className="champ"><label htmlFor="livre-auteur">Auteur</label><input {...champ('auteur')} /></div>
        <div className="cote-a-cote serie-tome">
          <div className="champ"><label htmlFor="livre-serie">Série <span className="discret">(facultatif)</span></label><input {...champ('serie')} /></div>
          <div className="champ"><label htmlFor="livre-tome">Tome</label><input {...champ('tome')} inputMode="numeric" /></div>
        </div>
        <div className="champ"><label htmlFor="livre-isbn">ISBN <span className="discret">(facultatif)</span></label><input {...champ('isbn')} inputMode="numeric" /></div>
        <ChoixStatut valeur={statut} onChange={setStatut} />
        {erreur && <Alerte>{erreur}</Alerte>}
        <div className="actions"><button className="principal" disabled={envoi}>Enregistrer</button></div>
      </form>
    </>
  );
}
