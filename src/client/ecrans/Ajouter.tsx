import { Icone, Retour } from '../elements';
import { aller } from '../navigation';

const CHOIX = [
  ['camera', '/ajouter/scanner', 'Scanner un code-barres', 'Un livre après l’autre, avec la caméra ou en tapant le numéro.'],
  ['serie', '/ajouter/serie', 'Ajouter une série', 'Tous les tomes d’un coup, sauf ceux qui te manquent.'],
  ['crayon', '/ajouter/main', 'Saisir à la main', 'Pour un livre ancien, rare ou sans code-barres.'],
] as const;

export const Ajouter = () => (
  <>
    <Retour href="/">Retour</Retour>
    <h1>Nouveau livre</h1>
    <div className="choix">
      {CHOIX.map(([icone, chemin, nom, aide], i) => (
        <button key={chemin} aria-describedby={`aide-${i}`} aria-label={nom} onClick={() => aller(chemin)}>
          <Icone nom={icone} /><span><strong>{nom}</strong><span id={`aide-${i}`} className="discret">{aide}</span></span>
        </button>
      ))}
    </div>
  </>
);
