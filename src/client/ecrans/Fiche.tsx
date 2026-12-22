import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { aujourdhui, joursDepuis } from '../../commun/texte';
import type { LivreDetaille, Statut } from '../../commun/types';
import { api, ErreurApi, messageDe } from '../api';
import { useBibliotheque } from '../donnees';
import { Alerte, Chargement, ChoixStatut, dateLongue, Dos, duree, nomTome, Retour } from '../elements';
import { aller } from '../navigation';

function FormulairePret({ onValider, onAnnuler }: { onValider: (a: string, le: string) => Promise<void>; onAnnuler: () => void }) {
  const [a, setA] = useState('');
  const [le, setLe] = useState(() => aujourdhui());
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!a.trim()) return setErreur('Indique à qui tu prêtes ce livre');
    if (!le) return setErreur('Indique la date du prêt');
    if (le > aujourdhui()) return setErreur('La date ne peut pas être dans le futur');
    setErreur(null);
    setEnvoi(true);
    try { await onValider(a, le); } catch (x) { setErreur(messageDe(x)); setEnvoi(false); }
  }

  return (
    <form className="formulaire" onSubmit={envoyer} noValidate>
      <div className="cote-a-cote">
        <div className="champ"><label htmlFor="pret-a">Prêté à</label>
          <input id="pret-a" autoFocus autoComplete="off" maxLength={100} value={a} onChange={(e) => setA(e.target.value)} /></div>
        <div className="champ"><label htmlFor="pret-le">Date du prêt</label>
          <input id="pret-le" type="date" max={aujourdhui()} value={le} onChange={(e) => setLe(e.target.value)} /></div>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="actions">
        <button className="principal" disabled={envoi}>Confirmer le prêt</button>
        <button type="button" onClick={onAnnuler}>Annuler</button>
      </div>
    </form>
  );
}

export function Fiche({ id }: { id: string }) {
  const { recharger } = useBibliotheque();
  const [livre, setLivre] = useState<LivreDetaille | null>(null);
  const [introuvable, setIntrouvable] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [prete, setPrete] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const dialogue = useRef<HTMLDialogElement>(null);

  const charger = useCallback(async () => {
    try { setLivre(await api.livre(id)); setErreur(null); } catch (e) {
      if (e instanceof ErreurApi && e.statut === 404) setIntrouvable(true); else setErreur(messageDe(e));
    }
  }, [id]);
  useEffect(() => { void charger(); }, [charger]);

  /** Lance une action, puis relit la fiche et la bibliothèque. */
  async function agir(action: () => Promise<unknown>) {
    setErreur(null);
    setMessage('');
    setOccupe(true);
    try { await action(); await charger(); void recharger(); return true; } catch (e) { setErreur(messageDe(e)); return false; } finally { setOccupe(false); }
  }

  if (introuvable) return <><Retour href="/">Retour</Retour><h1>Livre introuvable</h1><p>Il a peut-être été supprimé.</p></>;
  if (!livre) return <><Retour href="/">Retour</Retour>{erreur ? <Alerte>{erreur}</Alerte> : <Chargement />}</>;

  const tome = nomTome(livre);
  return (
    <article className="fiche">
      <Retour href="/">Retour</Retour>
      <div className="fiche-tete">
        <Dos livre={livre} grand />
        <div>
          <h1>{livre.titre}</h1>
          {livre.auteur && <p>{livre.auteur}</p>}
          {tome && tome !== livre.titre && <p className="discret">{tome}</p>}
          {livre.isbn && <p className="discret chiffres">ISBN {livre.isbn}</p>}
        </div>
      </div>
      {erreur && <Alerte>{erreur}</Alerte>}

      <div className="statut">
        <ChoixStatut valeur={livre.statut} onChange={async (statut: Statut) => {
          const avant = livre;
          setLivre({ ...livre, statut });
          if (await agir(() => api.changerStatut(id, statut))) setMessage('Enregistré'); else setLivre(avant);
        }} />
        <span role="status" className="confirmation">{message}</span>
      </div>

      <section className="bloc" aria-labelledby="titre-pret">
        <h2 id="titre-pret">Prêt</h2>
        {livre.pret ? (
          <div className="pret-actuel">
            <p><strong>Prêté à {livre.pret.a}</strong><br />
              <span className="discret">le {dateLongue(livre.pret.depuis)}, {duree(joursDepuis(livre.pret.depuis))}</span></p>
            <button className="principal" disabled={occupe} onClick={() => void agir(() => api.rendre(id))}>Marquer comme rendu</button>
          </div>
        ) : prete ? (
          <FormulairePret onAnnuler={() => setPrete(false)} onValider={async (a, le) => {
            await api.preter(id, a, le);
            setPrete(false);
            await charger();
            void recharger();
          }} />
        ) : (
          <button onClick={() => { setMessage(''); setPrete(true); }}>Prêter</button>
        )}
      </section>

      {livre.historique.some((p) => p.renduLe) && (
        <section className="bloc" aria-labelledby="titre-historique">
          <h2 id="titre-historique">Historique des prêts</h2>
          <ul className="historique">
            {livre.historique.filter((p) => p.renduLe).map((p) => (
              <li key={p.id}><strong>{p.a}</strong> <span className="discret">du {dateLongue(p.depuis)} au {dateLongue(p.renduLe!)}</span></li>
            ))}
          </ul>
        </section>
      )}

      <button className="danger" onClick={() => dialogue.current?.showModal()}>Supprimer</button>
      <dialog ref={dialogue} aria-labelledby="titre-suppression">
        <h2 id="titre-suppression">Supprimer « {livre.titre} » ?</h2>
        <p>{livre.pret ? `Ce livre est chez ${livre.pret.a}. ` : ''}Le livre et l'historique de ses prêts seront effacés.</p>
        <div className="actions">
          <button className="danger plein" disabled={occupe} onClick={async () => {
            setOccupe(true);
            try { await api.supprimer(id); await recharger(); aller('/'); } catch (e) { setErreur(messageDe(e)); setOccupe(false); dialogue.current?.close(); }
          }}>Supprimer</button>
          <button autoFocus onClick={() => dialogue.current?.close()}>Annuler</button>
        </div>
      </dialog>
    </article>
  );
}
