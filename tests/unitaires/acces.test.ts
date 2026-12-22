import { expect, test } from 'vitest';
import app from '../../src/serveur/index';

const DB = { query: async () => ({ rows: [], rowCount: 0 }) };
const production = { DB, CATALOGUE_URL: '', URL_PUBLIQUE: 'https://ex-libris.example', ACCESS_EQUIPE: 'equipe', ACCESS_AUDIENCE: 'aud' };
const appel = (url: string, env: object, init: RequestInit = {}) =>
  app.request(url, { ...init, headers: { 'X-Test-Utilisateur': 'pirate@test.invalid', ...init.headers } }, env);

test("en production, l'en-tête de test ne connecte personne", async () => {
  expect((await appel('https://ex-libris.example/api/livres', production)).status).toBe(401);
});
test('même avec AUTH_LOCALE posée par erreur, une adresse publique est refusée', async () => {
  expect((await appel('https://ex-libris.example/api/livres', { ...production, AUTH_LOCALE: '1' })).status).toBe(401);
});
test('un faux jeton Access est refusé', async () => {
  expect((await appel('https://ex-libris.example/api/livres', production, { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } })).status).toBe(401);
});
test('sans réglage Access, tout est fermé', async () => {
  expect((await appel('https://ex-libris.example/api/livres', { ...production, ACCESS_EQUIPE: '' })).status).toBe(401);
});
test("une autre origine ne peut rien modifier", async () => {
  const env = { ...production, AUTH_LOCALE: '1', URL_PUBLIQUE: 'http://localhost' };
  expect((await appel('http://localhost/api/livres', env)).status).toBe(200);
  expect((await appel('http://localhost/api/livres', env, { method: 'POST', body: '{}', headers: { Origin: 'https://mechant.example' } })).status).toBe(403);
  expect((await appel('http://localhost/api/livres', env, { method: 'POST', body: '{}' })).status).toBe(403);
});
