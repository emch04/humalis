import { describe, it, expect, vi, beforeEach } from 'vitest';
import { stripTypeScriptTypes } from 'node:module';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur, VERSIONS_SERVEUR } from '../src/cibles/serveur/projet.js';
import { VERSIONS } from '../src/cibles/web/projet.js';
import { programme } from './analyse/aide.js';

// Les packs @astratra branchés sur ce que Humalis produit : tout s'active par variables d'environnement.
const SERVEUR = [
  'serveur "boutique" :',
  '>connexion google',
  '>donnee produit :',
  '>>nom : texte',
  '>route "produits" :',
  '>>tout le monde peut lire produit',
  '>>seul admin peut creer produit',
  '',
];

const ADMIN = programme(
  ...SERVEUR,
  'page "connexion" :',
  '>titre "Connexion"',
  '',
  'page "commandes" reservee a admin sinon vers "connexion" :',
  '>titre "Produits"',
  '>variable produits = []',
  '>quand la page se charge :',
  '>>envoyer requete vers "produits" dans produits',
  '>pour chaque p dans produits :',
  '>>texte p.nom',
);

const VITRINE = programme(
  ...SERVEUR,
  'page "accueil" :',
  '>titre "Accueil"',
  '>variable produits = []',
  '>quand la page se charge :',
  '>>envoyer requete vers "produits" dans produits',
);

const STATIQUE = programme('page "accueil" :', '>titre "Accueil"');

const application = (source: string) => {
  const resultat = compiler(source);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return resultat.application!;
};
const serveurDe = (source: string) => genererProjetServeur(application(source).serveurs[0], { nom: 'boutique', source: 'boutique.humalis' });

/** Exécute un fichier produit sans dépendance : ses types retirés, chargé comme un module. */
async function executer<T>(code: string): Promise<T> {
  // Un module neuf à chaque fois : son état ne passe pas d'un essai à l'autre.
  const js = `${stripTypeScriptTypes(code, { mode: 'transform' })}\n// ${Math.random()}\n`;
  return (await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)) as T;
}

/** Une fausse base : garde les requêtes, répond ce que dit le test. */
function fauxPool(repondre: (texte: string, valeurs?: unknown[]) => Record<string, unknown>[] = () => []) {
  const requetes: { texte: string; valeurs?: unknown[] }[] = [];
  return {
    requetes,
    query: async (texte: string, valeurs?: unknown[]) => {
      requetes.push({ texte, valeurs });
      return { rows: repondre(texte, valeurs), rowCount: 0 };
    },
  };
}

