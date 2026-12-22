import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { CatalogueIndisponible, lireReponse, regrouperEditions } from '../../src/serveur/bnf';

const notices = (nom: string) =>
  lireReponse(readFileSync(new URL(`../acceptance/catalogue/${nom}.xml`, import.meta.url), 'utf8')).notices;

describe('notices réelles', () => {
  test('un tome relié à sa série', () => {
    expect(notices('isbn-9782723488525')[0]).toMatchObject(
      { titre: 'Romance dawn', auteur: 'Eiichirō Oda', isbn: '9782723488525', serie: 'One piece', tome: 1, francais: true });
  });
  test("une collection d'éditeur n'est pas une série, et l'ISBN à 10 chiffres est converti", () => {
    expect(notices('isbn-9782070360024')[0]).toMatchObject({ titre: "L'Étranger", isbn: '9782070360024', serie: null, tome: null });
  });
  test('Blacksad : édition française complète en premier, avec les bons titres', () => {
    const [premiere] = regrouperEditions(notices('serie-blacksad'), 'blacksad');
    expect(premiere).toMatchObject({ serie: 'Blacksad', auteur: 'Juan Díaz Canales' });
    expect(premiere!.detail).toContain('Dargaud');
    expect(premiere!.tomes.map((t) => t.titre)).toEqual([
      'Quelque part entre les ombres', 'Arctic-Nation', 'Ame rouge', "L'enfer, le silence", 'Amarillo',
      'Alors, tout tombe, première partie', 'Alors, tout tombe, seconde partie']);
    expect(premiere!.tomes.every((t) => t.isbn)).toBe(true);
  });
});

const n = (tome: number, serieId: string | null = 'a', plus: { serie?: string; isbn?: string; annee?: string } = {}) =>
  ({ titre: `T${tome}`, auteur: 'X', isbn: null, serie: 'Test', tome, serieId, francais: true, editeur: '', annee: '', ...plus });

test("le nom exact passe avant une série dérivée plus longue", () => {
  const derivee = [1, 2, 3, 4].map((t) => n(t, 'b', { serie: 'La collection Test au cinéma' }));
  expect(regrouperEditions([...derivee, n(1), n(2), n(3)], 'test')[0]!.serie).toBe('Test');
});

test("à nombre de tomes égal, l'édition avec ISBN passe avant l'ancienne", () => {
  const ancienne = [1, 2].map((t) => n(t, 'a', { annee: '1955' }));
  const recente = [1, 2].map((t) => n(t, 'b', { annee: '1999', isbn: `97820000000${t}` }));
  expect(regrouperEditions([...ancienne, ...recente], 'test')[0]!.id).toBe('b');
});

test("une longue collection sans ISBN (figurines, kiosque) ne passe pas devant les vrais albums", () => {
  const figurines = [1, 2, 3, 4, 5, 6].map((t) => n(t, 'b', { serie: 'Test, la galerie' }));
  const albums = [1, 2].map((t) => n(t, 'a', { serie: 'Une aventure de Test', isbn: `97820000000${t}` }));
  expect(regrouperEditions([...figurines, ...albums], 'test')[0]!.serie).toBe('Une aventure de Test');
});

test('les marques de tri de la BnF disparaissent des noms', () => {
  const xml = `<r:searchRetrieveResponse xmlns:r="r" xmlns:m="m"><r:numberOfRecords>1</r:numberOfRecords><r:records><r:record><r:recordData><m:record>
    <m:datafield tag="200"><m:subfield code="a">&#136;Le &#137;papyrus &amp; César</m:subfield></m:datafield>
    <m:datafield tag="461"><m:subfield code="t">&#136;Une &#137;aventure d'Astérix..</m:subfield><m:subfield code="v">36</m:subfield></m:datafield>
  </m:record></r:recordData></r:record></r:records></r:searchRetrieveResponse>`;
  expect(lireReponse(xml).notices[0]).toMatchObject({ titre: 'Le papyrus & César', serie: "Une aventure d'Astérix", tome: 36 });
});

test('un trou dans une série est gardé, pour être complété', () => {
  const [e] = regrouperEditions([n(1), n(3), n(4, null)], 'test');
  expect(e!.tomes.map((t) => t.titre)).toEqual(['T1', null, 'T3', 'T4']);
});

test('une réponse inattendue compte comme une panne, pas comme un livre inconnu', () => {
  expect(() => lireReponse('<html>maintenance</html>')).toThrow(CatalogueIndisponible);
});
