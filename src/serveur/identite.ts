import { createRemoteJWKSet, jwtVerify } from 'jose';

export interface Reglages {
  ACCESS_EQUIPE: string;
  ACCESS_AUDIENCE: string;
  /** Posé uniquement par les scripts de développement local. */
  AUTH_LOCALE?: string;
}

const cles = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/** Adresse e-mail de la personne connectée, ou `null`. */
export async function identifier(requete: Request, env: Reglages): Promise<string | null> {
  // Double verrou : une variable absente de la production, et un serveur qui n'écoute alors que cette machine (main.ts).
  if (env.AUTH_LOCALE === '1' && ['localhost', '127.0.0.1'].includes(new URL(requete.url).hostname))
    return requete.headers.get('X-Test-Utilisateur') ?? 'local@test.invalid';

  const jeton = requete.headers.get('Cf-Access-Jwt-Assertion');
  if (!jeton || !env.ACCESS_EQUIPE || !env.ACCESS_AUDIENCE) return null;
  const emetteur = `https://${env.ACCESS_EQUIPE}.cloudflareaccess.com`;
  if (!cles.has(emetteur)) cles.set(emetteur, createRemoteJWKSet(new URL(`${emetteur}/cdn-cgi/access/certs`)));
  try {
    const { payload } = await jwtVerify(jeton, cles.get(emetteur)!, { issuer: emetteur, audience: env.ACCESS_AUDIENCE });
    return typeof payload.email === 'string' && payload.email ? payload.email.toLowerCase() : null;
  } catch {
    return null;
  }
}
