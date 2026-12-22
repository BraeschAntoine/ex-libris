import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { Hono } from 'hono';
import { migrer, ouvrirBase } from './base';
import api, { type Env } from './index';

const lire = (nom: string) => process.env[nom] || undefined;
const exiger = (nom: string) => {
  const v = lire(nom);
  if (v) return v;
  console.error(`Variable manquante : ${nom} (voir .env.example)`);
  process.exit(1);
};

const base = ouvrirBase(exiger('DATABASE_URL'));
const env: Env = {
  DB: base,
  CATALOGUE_URL: lire('CATALOGUE_URL') ?? 'https://catalogue.bnf.fr',
  URL_PUBLIQUE: new URL(exiger('URL_PUBLIQUE')).origin,
  // Vides, l'API refuse tout le monde.
  ACCESS_EQUIPE: lire('ACCESS_EQUIPE') ?? '',
  ACCESS_AUDIENCE: lire('ACCESS_AUDIENCE') ?? '',
  AUTH_LOCALE: lire('AUTH_LOCALE'),
};

const SECURITE = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Referrer-Policy': 'same-origin',
  'X-Content-Type-Options': 'nosniff',
};

const site = new Hono<{ Bindings: Env }>();
site.use(async (c, suite) => {
  await suite();
  for (const [nom, valeur] of Object.entries(SECURITE)) c.header(nom, valeur);
});
// Pour la surveillance du conteneur : ouvert, mais ne dit que « ok ».
site.get('/sante', async (c) => {
  try {
    await base.query('SELECT 1');
    return c.text('ok');
  } catch {
    return c.text('base injoignable', 503);
  }
});
site.route('/', api);
site.all('/api/*', (c) => c.json({ message: 'Introuvable' }, 404));

site.use('/assets/*', serveStatic({ root: './dist', onFound: (_, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));
site.get('/assets/*', (c) => c.notFound());
site.use('*', serveStatic({ root: './dist', onFound: (_, c) => c.header('Cache-Control', 'no-cache') }));
// Les adresses des écrans (« /livres/… ») sont gérées par l'interface.
site.get('*', serveStatic({ path: './dist/index.html', onFound: (_, c) => c.header('Cache-Control', 'no-cache') }));

await migrer(base, 'migrations');

const serveur = serve({
  fetch: (requete) => site.fetch(requete, env),
  port: Number(lire('PORT') ?? 8787),
  // La connexion locale remplace Cloudflare Access : elle n'est jamais joignable d'une autre machine.
  hostname: env.AUTH_LOCALE ? '127.0.0.1' : '0.0.0.0',
}, ({ address, port }) => console.log(`Ex-libris écoute sur http://${address}:${port}`));

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, () => {
    serveur.close(() => void base.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 8_000).unref();
  });
}
