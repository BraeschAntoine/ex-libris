import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';

const abonnes = new Set<() => void>();
const prevenir = () => abonnes.forEach((f) => f());
window.addEventListener('popstate', prevenir);

export function aller(chemin: string, etat?: unknown) {
  history.pushState(etat ?? null, '', chemin);
  window.scrollTo(0, 0);
  prevenir();
}
export const useChemin = () => useSyncExternalStore(
  (f) => { abonnes.add(f); return () => abonnes.delete(f); },
  () => location.pathname,
);

export function Lien({ href, onClick, ...reste }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a href={href} {...reste} onClick={(e) => {
      onClick?.(e);
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      aller(href);
    }} />
  );
}
