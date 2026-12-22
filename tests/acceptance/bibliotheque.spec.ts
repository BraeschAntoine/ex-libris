import { ajouterALaMain, EN_TETE_UTILISATEUR, expect, livre, ouvrir, ouvrirFiche, test } from './outils';

test('un livre ajouté se retrouve sur mon autre appareil', async ({ page, browser, utilisateur }) => {
  await ajouterALaMain(page, 'La Horde du Contrevent', 'Alain Damasio');

  const autreAppareil = await browser.newContext({ extraHTTPHeaders: { [EN_TETE_UTILISATEUR]: utilisateur } });
  const autrePage = await autreAppareil.newPage();
  await ouvrir(autrePage, 'Bibliothèque');
  await expect(livre(autrePage, 'La Horde du Contrevent')).toContainText('Alain Damasio');
  await autreAppareil.close();
});

test("personne d'autre ne voit ma bibliothèque, même avec le lien d'un livre", async ({ page, browser }) => {
  await ajouterALaMain(page, 'Journal intime', 'Moi');
  await ouvrirFiche(page, 'Journal intime');

  const intrus = await browser.newContext({ extraHTTPHeaders: { [EN_TETE_UTILISATEUR]: 'intrus@test.invalid' } });
  const pageIntrus = await intrus.newPage();
  await pageIntrus.goto(page.url());
  await expect(pageIntrus.getByText('Livre introuvable')).toBeVisible();
  await expect(pageIntrus.getByText('Journal intime')).toHaveCount(0);
  await intrus.close();
});

test('la recherche ignore les accents et les majuscules, sur le titre et sur l’auteur', async ({ page }) => {
  await ajouterALaMain(page, "L'Étranger", 'Albert Camus');
  await ajouterALaMain(page, 'Dune', 'Frank Herbert');

  const recherche = page.getByRole('searchbox', { name: 'Rechercher' });
  await recherche.fill('etranger');
  await expect(livre(page, 'Dune')).toHaveCount(0);
  await expect(livre(page, "L'Étranger")).toBeVisible();

  await recherche.fill('HERBERT');
  await expect(livre(page, "L'Étranger")).toHaveCount(0);
  await expect(livre(page, 'Dune')).toBeVisible();
});

test('un livre passe de « À lire » à « En cours » puis « Lu »', async ({ page }) => {
  await ajouterALaMain(page, 'Dune', 'Frank Herbert');
  await ouvrirFiche(page, 'Dune');
  const statut = page.getByRole('combobox', { name: 'Statut' });
  await expect(statut.locator('option:checked')).toHaveText('À lire');

  for (const [choisi, autre] of [['En cours', 'À lire'], ['Lu', 'En cours']] as const) {
    await statut.selectOption(choisi);
    await expect(page.getByText('Enregistré')).toBeVisible();
    await ouvrir(page, 'Bibliothèque');
    await page.getByRole('radio', { name: autre, exact: true }).check();
    await expect(page.getByText('Aucun livre')).toBeVisible();
    await page.getByRole('radio', { name: choisi, exact: true }).check();
    await expect(livre(page, 'Dune')).toBeVisible();
    await ouvrirFiche(page, 'Dune');
  }
});

test('un livre sans titre est refusé', async ({ page }) => {
  await ouvrir(page, 'Bibliothèque');
  await page.getByRole('button', { name: 'Ajouter' }).click();
  await page.getByRole('button', { name: 'Saisir à la main' }).click();
  await page.getByLabel('Titre').fill('   ');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Le titre est obligatoire')).toBeVisible();
  await ouvrir(page, 'Bibliothèque');
  await expect(page.getByText('Aucun livre')).toBeVisible();
});

test('supprimer un livre demande confirmation', async ({ page }) => {
  await ajouterALaMain(page, 'Dune', 'Frank Herbert');
  await ouvrirFiche(page, 'Dune');

  await page.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Annuler' }).click();
  await ouvrir(page, 'Bibliothèque');
  await ouvrirFiche(page, 'Dune');

  await page.getByRole('button', { name: 'Supprimer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Supprimer' }).click();
  await ouvrir(page, 'Bibliothèque');
  await expect(page.getByText('Aucun livre')).toBeVisible();
});
