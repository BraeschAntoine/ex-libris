import { randomUUID } from 'node:crypto';
import { test as base, expect, type Page } from '@playwright/test';

/** En-tête accepté uniquement par `npm run dev:test`, à la place de Cloudflare Access. */
export const EN_TETE_UTILISATEUR = 'X-Test-Utilisateur';

/** Chaque test a son propre utilisateur, donc sa propre bibliothèque vide. */
export const test = base.extend<{ utilisateur: string }>({
  utilisateur: async ({}, use) => use(`${randomUUID()}@test.invalid`),
  extraHTTPHeaders: async ({ utilisateur }, use) => use({ [EN_TETE_UTILISATEUR]: utilisateur }),
});
export { expect };

export type Statut = 'À lire' | 'En cours' | 'Lu';

export async function ouvrir(page: Page, ecran: 'Bibliothèque' | 'Prêts') {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('link', { name: ecran }).click();
  await expect(page.getByRole('heading', { level: 1, name: ecran })).toBeVisible();
}

/** Un livre dans la liste affichée. */
export const livre = (page: Page, titre: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('link', { name: titre, exact: true }) });

export async function ajouterALaMain(page: Page, titre: string, auteur: string) {
  await ouvrir(page, 'Bibliothèque');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('button', { name: 'Saisir à la main' }).click();
  await page.getByLabel('Titre').fill(titre);
  await page.getByLabel('Auteur').fill(auteur);
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(livre(page, titre)).toBeVisible();
}

export async function ouvrirFiche(page: Page, titre: string) {
  await livre(page, titre).getByRole('link', { name: titre, exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible();
}
