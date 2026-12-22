const cleEan = (douze: string) =>
  String((10 - ([...douze].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);

const cleIsbn10 = (neuf: string) => {
  const reste = (11 - ([...neuf].reduce((s, c, i) => s + Number(c) * (10 - i), 0) % 11)) % 11;
  return reste === 10 ? 'X' : String(reste);
};

/** Ramène un ISBN à 10 ou 13 chiffres, avec ou sans tirets, à 13 chiffres. `null` s'il est invalide. */
export function normaliserIsbn(saisie: string): string | null {
  const brut = saisie.replace(/[\s\-‐‑–]/g, '').toUpperCase();
  if (/^97[89]\d{10}$/.test(brut)) return cleEan(brut.slice(0, 12)) === brut[12] ? brut : null;
  if (/^\d{9}[\dX]$/.test(brut) && cleIsbn10(brut.slice(0, 9)) === brut[9]) {
    const douze = `978${brut.slice(0, 9)}`;
    return douze + cleEan(douze);
  }
  return null;
}
