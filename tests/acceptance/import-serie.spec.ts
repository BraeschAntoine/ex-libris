import type { Page } from '@playwright/test';
import { expect, livre, ouvrir, test } from './outils';

// Dans les vraies données de la BnF, « Blacksad » mélange l'édition française (7 tomes),
// une édition espagnole, des rééditions, des intégrales et des hors-séries.
async function chercherSerie(page: Page, nom = 'Blacksad') {
  await ouvrir(page, 'Bibliothèque');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('button', { name: 'Ajouter une série' }).click();
  await page.getByLabel('Nom de la série').fill(nom);
  await page.getByRole('button', { name: 'Chercher' }).click();
}
const tome = (page: Page, n: number) => page.getByRole('checkbox', { name: new RegExp(`^Tome ${n}\\b`) });
const tomesPossedes = (page: Page) => page.getByRole('listitem').filter({ hasText: /Blacksad, tome \d/ });

test('« je les ai tous » ajoute toute la série en une fois', async ({ page }) => {
  await chercherSerie(page);
  // Tout est coché d'avance, une seule fois par tome.
  await expect(page.getByRole('checkbox', { name: /^Tome/, checked: true })).toHaveCount(7);
  await page.getByRole('combobox', { name: 'Statut' }).selectOption('Lu');
  await page.getByRole('button', { name: 'Ajouter 7 livres' }).click();

  await ouvrir(page, 'Bibliothèque');
  await page.getByRole('radio', { name: 'Lu', exact: true }).check();
  await expect(tomesPossedes(page)).toHaveCount(7);
  for (let n = 1; n <= 7; n++) await expect(tomesPossedes(page).nth(n - 1)).toContainText(`Blacksad, tome ${n}`);
  await expect(livre(page, 'Amarillo')).toContainText('Blacksad, tome 5');
  await expect(page.getByText('Un lugar entre las sombras')).toHaveCount(0);
});

test('je peux décocher les tomes qui me manquent, puis compléter plus tard sans doublon', async ({ page }) => {
  await chercherSerie(page);
  await tome(page, 3).uncheck();
  await tome(page, 6).uncheck();
  await page.getByRole('button', { name: 'Ajouter 5 livres' }).click();
  await ouvrir(page, 'Bibliothèque');
  await expect(tomesPossedes(page)).toHaveCount(5);

  await chercherSerie(page);
  await expect(tome(page, 1)).toBeDisabled();
  await expect(tome(page, 3)).toBeEnabled();
  await page.getByRole('button', { name: 'Ajouter 2 livres' }).click();
  await ouvrir(page, 'Bibliothèque');
  await expect(tomesPossedes(page)).toHaveCount(7);
});

test('un tome absent du catalogue est ajouté quand même', async ({ page }) => {
  await chercherSerie(page);
  await page.getByLabel('Nombre de tomes').fill('8');
  await expect(tome(page, 8)).toBeChecked();
  await page.getByRole('button', { name: 'Ajouter 8 livres' }).click();
  await ouvrir(page, 'Bibliothèque');
  await expect(livre(page, 'Blacksad, tome 8')).toBeVisible();
});

test('une série inconnue du catalogue peut être créée à la main', async ({ page }) => {
  await chercherSerie(page, 'Ma série introuvable');
  await expect(page.getByText('Série introuvable dans le catalogue')).toBeVisible();
  await page.getByLabel('Nombre de tomes').fill('3');
  await page.getByRole('button', { name: 'Ajouter 3 livres' }).click();
  await ouvrir(page, 'Bibliothèque');
  for (const n of [1, 2, 3]) await expect(livre(page, `Ma série introuvable, tome ${n}`)).toBeVisible();
});
