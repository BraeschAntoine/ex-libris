import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Livre } from '../commun/types';
import { api, messageDe } from './api';

interface Donnees { livres: Livre[] | null; erreur: string | null; recharger: () => Promise<void> }
const Contexte = createContext<Donnees>({ livres: null, erreur: null, recharger: async () => {} });
export const useBibliotheque = () => useContext(Contexte);

export function Bibliotheque({ children }: { children: ReactNode }) {
  const [livres, setLivres] = useState<Livre[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const derniere = useRef(0);

  const recharger = useCallback(async () => {
    const numero = ++derniere.current;
    try {
      const recus = await api.livres();
      if (numero !== derniere.current) return; // une demande plus récente est partie
      setLivres(recus);
      setErreur(null);
    } catch (e) {
      if (numero === derniere.current) setErreur(messageDe(e));
    }
  }, []);

  useEffect(() => {
    void recharger();
    // En revenant sur l'appli, on voit ce qui a changé depuis l'autre appareil.
    const auRetour = () => { if (document.visibilityState === 'visible') void recharger(); };
    document.addEventListener('visibilitychange', auRetour);
    return () => document.removeEventListener('visibilitychange', auRetour);
  }, [recharger]);

  const valeur = useMemo(() => ({ livres, erreur, recharger }), [livres, erreur, recharger]);
  return <Contexte value={valeur}>{children}</Contexte>;
}
