import { expect, test } from 'vitest';
import { normaliserIsbn } from '../../src/commun/isbn';
import { aujourdhui, cle, estDate, joursDepuis } from '../../src/commun/texte';

test.each([
  ['978-2-7234-8852-5', '9782723488525'],
  ['2-07-036002-4', '9782070360024'],
  ['2-205-05290-X', '9782205052909'],
  ['9782723488526', null],
  ['3546430014417', null],
  ['', null],
])('ISBN %s', (saisie, attendu) => expect(normaliserIsbn(saisie)).toBe(attendu));

test('clé de comparaison', () => expect(cle("  L'Étranger – Œuvres ")).toBe('l etranger oeuvres'));
test('le jour change à minuit, heure de Paris', () => {
  expect(aujourdhui(new Date('2026-07-01T21:59:00Z'))).toBe('2026-07-01');
  expect(aujourdhui(new Date('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
});
test('dates', () => {
  expect(estDate('2026-02-30')).toBe(false);
  expect(joursDepuis('2026-03-01', '2026-04-01')).toBe(31);
});
