/** Forme comparable d'un texte : sans accents, sans casse, sans ponctuation. */
export const cle = (texte: string) =>
  texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replaceAll('œ', 'oe').replaceAll('æ', 'ae')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export const aujourdhui = (maintenant = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(maintenant);

export const estDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.startsWith(v) === true;

export const joursDepuis = (date: string, jour = aujourdhui()) =>
  Math.round((Date.parse(jour) - Date.parse(date)) / 86_400_000);
