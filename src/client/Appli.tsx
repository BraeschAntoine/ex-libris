import { Bibliotheque, useBibliotheque } from './donnees';
import { Icone } from './elements';
import { Ajouter } from './ecrans/Ajouter';
import { AjouterMain } from './ecrans/AjouterMain';
import { AjouterSerie } from './ecrans/AjouterSerie';
import { Etagere } from './ecrans/Etagere';
import { Fiche } from './ecrans/Fiche';
import { Prets } from './ecrans/Prets';
import { Scanner } from './ecrans/Scanner';
import { Lien, useChemin } from './navigation';

function Ecran({ chemin }: { chemin: string }) {
  const fiche = /^\/livres\/([^/]+)$/.exec(chemin);
  if (fiche) return <Fiche key={fiche[1]} id={decodeURIComponent(fiche[1]!)} />;
  switch (chemin) {
    case '/': return <Etagere />;
    case '/prets': return <Prets />;
    case '/ajouter': return <Ajouter />;
    case '/ajouter/scanner': return <Scanner />;
    case '/ajouter/serie': return <AjouterSerie />;
    case '/ajouter/main': return <AjouterMain />;
    default: return <><h1>Page introuvable</h1><p><Lien href="/">Revenir à mes livres</Lien></p></>;
  }
}

function Navigation({ chemin }: { chemin: string }) {
  const prets = useBibliotheque().livres?.filter((l) => l.pret).length ?? 0;
  const surPrets = chemin === '/prets';
  return (
    <header className="barre">
      <span className="marque">Ex-libris</span>
      <nav aria-label="Principale">
        <Lien href="/" aria-current={surPrets ? undefined : 'page'}><Icone nom="livres" />Bibliothèque</Lien>
        <Lien href="/prets" aria-current={surPrets ? 'page' : undefined}>
          <Icone nom="prets" />Prêts{prets > 0 && <span className="compteur">{prets}</span>}
        </Lien>
      </nav>
    </header>
  );
}

export function Appli() {
  const chemin = useChemin();
  return (
    <Bibliotheque>
      <Navigation chemin={chemin} />
      <main><Ecran chemin={chemin} /></main>
    </Bibliotheque>
  );
}
