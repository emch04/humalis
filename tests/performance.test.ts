import { describe, it, expect, vi } from 'vitest';
import { stripTypeScriptTypes } from 'node:module';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { programme, erreurs } from './analyse/aide.js';

// « Les serveurs doivent servir ce qui est demandé ; certaines choses déjà en avance, d'autres en arrière-plan » (le mainteneur).
const SERVEUR = [
  'serveur "boutique" :',
  '>donnee produit :',
  '>>nom : texte',
  '>>prix : nombre',
  '>>visible : booleen',
  '>donnee photo_produit :',
  '>>produit : texte',
  '>>image : image',
  '>>ordre : nombre',
  '>donnee commande :',
  '>>nom : texte',
  '>route "produits" :',
  '>>tout le monde peut lire produit',
  '>>seul admin peut modifier produit',
  '>route "photos" :',
  '>>tout le monde peut lire photo_produit',
  '>>seul admin peut modifier photo_produit',
  '>route "commandes" :',
  '>>tout le monde peut creer commande',
  '>>seul admin peut lire commande',
  '',
];

/** La fiche d'un produit, comme celle de Boutique Démo : toutes les photos lues, une seule montrée. */
const fiche = (...calculs: string[]) =>
  programme(
    ...SERVEUR,
    'page "accueil" :',
    '>titre "Boutique"',
    '>variable produits = []',
    '>variable commandes = []',
    '>quand la page se charge :',
    '>>envoyer requete vers "produits" dans produits',
    '>>envoyer requete vers "commandes" dans commandes',
    '>pour chaque p dans produits :',
    '>>lien p.nom vers "produit" avec id p.id',
    '',
    'page "produit" avec parametre id :',
    '>variable produit = rien',
    '>variable photos = []',
    '>quand la page se charge :',
    '>>envoyer requete vers "produits" avec id dans produit',
    '>>envoyer requete vers "photos" dans photos',
    ...(calculs.length > 0 ? calculs : ['>calcul ses_photos = photos dont produit est egal a id']),
    '>calcul galerie = trier ses_photos par ordre',
    '>titre "{produit.nom}"',
    '>pour chaque ph dans galerie :',
    '>>image ph.image avec description "Une vue"',
  );

