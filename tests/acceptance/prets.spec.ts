import type { Page } from '@playwright/test';
import { ajouterALaMain, expect, livre, ouvrir, ouvrirFiche, test } from './outils';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-10T12:00:00+01:00'));
  await ajouterALaMain(page, 'Dune', 'Frank Herbert');
});

async function preter(page: Page, a: string, le: string) {
  await page.getByRole('button', { name: 'Prêter' }).click();
  await page.getByLabel('Prêté à').fill(a);
  await page.getByLabel('Date du prêt').fill(le);
  await page.getByRole('button', { name: 'Confirmer le prêt' }).click();
}

test('je vois à qui j’ai prêté un livre et depuis quand', async ({ page }) => {
  await ouvrirFiche(page, 'Dune');
  await preter(page, 'Camille', '2026-03-01');
  await expect(page.getByText('Prêté à Camille')).toBeVisible();

  await ouvrir(page, 'Prêts');
  await expect(livre(page, 'Dune')).toContainText('Camille');
  await expect(livre(page, 'Dune')).toContainText('1 mars 2026');
  await expect(livre(page, 'Dune')).toContainText('9 jours');

  // Le livre reste dans ma bibliothèque, signalé comme prêté.
  await ouvrir(page, 'Bibliothèque');
  await expect(livre(page, 'Dune')).toContainText('Camille');
});

test('un livre déjà prêté ne peut pas être prêté une deuxième fois', async ({ page, context }) => {
  await ouvrirFiche(page, 'Dune');
  // Deuxième onglet ouvert avant le prêt : il propose encore de prêter.
  const vieilOnglet = await context.newPage();
  await vieilOnglet.goto(page.url());
  await expect(vieilOnglet.getByRole('button', { name: 'Prêter' })).toBeVisible();

  await preter(page, 'Camille', '2026-03-01');
  await expect(page.getByText('Prêté à Camille')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Prêter' })).toHaveCount(0);

  await preter(vieilOnglet, 'Sacha', '2026-03-02');
  await expect(vieilOnglet.getByText('déjà prêté à Camille')).toBeVisible();
});

test('un livre rendu quitte les prêts mais garde son historique', async ({ page }) => {
  await ouvrirFiche(page, 'Dune');
  await preter(page, 'Camille', '2026-03-01');
  await page.getByRole('button', { name: 'Marquer comme rendu' }).click();
  await expect(page.getByRole('button', { name: 'Prêter' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Historique des prêts' })).toContainText('Camille');

  await ouvrir(page, 'Prêts');
  await expect(page.getByText('Aucun prêt en cours')).toBeVisible();
});

test('un prêt daté du futur est refusé', async ({ page }) => {
  await ouvrirFiche(page, 'Dune');
  await preter(page, 'Camille', '2026-03-11');
  await expect(page.getByText('La date ne peut pas être dans le futur')).toBeVisible();
  await ouvrir(page, 'Prêts');
  await expect(page.getByText('Aucun prêt en cours')).toBeVisible();
});
