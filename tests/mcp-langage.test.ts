import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { tableDesChemins } from '../src/cibles/serveur/entree.js';
import { limitesDuServeur } from '../src/machine/serveur/limites.js';
import { PACKS } from '../src/packs.js';

/**
 * Étape IA3 (Zone 4) : MCP dans les deux sens (P15 : client MCP dans un agent ; P16 : serveur MCP HTTP streamable).
 * Vérifie la grammaire validée, l'analyse, la RI, chaque refus avec sa ligne, et le code produit.
 */

const BOUTIQUE_MCP = `serveur "boutique" :
    roles gerant
    ia
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande par compte :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"

    agent "conseiller" :
        consignes "Tu aides les clients."
        peut lire produit
        peut utiliser les outils de "meteo"

    route "aide" :
        connecte peut parler a agent "conseiller"

    route "outils" :
        agent externe connecte peut lire produit
        agent externe connecte peut faire "rembourser" sur commande avec accord
`;

const erreurs = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => `L${d.ligne}: ${d.message}`);

const application = (source: string) => {
  const { application: a, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return a!;
};

describe('P15 et P16 : MCP dans les deux sens (grammaire, analyse, RI)', () => {
  it('compile P15 et P16 ensemble et produit la RI attendue', () => {
    const app = application(BOUTIQUE_MCP);
    const s = app.serveurs[0]!;
    const conseiller = s.agents!.find((a) => a.nom === 'conseiller')!;
    expect(conseiller.outils).toEqual([
      { genre: 'lire', donnee: 'produit' },
      { genre: 'mcp', source: 'meteo' },
    ]);

    expect(s.routesMcp).toEqual([
      {
        adresse: 'outils',
        outils: [
          { genre: 'lire', donnee: 'produit', qui: 'connecte' },
          { genre: 'faire', action: 'rembourser', donnee: 'commande', qui: 'connecte', accord: 'personne' },
        ],
      },
    ]);
    // Les routes MCP ne polluent pas les routes de données ordinaires.
    expect(s.routes.map((r) => r.adresse)).toEqual(['produits', 'commandes']);
  });

  it('compile P16 seul (sans bloc agent ni ia) avec rôle et accord de rôle', () => {
    const src = `serveur "boutique" :
    roles gerant
    donnee produit :
        nom : texte
    donnee commande :
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    route "outils" :
        agent externe connecte peut lire produit
        agent externe gerant peut faire "rembourser" sur commande avec accord de gerant
`;
    const app = application(src);
    const s = app.serveurs[0]!;
    expect(s.agents).toBeUndefined();
    expect(s.routesMcp).toEqual([
      {
        adresse: 'outils',
        outils: [
          { genre: 'lire', donnee: 'produit', qui: 'connecte' },
          { genre: 'faire', action: 'rembourser', donnee: 'commande', qui: 'role:gerant', accord: 'gerant' },
        ],
      },
    ]);
  });

  it('compile P16 avec action sans accord et rôle admin', () => {
    const src = `serveur "boutique" :
    donnee commande :
        statut : texte au depart "ouverte"
    route "commandes" :
        seul admin peut lire commande
        seul admin peut faire "archiver" sur commande :
            changer commande.statut par "archivee"
    route "outils" :
        agent externe admin peut lire commande
        agent externe seul admin peut faire "archiver" sur commande
`;
    const app = application(src);
    expect(app.serveurs[0]!.routesMcp).toEqual([
      {
        adresse: 'outils',
        outils: [
          { genre: 'lire', donnee: 'commande', qui: 'admin' },
          { genre: 'faire', action: 'archiver', donnee: 'commande', qui: 'admin' },
        ],
      },
    ]);
  });
});

describe('P15 et P16 : refus à la compilation, avec la ligne', () => {
  it('refuse P15 mal formé (« peut utiliser ... » sans « les outils de "..." »)', () => {
    const src = BOUTIQUE_MCP.replace('peut utiliser les outils de "meteo"', 'peut utiliser "meteo"');
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]).toMatch(/^L20:/);
    expect(errs[0]).toContain('peut utiliser les outils de "meteo"');
  });

  it('refuse un nom de serveur MCP invalide (adresse ou vide)', () => {
    const src = BOUTIQUE_MCP.replace('"meteo"', '"https://meteo.example"');
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]).toMatch(/^L20:/);
  });

  it('refuse deux noms de serveurs MCP donnant les mêmes réglages .env (« Meteo » et « meteo »)', () => {
    const src = BOUTIQUE_MCP.replace(
      'peut utiliser les outils de "meteo"',
      'peut utiliser les outils de "meteo"\n        peut utiliser les outils de "Meteo"',
    );
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs.some((e) => e.includes('HUMALIS_MCP_METEO'))).toBe(true);
  });

  it('refuse un doublon P15 dans le même agent', () => {
    const src = BOUTIQUE_MCP.replace(
      'peut utiliser les outils de "meteo"',
      'peut utiliser les outils de "meteo"\n        peut utiliser les outils de "meteo"',
    );
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]).toMatch(/^L21:/);
  });

  it('refuse « agent externe » hors d’une route', () => {
    const src = `serveur "boutique" :
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    agent externe connecte peut lire produit
`;
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]).toMatch(/^L6:/);
  });

  it('refuse « agent externe » anonyme ou « tout le monde » (jamais public)', () => {
    const src1 = BOUTIQUE_MCP.replace('agent externe connecte peut lire produit', 'agent externe peut lire produit');
    expect(erreurs(src1)[0]).toMatch(/^L26:/);

    const src2 = BOUTIQUE_MCP.replace('agent externe connecte peut lire produit', 'agent externe tout le monde peut lire produit');
    expect(erreurs(src2)[0]).toMatch(/^L26:/);
  });

  it('refuse une écriture brute (creer, modifier, supprimer) pour agent externe', () => {
    const src = BOUTIQUE_MCP.replace('agent externe connecte peut lire produit', 'agent externe connecte peut supprimer produit');
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]).toMatch(/^L26:/);
  });

  it('refuse un bloc « : » sur « agent externe ... peut faire ... »', () => {
    const src = BOUTIQUE_MCP.replace(
      'agent externe connecte peut faire "rembourser" sur commande avec accord',
      'agent externe connecte peut faire "rembourser" sur commande :\n            changer commande.statut par "remboursee"',
    );
    const errs = erreurs(src);
    expect(errs.length).toBeGreaterThan(0);
    expect(errs[0]).toMatch(/^L27:/);
  });

  it('refuse le mélange d’une route MCP avec une règle ordinaire, un agent interne ou un cache', () => {
    const mixteDonnee = BOUTIQUE_MCP.replace(
      'agent externe connecte peut lire produit',
      'tout le monde peut lire produit\n        agent externe connecte peut lire produit',
    );
    expect(erreurs(mixteDonnee).length).toBeGreaterThan(0);

    const mixteAgent = BOUTIQUE_MCP.replace(
      'agent externe connecte peut lire produit',
      'connecte peut parler a agent "conseiller"\n        agent externe connecte peut lire produit',
    );
    expect(erreurs(mixteAgent).length).toBeGreaterThan(0);

    const mixteCache = BOUTIQUE_MCP.replace(
      'agent externe connecte peut lire produit',
      'en cache pendant 5 minutes\n        agent externe connecte peut lire produit',
    );
    expect(erreurs(mixteCache).length).toBeGreaterThan(0);
  });

  it('refuse une donnée inconnue, non lisible, une action inconnue ou un rôle inconnu dans P16', () => {
    const donneeInconnue = BOUTIQUE_MCP.replace('agent externe connecte peut lire produit', 'agent externe connecte peut lire inexistant');
    expect(erreurs(donneeInconnue)[0]).toMatch(/^L26:/);

    const sansRouteLecture = `serveur "boutique" :
    donnee secret :
        nom : texte
    route "outils" :
        agent externe connecte peut lire secret
`;
    expect(erreurs(sansRouteLecture)[0]).toMatch(/^L5:/);

    const actionInconnue = BOUTIQUE_MCP.replace('peut faire "rembourser"', 'peut faire "inconnue"');
    expect(erreurs(actionInconnue)[0]).toMatch(/^L27:/);

    const roleInconnu = BOUTIQUE_MCP.replace('agent externe connecte peut lire produit', 'agent externe inconnu peut lire produit');
    expect(erreurs(roleInconnu)[0]).toMatch(/^L26:/);

    const roleAccordInconnu = BOUTIQUE_MCP.replace('avec accord', 'avec accord de directeur');
    expect(erreurs(roleAccordInconnu)[0]).toMatch(/^L27:/);
  });

  it('refuse un outil MCP en doublon dans la même route', () => {
    const doublon = BOUTIQUE_MCP.replace(
      'agent externe connecte peut lire produit',
      'agent externe connecte peut lire produit\n        agent externe connecte peut lire produit',
    );
    expect(erreurs(doublon)[0]).toMatch(/^L27:/);
  });
});

