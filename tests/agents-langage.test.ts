import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';

/**
 * Étape IA2 (Zone 4) : les phrases des agents sur le serveur (P10, P12, P13, et seconde forme de P17).
 * Vérifie l'analyse, la représentation intermédiaire, chaque refus avec sa ligne, et le code produit.
 */

const BOUTIQUE_AGENT = `serveur "boutique" :
    roles gerant
    emails
    ia
    ia "rapide"
    donnee produit :
        nom : texte
        prix : nombre
    donnee commande :
        total : nombre
        statut : texte au depart "ouverte"
    route "produits" :
        tout le monde peut lire produit
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
        seul gerant peut faire "relancer" sur commande :
            changer commande.statut par "relancee"

    agent "comptable" :
        consignes "Tu vérifies les montants des commandes."
        peut lire commande
        au plus 5 etapes

    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides les clients à choisir un produit et à suivre leur commande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        peut confier a agent "comptable"
        au plus 10 etapes
        au plus 2 euros par conversation
        se souvient des conversations

    agent "veilleur" :
        consignes "Tu surveilles les commandes en retard."
        peut lire commande
        peut faire "relancer" sur commande avec accord de gerant

    route "aide" :
        connecte peut parler a agent "conseiller"

    tous les jours a 7 h :
        demander a agent "veilleur" "Résume les commandes en retard d'hier" dans resume
        envoyer email aux admins avec sujet "Retards" et texte "{resume}"
`;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `L${d.ligne}: ${d.message}`);
const application = (source: string) => {
  const { application: a, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return a!;
};
const tests = (source: string) => analyserSyntaxe(analyser(source)).tests ?? [];

describe('P10, P12, P13 : les agents sur le serveur (grammaire, analyse, RI)', () => {
  it('compile P10, P12 et P13 ensemble et produit la RI attendue', () => {
    const app = application(BOUTIQUE_AGENT);
    const s = app.serveurs[0]!;
    expect(s.agents?.map((a) => a.nom)).toEqual(['comptable', 'conseiller', 'veilleur']);
    const conseiller = s.agents!.find((a) => a.nom === 'conseiller')!;
    expect(conseiller.ia).toBe('rapide');
    expect(conseiller.consignes).toBe('Tu aides les clients à choisir un produit et à suivre leur commande.');
    expect(conseiller.outils).toEqual([
      { genre: 'lire', donnee: 'produit' },
      { genre: 'lire', donnee: 'commande' },
      { genre: 'faire', action: 'rembourser', donnee: 'commande', accord: 'personne' },
      { genre: 'confier', agent: 'comptable' },
    ]);
    expect(conseiller.maxEtapes).toBe(10);
    expect(conseiller.maxEuros).toBe(2);
    expect(conseiller.memoire).toBe(true);

    const veilleur = s.agents!.find((a) => a.nom === 'veilleur')!;
    expect(veilleur.ia).toBe('');
    expect(veilleur.outils).toEqual([
      { genre: 'lire', donnee: 'commande' },
      { genre: 'faire', action: 'relancer', donnee: 'commande', accord: 'gerant' },
    ]);

    expect(s.routesAgents).toEqual([{ adresse: 'aide', agent: 'conseiller', qui: 'connecte' }]);
    // Les routes d'agents ne polluent pas les routes de données.
    expect(s.routes.map((r) => r.adresse)).toEqual(['produits', 'commandes']);
    // La tâche planifiée porte bien la demande à l'agent veilleur.
    expect(s.taches?.[0]?.corps[0]).toMatchObject({ type: 'demandeAgent', agent: 'veilleur', variable: 'resume' });
  });

  it('accepte les décimales pour la limite en euros (« au plus 0,5 euros par conversation »)', () => {
    const src = BOUTIQUE_AGENT.replace('au plus 2 euros par conversation', 'au plus 0,5 euros par conversation');
    const app = application(src);
    expect(app.serveurs[0]!.agents!.find((a) => a.nom === 'conseiller')!.maxEuros).toBe(0.5);
  });

  it('un serveur avec une IA utilisée seulement par un agent n’exige pas « peut demander a ia »', () => {
    const src = `serveur "boutique" :
    ia "rapide"
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    agent "conseiller" avec ia "rapide" :
        consignes "Tu conseilles."
        peut lire produit
    route "aide" :
        connecte peut parler a agent "conseiller"
`;
    const app = application(src);
    expect(app.serveurs[0]!.agents).toHaveLength(1);
  });

  it('produit le module agents.ts, ajoute @astratra/agent et les variables de prix dans .env.exemple', () => {
    const app = application(BOUTIQUE_AGENT);
    const fichiers = genererProjetServeur(app.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' });
    expect(fichiers.has('src/humalis/agents.ts')).toBe(true);
    const pkg = JSON.parse(fichiers.get('package.json')!);
    expect(pkg.dependencies['@astratra/agent']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.dependencies['@astratra/ai']).toMatch(/^\d+\.\d+\.\d+$/);
    const env = fichiers.get('.env.exemple')!;
    expect(env).toContain('HUMALIS_IA_RAPIDE_PRIX_ENTREE=');
    expect(env).toContain('HUMALIS_IA_RAPIDE_PRIX_SORTIE=');
    const serveurTs = fichiers.get('src/serveur.ts')!;
    expect(serveurTs).toContain('/api/aide');
    expect(serveurTs).toContain('/auth/agents/accords');
    // Un serveur sans agent ne tire pas @astratra/agent.
    const sansAgent = application('serveur "simple" :\n    donnee x :\n        nom : texte\n    route "xs" :\n        tout le monde peut lire x\n');
    const fichiersSans = genererProjetServeur(sansAgent.serveurs[0]!, { nom: 'simple', source: 'simple.humalis' });
    expect(fichiersSans.has('src/humalis/agents.ts')).toBe(false);
    expect(JSON.parse(fichiersSans.get('package.json')!).dependencies['@astratra/agent']).toBeUndefined();
  });
});

describe('refus à la compilation, avec la ligne (HUM-2800+)', () => {
  const base = (corps: string) => `serveur "boutique" :
    roles gerant
    ia
    ia "rapide"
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
${corps}`;

  it('refuse un nom d’agent invalide', () => {
    expect(erreurs(base('    agent "2conseiller" :\n        consignes "Aide"\n'))[0]).toMatch(/^L15:.*nom d’agent/);
  });

  it('refuse un agent déclaré deux fois (ou deux noms aux mêmes identifiants)', () => {
    expect(erreurs(base('    agent "conseiller" :\n        consignes "A"\n    agent "conseiller" :\n        consignes "B"\n'))[0]).toMatch(/^L17:.*déjà déclaré/);
  });

  it('refuse un agent quand le serveur n’a pas d’IA, ou cite une IA inconnue, ou sans nom quand il n’y a que des IA nommées', () => {
    const sansIa = `serveur "b" :
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    agent "conseiller" :
        consignes "Aide"
`;
    expect(erreurs(sansIa)[0]).toMatch(/^L6:.*demande la ligne « ia »/);
    expect(erreurs(base('    agent "conseiller" avec ia "rapdie" :\n        consignes "Aide"\n'))[0]).toMatch(/^L15:.*n’existe pas.*rapide/);
    const nommeeSeule = `serveur "b" :
    ia "rapide"
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
    agent "conseiller" :
        consignes "Aide"
`;
    expect(erreurs(nommeeSeule)[0]).toMatch(/^L7:.*sans nom.*avec ia "rapide"/);
  });

  it('refuse un agent sans consignes ou avec des consignes vides ou répétées', () => {
    expect(erreurs(base('    agent "conseiller" :\n        peut lire produit\n'))[0]).toMatch(/^L15:.*consignes/);
    expect(erreurs(base('    agent "conseiller" :\n        consignes ""\n'))[0]).toMatch(/^L16:.*consignes/);
    expect(erreurs(base('    agent "conseiller" :\n        consignes "A"\n        consignes "B"\n'))[0]).toMatch(/^L17:.*déjà écrites/);
  });

  it('refuse une donnée inconnue ou sans route de lecture', () => {
    expect(erreurs(base('    agent "conseiller" :\n        consignes "A"\n        peut lire produti\n'))[0]).toMatch(/^L17:.*produti.*produit/);
    const sansRoute = `serveur "b" :
    ia
    donnee secret :
        nom : texte
    agent "conseiller" :
        consignes "A"
        peut lire secret
`;
    expect(erreurs(sansRoute)[0]).toMatch(/^L7:.*aucune route ne permet de lire/);
  });

  it('refuse une action inconnue sur une donnée', () => {
    expect(erreurs(base('    agent "conseiller" :\n        consignes "A"\n        peut faire "annuler" sur commande\n'))[0]).toMatch(/^L17:.*action.*annuler.*commande/);
  });

  it('refuse « avec accord de <role> » pour un rôle inconnu', () => {
    expect(erreurs(base('    agent "conseiller" :\n        consignes "A"\n        peut faire "rembourser" sur commande avec accord de directeur\n'))[0]).toMatch(/^L17:.*directeur/);
  });

  it('refuse « avec accord » sans rôle pour un agent appelé par une tâche planifiée', () => {
    const src = base(`    agent "veilleur" :
        consignes "Surveille"
        peut lire commande
        peut faire "rembourser" sur commande avec accord
    tous les jours a 7 h :
        demander a agent "veilleur" "Vérifie" dans r
`);
    expect(erreurs(src)[0]).toMatch(/tâche planifiée.*avec accord de/);
  });

  it('refuse « peut confier a agent » vers un inconnu, vers soi-même, ou en cycle', () => {
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n        peut confier a agent "b"\n'))[0]).toMatch(/^L17:.*n’existe pas/);
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n        peut confier a agent "a"\n'))[0]).toMatch(/^L17:.*lui-même/);
    const cycle = base(`    agent "a" :
        consignes "A"
        peut confier a agent "b"
    agent "b" :
        consignes "B"
        peut confier a agent "a"
`);
    expect(erreurs(cycle)[0]).toMatch(/boucle/);
  });

  it('refuse des limites invalides (étapes <= 0 ou > 50, euros <= 0)', () => {
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n        au plus 0 etapes\n'))[0]).toMatch(/^L17:.*etapes/);
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n        au plus 100 etapes\n'))[0]).toMatch(/^L17:.*etapes/);
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n        au plus 0 euros par conversation\n'))[0]).toMatch(/^L17:.*euros/);
  });

  it('refuse un outil déclaré en doublon dans le même agent', () => {
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n        peut lire produit\n        peut lire produit\n'))[0]).toMatch(/^L18:.*déjà/);
  });

  it('refuse une route publique, un agent inconnu dans une route, une route mixte ou hors route', () => {
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n    route "aide" :\n        tout le monde peut parler a agent "a"\n'))[0]).toMatch(/^L18:.*comptes connectés/);
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n    route "aide" :\n        connecte peut parler a agent "b"\n'))[0]).toMatch(/^L18:.*n’existe pas/);
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n    route "aide" :\n        connecte peut lire produit\n        connecte peut parler a agent "a"\n'))[0]).toMatch(/^L19:.*ne peut pas mêler/);
    expect(erreurs(base('    agent "a" :\n        consignes "A"\n    connecte peut parler a agent "a"\n'))[0]).toMatch(/^L17:.*dans une route/);
  });

  it('refuse « demander a agent » vers un agent inconnu ou hors d’une tâche planifiée', () => {
    const inconnu = base('    tous les jours a 7 h :\n        demander a agent "fantome" "Bonjour" dans r\n');
    expect(erreurs(inconnu)[0]).toMatch(/^L16:.*n’existe pas/);
    const horsTache = `serveur "b" :
    ia
    donnee commande :
        statut : texte au depart "ouverte"
    agent "veilleur" :
        consignes "A"
    route "commandes" :
        connecte peut lire commande
        connecte peut faire "verifier" sur commande :
            demander a agent "veilleur" "Test" dans r
`;
    expect(erreurs(horsTache)[0]).toMatch(/^L10:.*tâche planifiée/);
  });
});

describe('P17, seconde forme : « avec une ia simulee qui demande "rembourser" sur la commande 3 »', () => {
  it('analyse la seconde forme de P17 dans un test', () => {
    const cas = tests(`test "le conseiller demande un remboursement" de page "aide" :
    avec une ia simulee qui demande "rembourser" sur la commande 3
    avec une ia simulee qui repond "J'ai demandé l'accord pour le remboursement."
    cliquer sur "Envoyer"
`);
    expect(cas).toHaveLength(1);
    expect(cas[0]!.etapes[0]).toEqual({
      type: 'IaSimulee',
      geste: { genre: 'demande', outil: 'rembourser', donnee: 'commande', cible: '3' },
      ligne: 2,
    });
    expect(cas[0]!.etapes[1]).toEqual({
      type: 'IaSimulee',
      geste: { genre: 'repond', texte: "J'ai demandé l'accord pour le remboursement." },
      ligne: 3,
    });
  });

  it('accepte aussi une cible entre guillemets ou sans cible (lecture)', () => {
    const cas = tests(`test "lecture et action" de page "aide" :
    avec une ia simulee qui demande "lire" sur produit
    avec une ia simulee qui demande "rembourser" sur la commande "cmd-42"
`);
    expect(cas[0]!.etapes[0]).toEqual({
      type: 'IaSimulee',
      geste: { genre: 'demande', outil: 'lire', donnee: 'produit' },
      ligne: 2,
    });
    expect(cas[0]!.etapes[1]).toEqual({
      type: 'IaSimulee',
      geste: { genre: 'demande', outil: 'rembourser', donnee: 'commande', cible: 'cmd-42' },
      ligne: 3,
    });
  });

  it('refuse une forme mal écrite de « qui demande » avec un message clair', () => {
    expect(() => tests('test "t" de page "aide" :\n    avec une ia simulee qui demande rembourser\n')).toThrow(/qui demande "rembourser" sur la commande 3/);
    expect(() => tests('test "t" de page "aide" :\n    avec une ia simulee qui demande "rembourser" commande 3\n')).toThrow(/qui demande "rembourser" sur la commande 3/);
  });
});
