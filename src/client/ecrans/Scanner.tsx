import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { normaliserIsbn } from '../../commun/isbn';
import type { NouveauLivre, Statut } from '../../commun/types';
import { api, ErreurApi, messageDe } from '../api';
import { useBibliotheque } from '../donnees';
import { Alerte, Chargement, ChoixStatut, Dos, nomTome, Retour } from '../elements';
import { aller, Lien } from '../navigation';

type Etape =
  | { nom: 'scan' }
  | { nom: 'recherche' }
  | { nom: 'trouve'; livre: NouveauLivre; possede: string | null }
  | { nom: 'echec'; message: string; isbn: string };

export function Scanner() {
  const { recharger } = useBibliotheque();
  const [etape, setEtape] = useState<Etape>({ nom: 'scan' });
  const [camera, setCamera] = useState(true);
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [ajoute, setAjoute] = useState<string | null>(null);
  const [statut, setStatut] = useState<Statut>('a_lire');
  const [envoi, setEnvoi] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const dernier = useRef<string | null>(null); // le livre qu'on vient de traiter est encore devant la caméra

  const chercher = useCallback(async (isbn: string) => {
    dernier.current = isbn;
    setErreur(null);
    setAjoute(null);
    setEtape({ nom: 'recherche' });
    try {
      setEtape({ nom: 'trouve', ...(await api.chercherIsbn(isbn)) });
    } catch (e) {
      const message = e instanceof ErreurApi && e.statut === 502 ? `${e.message}. Réessaie, ou saisis le livre toi-même.` : messageDe(e);
      setEtape({ nom: 'echec', message, isbn });
    }
  }, []);

  useEffect(() => {
    if (etape.nom !== 'scan' || !camera) return;
    const arret = new AbortController();
    import('../camera')
      .then(({ lireCodeBarres }) => lireCodeBarres(video.current!, dernier.current, arret.signal))
      .then((isbn) => { if (!arret.signal.aborted) { navigator.vibrate?.(60); void chercher(isbn); } })
      .catch(() => { if (!arret.signal.aborted) setCamera(false); });
    return () => arret.abort();
  }, [etape.nom, camera, chercher]);

  function chercherSaisie(e: FormEvent) {
    e.preventDefault();
    const isbn = normaliserIsbn(saisie);
    if (!isbn) return setErreur("Ce numéro n'est pas un ISBN valide");
    void chercher(isbn);
  }
  const suivant = () => { setSaisie(''); setErreur(null); setEtape({ nom: 'scan' }); };

  async function ajouter(livre: NouveauLivre) {
    setEnvoi(true);
    setErreur(null);
    try {
      await api.ajouter({ ...livre, statut });
      void recharger();
      setAjoute(livre.titre);
      suivant();
    } catch (e) { setErreur(messageDe(e)); } finally { setEnvoi(false); }
  }

  return (
    <>
      <Retour href="/ajouter">Retour</Retour>
      <h1>Scanner</h1>
      <p role="status" className={ajoute ? 'ajoute' : 'invisible'}>{ajoute && `« ${ajoute} » est dans ta bibliothèque. Au suivant !`}</p>

      {etape.nom === 'scan' && (
        <div className="scan">
          {camera ? (
            <div className="viseur"><video ref={video} muted playsInline /><p>Place le code-barres dans l'image</p></div>
          ) : (
            <p className="note">La caméra n'est pas accessible. Autorise-la dans ton navigateur, ou tape le numéro sous le code-barres.</p>
          )}
          <form className="formulaire" onSubmit={chercherSaisie} noValidate>
            <div className="champ"><label htmlFor="isbn">ISBN</label>
              <div className="avec-bouton">
                <input id="isbn" inputMode="numeric" autoComplete="off" placeholder="978…" value={saisie} onChange={(e) => setSaisie(e.target.value)} />
                <button>Chercher</button>
              </div></div>
            {erreur && <Alerte>{erreur}</Alerte>}
          </form>
        </div>
      )}
      {etape.nom === 'recherche' && <Chargement />}
      {etape.nom === 'trouve' && (
        <div className="trouve">
          <div className="fiche-tete">
            <Dos livre={etape.livre} grand />
            <div>
              <h2>{etape.livre.titre}</h2>
              <p>{etape.livre.auteur}</p>
              {nomTome(etape.livre) !== etape.livre.titre && <p className="discret">{nomTome(etape.livre)}</p>}
            </div>
          </div>
          {etape.possede ? (
            <>
              <p className="note"><strong>Déjà dans ta bibliothèque</strong><br /><Lien href={`/livres/${etape.possede}`}>Voir sa fiche</Lien></p>
              <div className="actions"><button className="principal" onClick={suivant}>Scanner un autre livre</button></div>
            </>
          ) : (
            <>
              <ChoixStatut valeur={statut} onChange={setStatut} />
              {erreur && <Alerte>{erreur}</Alerte>}
              <div className="actions">
                <button className="principal" disabled={envoi} onClick={() => void ajouter(etape.livre)}>Ajouter à ma bibliothèque</button>
                <button onClick={suivant}>Ignorer</button>
              </div>
            </>
          )}
        </div>
      )}
      {etape.nom === 'echec' && (
        <>
          <Alerte>{etape.message}</Alerte>
          <p className="discret chiffres">ISBN {etape.isbn}</p>
          <div className="actions">
            <button className="principal" onClick={() => aller('/ajouter/main', { isbn: etape.isbn })}>Saisir à la main</button>
            <button onClick={() => void chercher(etape.isbn)}>Réessayer</button>
            <button onClick={suivant}>Scanner un autre livre</button>
          </div>
        </>
      )}
    </>
  );
}