describe('P15 et P16 : code produit, packs, .env.exemple, relais et machine', () => {
  it('épingle @astratra/mcp 1.1.0 dans PACKS et ne l’ajoute au package.json que si MCP est utilisé', () => {
    const packMcp = PACKS.find((p) => p.nom === '@astratra/mcp');
    expect(packMcp).toEqual({ nom: '@astratra/mcp', version: '1.1.0', cible: 'serveur' });

    const sansMcp = application(`serveur "simple" :
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
`);
    const pkgSans = JSON.parse(genererProjetServeur(sansMcp.serveurs[0]!, { nom: 'simple', source: 'simple.humalis' }).get('package.json')!);
    expect(pkgSans.dependencies['@astratra/mcp']).toBeUndefined();

    const avecMcp = application(BOUTIQUE_MCP);
    const fichiers = genererProjetServeur(avecMcp.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' });
    const pkgAvec = JSON.parse(fichiers.get('package.json')!);
    expect(pkgAvec.dependencies['@astratra/mcp']).toBe('1.1.0');
    expect(fichiers.has('src/humalis/mcp.ts')).toBe(true);

    const env = fichiers.get('.env.exemple')!;
    expect(env).toContain('HUMALIS_MCP_METEO_ADRESSE=');
    expect(env).toContain('HUMALIS_MCP_METEO_JETON=');
    expect(env).toContain('HUMALIS_MCP_ORIGINES=');
    expect(env).toContain('HUMALIS_MCP_JETON_DUREE=');
    expect(env).toContain('HUMALIS_ADRESSE=');
    // Le LISEZMOI du serveur dit où se règlent les serveurs extérieurs et comment un agent extérieur se connecte (OAuth).
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('HUMALIS_MCP_METEO_ADRESSE');
    expect(lisezmoi).toContain('/oauth/authorize');
    expect(lisezmoi).not.toContain('/auth/mcp/jeton');
    expect(env).not.toContain('/auth/mcp/jeton');
    // La clé des jetons OAuth est tirée du secret des sessions, jamais la même.
    const module = fichiers.get('src/humalis/mcp.ts')!;
    expect(module).toContain("hkdfSync('sha256'");
    expect(fichiers.get('src/serveur.ts')!).toContain('secretSessions: jwtSecret');
  });

  it('un serveur P16 seul avec accord embarque @astratra/mcp, @astratra/agent et la route /auth/agents/accords', () => {
    const src = `serveur "boutique" :
    roles gerant
    donnee commande :
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    route "outils" :
        agent externe connecte peut faire "rembourser" sur commande avec accord
`;
    const app = application(src);
    const fichiers = genererProjetServeur(app.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' });
    const pkg = JSON.parse(fichiers.get('package.json')!);
    expect(pkg.dependencies['@astratra/mcp']).toBe('1.1.0');
    expect(pkg.dependencies['@astratra/agent']).toBeDefined();
    expect(pkg.dependencies['@astratra/ai']).toBeUndefined();
    const serveurTs = fichiers.get('src/serveur.ts')!;
    expect(serveurTs).toContain('/auth/agents/accords');
    // L'ancien jeton fait à la main (/auth/mcp/jeton) est retiré : seul OAuth donne accès au point MCP.
    expect(serveurTs).not.toContain('/auth/mcp');
    expect(serveurTs).toContain('mcpHumalis.routeOAuth');
    expect(serveurTs).toContain('/api/outils');
    expect(serveurTs).toContain('/.well-known/oauth-protected-resource');
  });

  it('route MCP et métadonnées présentes dans le relais entree.ts et signalées par la machine', () => {
    const app = application(BOUTIQUE_MCP);
    const s = app.serveurs[0]!;
    const chemins = tableDesChemins([s]).map((c) => c.chemin);
    expect(chemins).toContain('/api/outils');
    expect(chemins).toContain('/.well-known/oauth-protected-resource');
    // Le serveur d'autorisation OAuth passe aussi par le relais ; l'ancien jeton fait à la main n'existe plus.
    expect(chemins).toContain('/.well-known/oauth-authorization-server');
    expect(chemins).toContain('/oauth');
    expect(chemins).not.toContain('/auth/mcp');
    const limites = limitesDuServeur(s);
    expect(limites.some((l) => l.fonction.toLowerCase().includes('mcp'))).toBe(true);
  });
});
