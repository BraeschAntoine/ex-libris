import { useMemo, useState, type FormEvent } from 'react';
import { cle } from '../../commun/texte';
import { TOMES_MAX, type Edition, type Statut, type TomeCatalogue } from '../../commun/types';
import { api, ErreurApi, messageDe } from '../api';
import { useBibliotheque } from '../donnees';
import { Alerte, Chargement, ChoixStatut, pluriel, Retour } from '../elements';
import { aller } from '../navigation';

function ChoixTomes({ editions, nom }: { editions: Edition[]; nom: string }) {
  const { livres, recharger } = useBibliotheque();
  const [edition, setEdition] = useState<Edition | undefined>(editions[0]);
  const [auteur, setAuteur] = useState(editions[0]?.auteur ?? '');
  const [saisie, setSaisie] = useState(String(editions[0]?.tomes.length ?? 1));
  const [sans, setSans] = useState<ReadonlySet<number>>(new Set());
  const [statut, setStatut] = useState<Statut>('a_lire');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  const serie = edition?.serie ?? nom;
  const nombre = /^\d+$/.test(saisie.trim()) ? Math.min(Number(saisie), TOMES_MAX) : 0;
  const tomes = useMemo<TomeCatalogue[]>(() => Array.from({ length: nombre }, (_, i) =>
    edition?.tomes[i] ?? { tome: i + 1, titre: null, isbn: null }), [edition, nombre]);
  const possedes = useMemo(() => {
    const isbns = new Set(livres?.map((l) => l.isbn).filter(Boolean));
    const numeros = new Set(livres?.filter((l) => l.serie && cle(l.serie) === cle(serie)).map((l) => l.tome));
    return new Set(tomes.filter((t) => numeros.has(t.tome) || (t.isbn && isbns.has(t.isbn))).map((t) => t.tome));
  }, [livres, serie, tomes]);
  const choisis = tomes.filter((t) => !possedes.has(t.tome) && !sans.has(t.tome));

  async function ajouter() {
    setEnvoi(true);
    setErreur(null);
    try {
      await api.ajouterSerie({ serie, auteur, statut, tomes: choisis });
      await recharger();
      aller('/');
    } catch (e) { setErreur(messageDe(e)); setEnvoi(false); }
  }

  return (
    <div className="serie-choix">
      {editions.length > 1 && (
        <div className="champ"><label htmlFor="edition">Édition</label>
          <select id="edition" value={edition?.id} onChange={(e) => {
            const choisie = editions.find((x) => x.id === e.target.value)!;
            setEdition(choisie); setAuteur(choisie.auteur); setSaisie(String(choisie.tomes.length)); setSans(new Set());
          }}>
            {editions.map((x) => <option key={x.id} value={x.id}>{x.serie}, {pluriel(x.tomes.length, 'tome')} ({x.detail || 'éditeur inconnu'})</option>)}
          </select></div>
      )}
      <div className="cote-a-cote">
        <div className="champ"><label htmlFor="nombre">Nombre de tomes</label>
          <input id="nombre" inputMode="numeric" value={saisie} onChange={(e) => setSaisie(e.target.value)} /></div>
        <ChoixStatut valeur={statut} onChange={setStatut} />
      </div>
      {!edition && <div className="champ"><label htmlFor="serie-auteur">Auteur</label>
        <input id="serie-auteur" autoComplete="off" value={auteur} onChange={(e) => setAuteur(e.target.value)} /></div>}

      <fieldset className="tomes">
        <legend>Décoche les tomes que tu n'as pas</legend>
        <div className="actions">
          <button type="button" className="lien" onClick={() => setSans(new Set())}>Tout cocher</button>
          <button type="button" className="lien" onClick={() => setSans(new Set(tomes.map((t) => t.tome)))}>Tout décocher</button>
        </div>
        <div className="tomes-grille">
          {tomes.map((t) => {
            const deja = possedes.has(t.tome);
            return (
              <label key={t.tome}>
                <input type="checkbox" disabled={deja} checked={!deja && !sans.has(t.tome)} onChange={(e) => {
                  const s = new Set(sans);
                  if (e.target.checked) s.delete(t.tome); else s.add(t.tome);
                  setSans(s);
                }} />
                <span><strong>Tome {t.tome}</strong> <span className="discret">{deja ? 'déjà là' : t.titre ?? (edition ? 'absent du catalogue' : '')}</span></span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {erreur && <Alerte>{erreur}</Alerte>}
      <div className="barre-action">
        <button className="principal" disabled={envoi || !livres || choisis.length === 0} onClick={() => void ajouter()}>
          {choisis.length ? `Ajouter ${pluriel(choisis.length, 'livre')}` : 'Aucun tome à ajouter'}
        </button>
      </div>
    </div>
  );
}

export function AjouterSerie() {
  const [nom, setNom] = useState('');
  const [recherche, setRecherche] = useState<{ nom: string; editions?: Edition[]; echec?: string } | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function chercher(e: FormEvent) {
    e.preventDefault();
    const demande = nom.trim();
    if (!demande) return setErreur('Indique le nom de la série');
    setErreur(null);
    setRecherche({ nom: demande });
    let resultat;
    try {
      const editions = await api.chercherSerie(demande);
      resultat = { nom: demande, editions, echec: editions.length ? undefined : 'Série introuvable dans le catalogue' };
    } catch (x) {
      if (!(x instanceof ErreurApi && x.statut === 502)) { setErreur(messageDe(x)); return setRecherche(null); }
      resultat = { nom: demande, editions: [], echec: x.message };
    }
    // Ne remplace pas une recherche lancée entre-temps.
    setRecherche((r) => (r?.nom === demande ? resultat : r));
  }

  const attente = recherche !== null && !recherche.editions;
  return (
    <>
      <Retour href="/ajouter">Retour</Retour>
      <h1>Ajouter une série</h1>
      <form className="formulaire" onSubmit={chercher} noValidate>
        <div className="champ"><label htmlFor="serie">Nom de la série</label>
          <div className="avec-bouton">
            <input id="serie" autoFocus autoComplete="off" placeholder="One Piece, Blacksad…" value={nom} onChange={(e) => setNom(e.target.value)} />
            <button disabled={attente}>Chercher</button>
          </div></div>
        {erreur && <Alerte>{erreur}</Alerte>}
      </form>
      {attente && <><p className="discret">Recherche au catalogue de la BnF. Il est lent : compte jusqu'à une minute pour une longue série.</p><Chargement /></>}
      {recherche?.echec && <p className="note" role="status"><strong>{recherche.echec}</strong><br />Tu peux créer « {recherche.nom} » en indiquant le nombre de tomes.</p>}
      {recherche?.editions && <ChoixTomes key={recherche.nom} editions={recherche.editions} nom={recherche.nom} />}
    </>
  );
}