describe('le serveur produit, sans variable', () => {
  const fichiers = serveurDe(ADMIN);

  it('épingle les packs à leur version exacte', () => {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    // Aucune surveillance intégrée (décision du mainteneur, 17 novembre 2026) : « quand une erreur arrive » branche celle de son choix.
    expect(paquet.dependencies['@astratra/centrale']).toBeUndefined();
    expect(paquet.dependencies['@astratra/credentials']).toBe(VERSIONS_SERVEUR.credentials);
    expect(paquet.devDependencies['@astratra/tooling']).toBe(VERSIONS_SERVEUR.tooling);
    expect(paquet.scripts['audit:deps']).toBe('astratra audit:deps');
    expect(paquet.scripts['audit:secrets']).toBe('astratra audit:secrets');
    // Pas de dépendance gratuite : la résilience n'apporte rien à une instance unique.
    expect(paquet.dependencies['@astratra/resilience']).toBeUndefined();
    expect(paquet.dependencies.undici).toBeUndefined();
  });

  it('.env.exemple dit chaque variable, sans aucune valeur', () => {
    const env = fichiers.get('.env.exemple')!;
    expect(env).not.toContain('CENTRALE');
    for (const nom of ['HUMALIS_SESSION', 'HUMALIS_SESSION_MAX', 'ENCRYPTION_KEY', 'GOOGLE_CLIENT_ID']) {
      expect(env).toContain(`\n${nom}=\n`);
    }
  });

  it('ne charge les packs facultatifs qu’à la demande', () => {
    expect(fichiers.has('src/humalis/centrale.ts')).toBe(false);
    expect(fichiers.get('src/humalis/coffre.ts')).toContain("await import('@astratra/credentials')");
    for (const nom of ['src/humalis/coffre.ts']) {
      expect(fichiers.get(nom)).not.toMatch(/^import \{.*from '@astratra/m);
    }
  });

  it('les routes du coffre sont gardées : connecté, admin, puis CSRF', () => {
    expect(fichiers.get('src/serveur.ts')).toContain("app.use('/auth/cles', authMiddleware, authorizeAdmin, csrfMiddleware, coffre ? coffre.routes(authorizeAdmin) : coffreFerme);");
  });

  it('relit GOOGLE_CLIENT_ID à chaque demande', () => {
    expect(fichiers.get('src/demarrer.ts')).toContain('googleClientId: () => process.env.GOOGLE_CLIENT_ID || undefined');
    expect(fichiers.get('src/serveur.ts')).toContain('const google = verificateurGoogle();');
  });

  it('un serveur sans clé à gérer garde son coffre fermé, sans lire ENCRYPTION_KEY', () => {
    const sansGoogle = serveurDe(programme('serveur "b" :', '>donnee produit :', '>>nom : texte', '>route "produits" :', '>>tout le monde peut lire produit'));
    expect(sansGoogle.get('src/humalis/coffre.ts')).not.toContain('GOOGLE_CLIENT_ID');
    expect(sansGoogle.get('src/demarrer.ts')).not.toContain('GOOGLE_CLIENT_ID');
  });
});

describe('le magasin des clés', () => {
  it('écrit des requêtes paramétrées : la valeur chiffrée passe en paramètre, jamais dans le texte', async () => {
    const { creerMagasinCles } = await executer<{ creerMagasinCles: (pool: unknown) => { upsert: (l: object) => Promise<void>; findAll: () => Promise<{ key: string; value: string; secret: boolean }[]> } }>(serveurDe(ADMIN).get('src/humalis/coffre.ts')!);
    const pool = fauxPool((texte) => (texte.startsWith('SELECT') ? [{ cle: 'GOOGLE_CLIENT_ID', valeur: 'chiffre', secret: true, modifie_le: new Date(0), modifie_par: null }] : []));
    const magasin = creerMagasinCles(pool);
    await magasin.upsert({ key: 'GOOGLE_CLIENT_ID', value: 'iv.tag.chiffre', secret: true, updatedBy: 'admin-1' });
    const insertion = pool.requetes.find((r) => r.texte.startsWith('INSERT'))!;
    expect(insertion.valeurs).toEqual(['GOOGLE_CLIENT_ID', 'iv.tag.chiffre', true, 'admin-1']);
    expect(insertion.texte).not.toContain('iv.tag.chiffre');
    expect(await magasin.findAll()).toMatchObject([{ key: 'GOOGLE_CLIENT_ID', value: 'chiffre', secret: true }]);
    // La table n'est créée qu'une fois.
    expect(pool.requetes.filter((r) => r.texte.startsWith('CREATE')).length).toBe(1);
  });

  it('une base absente au premier appel est réessayée, pas oubliée pour toujours', async () => {
    const { creerMagasinCles } = await executer<{ creerMagasinCles: (pool: unknown) => { findAll: () => Promise<unknown[]> } }>(serveurDe(ADMIN).get('src/humalis/coffre.ts')!);
    let panne = true;
    const magasin = creerMagasinCles({
      query: async () => {
        if (panne) throw new Error('base injoignable');
        return { rows: [] };
      },
    });
    await expect(magasin.findAll()).rejects.toThrow('base injoignable');
    panne = false;
    await expect(magasin.findAll()).resolves.toEqual([]);
  });
});

interface Magasin {
  save(l: Record<string, unknown>): Promise<unknown>;
  findByHash(h: string): Promise<Record<string, unknown> | null>;
  markConsumed(id: string, at: number): Promise<unknown>;
  revokeFamily(f: string, at: number): Promise<unknown>;
  debutDeFamille(f: string): Promise<number | null>;
}

describe('la borne absolue de la session', () => {
  const JOUR = 86_400_000;
  const ligne = (id: string, familyId: string, createdAt: number) => ({ id, familyId, userId: 'u1', hash: `h-${id}`, createdAt, expiresAt: createdAt + 3 * JOUR, consumedAt: null, revokedAt: null });
  const charger = () =>
    executer<{ creerMagasinMemoire: () => Magasin; creerMagasinPostgres: (pool: unknown) => Magasin; plafonner: (m: Magasin, o: object) => Magasin }>(serveurDe(ADMIN).get('src/humalis/renouvellements.ts')!);

  it('un jeton renouvelé n’expire jamais après connexion + maximum', async () => {
    const { creerMagasinMemoire, plafonner } = await charger();
    let maintenant = 0;
    const magasin = plafonner(creerMagasinMemoire(), { maximumMs: 30 * JOUR, horloge: () => maintenant });
    await magasin.save(ligne('a', 'f1', 0));
    expect((await magasin.findByHash('h-a'))!.expiresAt).toBe(3 * JOUR);
    await magasin.save(ligne('b', 'f1', 20 * JOUR));
    expect((await magasin.findByHash('h-b'))!.expiresAt).toBe(23 * JOUR);
    await magasin.save(ligne('c', 'f1', 29 * JOUR));
    // 29 + 3 jours dépasseraient : la borne reste à 30, depuis la toute première connexion.
    expect((await magasin.findByHash('h-c'))!.expiresAt).toBe(30 * JOUR);
    // Une autre connexion est une autre famille, avec sa propre borne.
    await magasin.save(ligne('d', 'f2', 29 * JOUR));
    expect((await magasin.findByHash('h-d'))!.expiresAt).toBe(32 * JOUR);
    maintenant = 0;
  });

  it('deux onglets au même instant passent ; après le délai de grâce, le rejeu reste un rejeu', async () => {
    const { creerMagasinMemoire, plafonner } = await charger();
    let maintenant = 1000;
    const magasin = plafonner(creerMagasinMemoire(), { maximumMs: 30 * JOUR, horloge: () => maintenant, graceMs: 10_000 });
    await magasin.save(ligne('a', 'f1', 0));
    await magasin.markConsumed('a', maintenant);
    maintenant += 5000;
    expect((await magasin.findByHash('h-a'))!.consumedAt).toBeNull();
    // Le second usage n'allonge pas le délai : le premier compte.
    await magasin.markConsumed('a', maintenant);
    maintenant += 6000;
    expect((await magasin.findByHash('h-a'))!.consumedAt).toBe(1000);
  });

  it('la révocation passe avant le délai de grâce', async () => {
    const { creerMagasinMemoire, plafonner } = await charger();
    const magasin = plafonner(creerMagasinMemoire(), { maximumMs: 30 * JOUR, horloge: () => 1000 });
    await magasin.save(ligne('a', 'f1', 0));
    await magasin.markConsumed('a', 1000);
    await magasin.revokeFamily('f1', 1000);
    expect((await magasin.findByHash('h-a'))!.consumedAt).toBe(1000);
  });

  it('dans PostgreSQL : l’empreinte seule, en paramètres, et le début de famille survit aux rotations', async () => {
    const { creerMagasinPostgres, plafonner } = await charger();
    const pool = fauxPool((texte) => (texte.includes('MIN(debut)') ? [{ debut: '1000' }] : []));
    const magasin = plafonner(creerMagasinPostgres(pool), { maximumMs: 30 * JOUR, horloge: () => 0 });
    await magasin.save(ligne('b', 'f1', 2 * JOUR));
    const insertion = pool.requetes.find((r) => r.texte.startsWith('INSERT'))!;
    expect(insertion.valeurs).toEqual(['b', 'f1', 'u1', 'h-b', 2 * JOUR, 1000, 5 * JOUR, null, null]);
    expect(insertion.texte).toContain('VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)');
    expect(pool.requetes.map((r) => r.texte).join(' ')).not.toContain('jeton');
  });
});