const options = { nom: 'boutique', adresse: 'https://boutique.exemple', source: 'b.humalis' };
const application = (texte: string) => {
  const { application, diagnostics } = compiler(texte);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const serveur = () => genererProjetServeur(application(fiche()).serveurs[0], { nom: 'boutique', source: 'b.humalis' });

/** Un module TypeScript produit, exécuté tel quel (ses imports de types disparaissent). */
async function charger<T>(code: string, remplacements: [string, string][] = []): Promise<T> {
  let texte = code;
  for (const [avant, apres] of remplacements) {
    expect(texte).toContain(avant);
    texte = texte.replace(avant, apres);
  }
  // Un module neuf à chaque fois : son état (sa mémoire) ne passe pas d'un essai à l'autre.
  const unique = `\n// ${Math.random()}\n`;
  return import(`data:text/javascript;base64,${Buffer.from(stripTypeScriptTypes(texte) + unique).toString('base64')}`);
}

describe('performance — le programme de départ', () => {
  it('l’analyse accepte la fiche produit', () => {
    expect(erreurs(fiche())).toEqual([]);
  });
});

describe('performance — 1. le serveur compresse ses réponses', () => {
  type Reponse = {
    statusCode: number;
    headersSent: boolean;
    entetes: Map<string, unknown>;
    envoye: unknown;
    ecrit: boolean;
    vary(nom: string): void;
    getHeader(nom: string): unknown;
    setHeader(nom: string, valeur: unknown): void;
    write(...valeurs: unknown[]): boolean;
    end(corps?: unknown): unknown;
  };
  const fausseReponse = (type: string): Reponse => {
    const reponse: Reponse = {
      statusCode: 200,
      headersSent: false,
      entetes: new Map<string, unknown>([['content-type', type]]),
      envoye: undefined,
      ecrit: false,
      vary(nom) {
        reponse.entetes.set('vary', nom);
      },
      getHeader: (nom) => reponse.entetes.get(nom.toLowerCase()),
      setHeader: (nom, valeur) => void reponse.entetes.set(nom.toLowerCase(), valeur),
      write: () => (reponse.ecrit = true),
      end(corps) {
        reponse.envoye = corps;
        return reponse;
      },
    };
    return reponse;
  };
  async function compresser(accepte: string, corps: string, type = 'application/json; charset=utf-8', avant?: (r: Reponse) => void) {
    const { compresser } = await charger<{ compresser: (req: unknown, res: unknown, next: () => void) => void }>(serveur().get('src/humalis/compresser.ts')!);
    const reponse = fausseReponse(type);
    compresser({ method: 'GET', headers: { 'accept-encoding': accepte } }, reponse, () => {});
    avant?.(reponse);
    reponse.end(corps);
    await vi.waitFor(() => expect(reponse.envoye).toBeDefined());
    return reponse;
  }
  const grand = JSON.stringify(Array.from({ length: 200 }, (_, i) => ({ id: String(i), nom: 'Maillot domicile', prix: 25 })));

  it('écrit un petit intergiciel, sans dépendance, monté avant les routes des données', () => {
    const fichiers = serveur();
    expect(fichiers.get('src/humalis/compresser.ts')).toContain("import { brotliCompress, constants, gzip } from 'node:zlib';");
    const paquet = JSON.parse(fichiers.get('package.json')!);
    expect(Object.keys(paquet.dependencies)).not.toContain('compression');
    const code = fichiers.get('src/serveur.ts')!;
    // Dans extendRoutes : après les en-têtes de sécurité du pack, avant les routes (et leur 404 final).
    expect(code.indexOf('app.use(compresser);')).toBeGreaterThan(code.indexOf('extendRoutes: (app, contexte) => {'));
    expect(code.indexOf('app.use(compresser);')).toBeLessThan(code.indexOf("app.use('/api/produits', routeProduits);"));
  });

  it('brotli quand le navigateur l’accepte, sinon gzip ; « q=0 » refuse un codage', async () => {
    const br = await compresser('gzip, deflate, br', grand);
    expect(br.entetes.get('content-encoding')).toBe('br');
    expect(brotliDecompressSync(br.envoye as Buffer).toString()).toBe(grand);
    expect(br.entetes.get('content-length')).toBe((br.envoye as Buffer).length);
    expect(br.entetes.get('vary')).toBe('Accept-Encoding');
    const gz = await compresser('gzip, br;q=0', grand);
    expect(gz.entetes.get('content-encoding')).toBe('gzip');
    expect(gunzipSync(gz.envoye as Buffer).toString()).toBe(grand);
  });

  it('laisse tel quel : une petite réponse, un type non textuel, sans codage accepté, un flux', async () => {
    expect((await compresser('br', '{"a":1}')).entetes.get('content-encoding')).toBeUndefined();
    expect((await compresser('br', grand, 'image/png')).entetes.get('content-encoding')).toBeUndefined();
    expect((await compresser('identity', grand)).entetes.get('content-encoding')).toBeUndefined();
    // Un flux (événements du serveur) : rien n'est retenu ni compressé.
    const flux = await compresser('br', grand, 'text/event-stream', (r) => r.write('data: 1\n\n'));
    expect(flux.entetes.get('content-encoding')).toBeUndefined();
    expect(flux.envoye).toBe(grand);
  });
});

describe('performance — 2. le cache HTTP des lectures', () => {
  const code = serveur().get('src/serveur.ts')!;

  it('ce que tout le monde peut lire : court, puis resservi pendant la relecture ; ETag d’Express gardé', () => {
    expect(code).toContain("res.set('Cache-Control', `${cookie ? 'private' : 'public'}, max-age=30, stale-while-revalidate=300`);");
    // Un relais ne garde jamais une réponse qui pose un cookie (le premier jeton CSRF d'un visiteur).
    expect(code).toContain("const cookie = res.getHeader('Set-Cookie') !== undefined;");
    expect(code).toContain("routeProduits.get('/', lecturePublique, ...acces.toutLeMonde,");
    expect(code).toContain("routeProduits.get('/:id', lecturePublique, ...acces.toutLeMonde,");
    // Rien ne coupe l'ETag d'Express (il est faible par défaut) : la relecture répond 304.
    expect(code).not.toMatch(/set\('etag'|disable\('etag'\)/);
  });

  it('une lecture réservée ou une erreur ne se garde jamais', () => {
    expect(code).toContain("res.set('Cache-Control', 'private, no-store');");
    expect(code).toContain("routeCommandes.get('/', lecturePrivee, ...acces.seulAdmin,");
    expect(code).toContain("else sansCache(res).status(404).json({ erreur: introuvable('produit') });");
    // Les tests produits vérifient l'en-tête sur le vrai serveur.
    const tests = serveur().get('tests/regles.test.ts')!;
    expect(tests).toContain("expect(reponse.headers['cache-control']).toBe('public, max-age=30, stale-while-revalidate=300');");
    expect(tests).toContain("expect(reponse.headers['cache-control']).toBe('private, no-store');");
  });
});

describe('performance — 5. ne pas tout télécharger', () => {

  it('le serveur filtre par les champs de la donnée, ignore les autres clés, et découpe avec limite et depuis', async () => {
    const fichiers = serveur();
    const { lireFiltres } = await charger<{ lireFiltres(s: Record<string, unknown>, r: Record<string, unknown>): unknown }>(fichiers.get('src/humalis/verifier.ts')!);
    const schema = { produit: 'texte', ordre: 'nombre', visible: 'booleen', image: 'image' };
    expect(lireFiltres(schema, { produit: 'a', inconnu: 'x', image: 'y' })).toEqual({ egal: { produit: 'a' }, limite: 1000 });
    expect(lireFiltres(schema, { ordre: '2', visible: 'vrai', limite: '10', depuis: '20' })).toEqual({ egal: { ordre: 2, visible: true }, limite: 10, depuis: 20 });
    // Une valeur qui ne peut pas être celle du champ ne trouve rien ; une tranche mal écrite est ignorée.
    expect(lireFiltres(schema, { ordre: 'deux' })).toBeNull();
    expect(lireFiltres(schema, { produit: ['a', 'b'] })).toBeNull();
    expect(lireFiltres(schema, { limite: '-1' })).toEqual({ egal: {}, limite: 1000 });
    // Une limite demandée au-delà du plafond est ramenée au plafond.
    expect(lireFiltres(schema, { limite: '999999' })).toEqual({ egal: {}, limite: 1000 });
    expect(fichiers.get('src/serveur.ts')).toContain('res.json(filtres ? await stockages.photoProduit.lister(filtres) : []);');
  });

  it('le stockage applique les filtres : en mémoire, et dans PostgreSQL par une requête paramétrée', async () => {
    const stockage = serveur().get('src/humalis/stockage.ts')!;
    const { creerStockageMemoire, creerStockagePostgres } = await charger<{
      creerStockageMemoire(): { creer(v: Record<string, unknown>): Promise<unknown>; lister(f?: unknown): Promise<Record<string, unknown>[]> };
      creerStockagePostgres(pool: unknown, table: string): { lister(f?: unknown): Promise<unknown> };
    }>(stockage);
    const memoire = creerStockageMemoire();
    for (const [produit, ordre] of [['a', 1], ['b', 2], ['a', 3], ['a', 4]] as const) await memoire.creer({ produit, ordre });
    expect((await memoire.lister({ egal: { produit: 'a' } })).map((p) => p.ordre)).toEqual([1, 3, 4]);
    expect((await memoire.lister({ egal: { produit: 'a' }, limite: 1, depuis: 1 })).map((p) => p.ordre)).toEqual([3]);
    expect(await memoire.lister()).toHaveLength(4);
    const requetes: [string, unknown[] | undefined][] = [];
    const pool = { query: async (texte: string, valeurs?: unknown[]) => (requetes.push([texte, valeurs]), { rows: [] }) };
    await creerStockagePostgres(pool, 'humalis_photo').lister({ egal: { produit: 'a' }, limite: 20, depuis: 40 });
    expect(requetes.at(-1)).toEqual(['SELECT id, data FROM humalis_photo WHERE data @> $1::jsonb ORDER BY cree_le, id LIMIT $2 OFFSET $3', ['{"produit":"a"}', 20, 40]]);
  });
});
