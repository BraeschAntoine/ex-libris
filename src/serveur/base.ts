import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

/** Ce dont l'API a besoin : une base Postgres quelconque. */
export interface Base {
  query<L extends pg.QueryResultRow>(sql: string, valeurs?: unknown[]): Promise<{ rows: L[]; rowCount: number | null }>;
}

// Une DATE reste un texte « 2026-12-22 » : en objet Date, le fuseau horaire peut la décaler d'un jour.
pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v);

export function ouvrirBase(url: string): pg.Pool {
  const base = new pg.Pool({ connectionString: url, max: 5, connectionTimeoutMillis: 10_000 });
  // Sans écouteur, une connexion inactive coupée par la base arrêterait l'appli.
  base.on('error', (erreur) => console.warn(JSON.stringify({ evenement: 'connexion_base_perdue', erreur: erreur.message })));
  return base;
}

/** Applique les migrations manquantes, chacune en entier ou pas du tout. */
export async function migrer(base: pg.Pool, dossier: string): Promise<void> {
  const client = await base.connect();
  try {
    // Deux conteneurs qui démarrent ensemble passent l'un après l'autre.
    await client.query("SELECT pg_advisory_lock(hashtext('ex_libris.migrations'))");
    // Le schéma peut avoir été créé d'avance, pour un utilisateur sans droit sur le reste de la base.
    const { rows } = await client.query("SELECT to_regnamespace('ex_libris') IS NOT NULL AS existe");
    if (!rows[0].existe) await client.query('CREATE SCHEMA ex_libris');
    await client.query('CREATE TABLE IF NOT EXISTS ex_libris.migrations (nom TEXT PRIMARY KEY, appliquee_le TIMESTAMPTZ NOT NULL DEFAULT now())');
    const faites = new Set((await client.query<{ nom: string }>('SELECT nom FROM ex_libris.migrations')).rows.map((l) => l.nom));

    for (const nom of (await readdir(dossier)).filter((f) => f.endsWith('.sql')).sort()) {
      if (faites.has(nom)) continue;
      await client.query('BEGIN');
      await client.query(await readFile(join(dossier, nom), 'utf8'));
      await client.query('INSERT INTO ex_libris.migrations (nom) VALUES ($1)', [nom]);
      await client.query('COMMIT');
      console.log(JSON.stringify({ evenement: 'migration_appliquee', nom }));
    }
  } finally {
    // Fermer la connexion annule la transaction en cours et rend le verrou.
    client.release(true);
  }
}
