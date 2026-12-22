import type { Page } from '@playwright/test';
import { filmerCodeBarres } from './camera';
import { expect, livre, ouvrir, test } from './outils';

test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${filmerCodeBarres('9782723488525')}`],
  },
});

async function ouvrirScan(page: Page) {
  await ouvrir(page, 'Bibliothèque');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('button', { name: 'Scanner un code-barres' }).click();
}

/** Sous la caméra, un champ permet toujours de taper le numéro. */
async function taperIsbn(page: Page, isbn: string) {
  await ouvrirScan(page);
  await page.getByLabel('ISBN').fill(isbn);
  await page.getByRole('button', { name: 'Chercher' }).click();
}

test('scanner un code-barres ajoute le bon livre, avec sa série et son tome', async ({ page, context }) => {
  await context.grantPermissions(['camera']);
  await ouvrirScan(page);
  await expect(page.getByRole('heading', { name: 'Romance dawn' })).toBeVisible({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Ajouter à ma bibliothèque' }).click();

  await ouvrir(page, 'Bibliothèque');
  await expect(livre(page, 'Romance dawn')).toContainText('Eiichirō Oda');
  await expect(livre(page, 'Romance dawn')).toContainText('One piece, tome 1');
});

test('si je refuse la caméra, je peux taper le numéro', async ({ page }) => {
  await ouvrirScan(page);
  await expect(page.getByText("La caméra n'est pas accessible")).toBeVisible();
  await page.getByLabel('ISBN').fill('978-2-7234-8852-5');
  await page.getByRole('button', { name: 'Chercher' }).click();
  await expect(page.getByRole('heading', { name: 'Romance dawn' })).toBeVisible();
});

test('un vieux livre catalogué avec un ISBN à 10 chiffres est trouvé', async ({ page }) => {
  await taperIsbn(page, '9782070360024');
  await expect(page.getByRole('heading', { name: "L'Étranger" })).toBeVisible();
  // « Folio, 2 » est une collection d'éditeur, pas une série.
  await expect(page.getByText(/tome 2/i)).toHaveCount(0);
});

test('un livre que j’ai déjà est signalé au lieu d’être ajouté en double', async ({ page }) => {
  await taperIsbn(page, '9782723488525');
  await page.getByRole('button', { name: 'Ajouter à ma bibliothèque' }).click();
  await taperIsbn(page, '978-2-7234-8852-5');
  await expect(page.getByText('Déjà dans ta bibliothèque')).toBeVisible();
  await ouvrir(page, 'Bibliothèque');
  await expect(livre(page, 'Romance dawn')).toHaveCount(1);
});

test('un numéro mal tapé est refusé', async ({ page }) => {
  await taperIsbn(page, '9782723488526');
  await expect(page.getByText("Ce numéro n'est pas un ISBN valide")).toBeVisible();
});

for (const [cas, isbn, message] of [
  ['livre inconnu', '9780000000002', 'Livre introuvable dans le catalogue'],
  ['catalogue en panne', '9780000000019', 'Le catalogue ne répond pas'],
] as const) {
  test(`${cas} : je peux le saisir à la main`, async ({ page }) => {
    await taperIsbn(page, isbn);
    await expect(page.getByText(message)).toBeVisible();
    await page.getByRole('button', { name: 'Saisir à la main' }).click();
    await page.getByLabel('Titre').fill('Livre rare');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await ouvrir(page, 'Bibliothèque');
    await expect(livre(page, 'Livre rare')).toBeVisible();
  });
}
