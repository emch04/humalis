import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { verifierPourC } from '../src/cibles/c/projet.js';
import { genererProjetGodot } from '../src/cibles/godot/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { routesDesAgents } from '../src/outils/tests.js';

/**
 * Étape IA4 — P11 : « parler a agent "conseiller" champ "question" dans reponse ».
 * Langage, analyse, codes d'erreur (HUM-2900+), RI, code produit (moteur, Apple, Android),
 * et refus clairs avec la ligne sur Windows, site statique, C et Godot.
 */

const SERVEUR_AGENT = `serveur "boutique" :
    roles gerant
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

    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides les clients à choisir un produit et à suivre leur commande."
        peut lire produit
        peut lire commande
        peut faire "rembourser" sur commande avec accord
        au plus 10 etapes
        au plus 2 euros par conversation
        se souvient des conversations

    agent "veilleur" avec ia "rapide" :
        consignes "Tu surveilles les commandes."
        peut lire commande

    route "aide" :
        connecte peut parler a agent "conseiller"
`;

const PAGE_P11 = `page "aide" :
    titre "Aide"
    variable reponse = ""
    champ "question"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "question" dans reponse
`;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur');

describe('IA4 — P11 : langage, analyse, codes (HUM-2900+) et RI', () => {
  it('compile P11 exactement tel que validé (champ, texte fixe, variable, et dans essayer)', () => {
    const { application, diagnostics } = compiler(SERVEUR_AGENT + '\n' + PAGE_P11);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(application).toBeDefined();
    const ecran = application!.ecrans[0]!;
    const action = ecran.gestionnaires[0]!.actions[0] as { type: string; agent?: string; route?: string; variable?: string };
    expect(action).toMatchObject({
      type: 'parlerAgent',
      agent: 'conseiller',
      route: '/api/aide',
      variable: 'reponse',
    });

    // Texte fixe, variable, et bloc essayer / si erreur
    const variantes = SERVEUR_AGENT + `
page "aide" :
    titre "Aide"
    variable reponse = ""
    variable question = "Quel vélo ?"
    bouton "Fixe"
    bouton "Var"
    bouton "Essai"
    texte reponse
    quand l'utilisateur clique sur "Fixe" :
        parler a agent "conseiller" "Quel vélo ?" dans reponse
    quand l'utilisateur clique sur "Var" :
        parler a agent "conseiller" question dans reponse
    quand l'utilisateur clique sur "Essai" :
        essayer :
            parler a agent "conseiller" question dans reponse
        si erreur :
            afficher "Indisponible"
`;
    expect(erreurs(variantes)).toEqual([]);
  });

  it('laisse le mot « parler » libre comme nom de fonction ailleurs', () => {
    const source = `role bavard :
    fonction parler rend texte

type chat qui respecte bavard :
    nom : texte
    fonction parler rend texte :
        rendre "miaou"

programme :
    afficher (chat avec nom "Tom").parler()
`;
    expect(erreurs(source)).toEqual([]);
  });

  it('refuse une phrase P11 mal écrite avec la ligne (HUM-2900)', () => {
    const mauvais1 = SERVEUR_AGENT + `
page "aide" :
    titre "Aide"
    variable reponse = ""
    champ "question"
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent conseiller champ "question" dans reponse
`;
    const diags1 = erreurs(mauvais1);
    expect(diags1).toHaveLength(1);
    expect(diags1[0]!.ligne).toBeGreaterThan(30);
    expect(codeDuMessage(diags1[0]!.message)).toBe('HUM-2900');

    const mauvais2 = SERVEUR_AGENT + `
page "aide" :
    titre "Aide"
    variable reponse = ""
    champ "question"
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "question"
`;
    const diags2 = erreurs(mauvais2);
    expect(diags2).toHaveLength(1);
    expect(codeDuMessage(diags2[0]!.message)).toBe('HUM-2900');
  });

  it('refuse « parler a agent » écrit sur le serveur avec la ligne (HUM-2901)', () => {
    const surServeur = SERVEUR_AGENT + `
    tous les jours a 7 h :
        parler a agent "conseiller" "Bonjour" dans r
`;
    const diags = erreurs(surServeur);
    expect(diags).toHaveLength(1);
    expect(diags[0]!.ligne).toBeGreaterThan(30);
    expect(codeDuMessage(diags[0]!.message)).toBe('HUM-2901');
  });

  it('refuse « parler a agent » quand le serveur n’a aucun agent (HUM-2902)', () => {
    const sansAgent = `serveur "boutique" :
    donnee produit :
        nom : texte
    route "produits" :
        tout le monde peut lire produit
` + '\n' + PAGE_P11;
    const diags = erreurs(sansAgent);
    expect(diags).toHaveLength(1);
    expect(diags[0]!.ligne).toBeGreaterThan(5);
    expect(codeDuMessage(diags[0]!.message)).toBe('HUM-2902');
  });

  it('refuse un nom d’agent inconnu avec proposition et la ligne (HUM-2903)', () => {
    const inconnu = SERVEUR_AGENT + '\n' + PAGE_P11.replace('"conseiller"', '"conseiler"');
    const diags = erreurs(inconnu);
    expect(diags).toHaveLength(1);
    expect(diags[0]!.ligne).toBeGreaterThan(30);
    expect(diags[0]!.message).toContain('conseiller');
    expect(codeDuMessage(diags[0]!.message)).toBe('HUM-2903');
  });

  it('refuse un agent déclaré sans route ouverte avec la ligne (HUM-2904)', () => {
    // « veilleur » existe dans SERVEUR_AGENT mais n'a aucune route « peut parler a agent "veilleur" ».
    const sansRoute = SERVEUR_AGENT + '\n' + PAGE_P11.replace('"conseiller"', '"veilleur"');
    const diags = erreurs(sansRoute);
    expect(diags).toHaveLength(1);
    expect(diags[0]!.ligne).toBeGreaterThan(30);
    expect(diags[0]!.message).toContain('veilleur');
    expect(codeDuMessage(diags[0]!.message)).toBe('HUM-2904');
  });

  it('refuse « parler a agent » hors événement, sans serveur, ou vers une variable inconnue', () => {
    const horsEvenement = SERVEUR_AGENT + `
page "aide" :
    titre "Aide"
    variable reponse = ""
    champ "question"
    parler a agent "conseiller" champ "question" dans reponse
`;
    const diagsHors = erreurs(horsEvenement);
    expect(diagsHors.length).toBeGreaterThan(0);
    expect(diagsHors[0]!.ligne).toBeGreaterThan(30);

    const sansServeur = PAGE_P11;
    const diagsSans = erreurs(sansServeur);
    expect(diagsSans.length).toBeGreaterThan(0);
    expect(diagsSans[0]!.ligne).toBeGreaterThan(1);

    const varInconnue = SERVEUR_AGENT + '\n' + PAGE_P11.replace('dans reponse', 'dans inconnue');
    const diagsVar = erreurs(varInconnue);
    expect(diagsVar.length).toBeGreaterThan(0);
    expect(diagsVar[0]!.message).toContain('inconnue');
  });
});

describe('IA4 — P11 : code produit (moteur, Apple, Android) et refus (Windows, statique, C, Godot)', () => {
  it('produit le code moteur (web/bureau), Apple (Swift) et Android (Kotlin)', () => {
    const { application, diagnostics } = compiler(SERVEUR_AGENT + '\n' + PAGE_P11);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = application!;

    // 1. Moteur (web / bureau)
    const moteur = genererProjetMoteur(app, { nom: 'aide', source: 'aide.humalis' });
    const pageJs = [...moteur.entries()].filter(([k]) => k.endsWith('.js')).map(([, v]) => v).join('\n');
    expect(pageJs).toContain('async function');
    expect(pageJs).toContain("utilisateur.parlerAgent('/api/aide'");
    expect(pageJs).toContain('conversationId');
    expect(pageJs).toContain('/accords/');
    expect(pageJs).toContain('Accepter');
    expect(pageJs).toContain('Refuser');

    // 2. Apple (SwiftUI)
    const apple = genererProjetApple(app, { nom: 'aide', source: 'aide.humalis' });
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const swift = [...apple.fichiers.values()].join('\n');
    expect(swift).toContain('Serveur.commun.parlerAgent("/api/aide"');
    expect(swift).toContain('PileAccordsAgentHumalis');
    expect(swift).toContain('Accepter');
    expect(swift).toContain('Refuser');
    expect(swift).toContain('/accords/');
    // La conversation et les demandes d'accord sont celles du compte connecté (oubliées à la déconnexion).
    expect(swift).toContain('let cle = "\\(route)|\\(agent)|\\(compte)"');
    expect(swift).toContain('$0.compte == (Session.commun.compteGarde ?? "")');

    // 3. Android (Jetpack Compose)
    const android = genererProjetAndroid(app, { nom: 'aide', source: 'aide.humalis' });
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kotlin = [...android.fichiers.values()].join('\n');
    expect(kotlin).toContain('Serveur.parlerAgent("/api/aide"');
    expect(kotlin).toContain('AccordsAgentHumalis');
    expect(kotlin).toContain('Accepter');
    expect(kotlin).toContain('Refuser');
    expect(kotlin).toContain('/accords/');
    expect(kotlin).toContain('val cle = "$route|$agent|$compte"');
    expect(kotlin).toContain('AccordsAgent.liste.filter { it.compte == compte }');
  });

  it('produit le C# Windows et refuse « parler a agent » avec la ligne sur site statique, C et Godot', () => {
    const { application } = compiler(SERVEUR_AGENT + '\n' + PAGE_P11);
    const app = application!;

    // Windows : produit Agents.cs et les cartes d'accord WPF
    const win = genererProjetWindows(app, { nom: 'aide', source: 'aide.humalis' });
    expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const cs = [...win.fichiers.values()].join('\n');
    expect(cs).toContain('AgentsServeur.Parler("/api/aide"');
    expect(cs).toContain('AccordsAgent.Installer(');
    expect(cs).toContain('Accepter');
    expect(cs).toContain('Refuser');

    // Site statique
    const stat = verifierPourLeStatique(app).filter((d) => d.gravite === 'erreur');
    expect(stat.length).toBeGreaterThan(0);
    expect(stat.some((d) => d.message.includes('parler a agent') && d.ligne > 0)).toBe(true);

    // C natif (refuse les pages / actions serveur)
    const c = verifierPourC(app, 'aide.humalis').filter((d) => d.gravite === 'erreur');
    expect(c.length).toBeGreaterThan(0);

    // Godot : une page de jeu (avec sa scène) dont un bouton parlerait à l'agent.
    const jeuAvecAgent = SERVEUR_AGENT + `
page "jeu" :
    variable reponse = ""
    scene "plateau" de 640 par 360 avec description "Un plateau" :
        rectangle a 0, 0 de 10 par 10
    bouton "Envoyer"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" "Bonjour" dans reponse
`;
    const compJeu = compiler(jeuAvecAgent);
    expect(compJeu.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const ligneParler = jeuAvecAgent.split('\n').findIndex((l) => l.includes('parler a agent "conseiller" "Bonjour"')) + 1;
    const godot = genererProjetGodot(compJeu.application!, { nom: 'jeu', source: 'jeu.humalis' }).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(godot).toEqual([expect.objectContaining({ ligne: ligneParler })]);
    expect(godot[0]!.message).toContain('« parler a agent »');
  });
});

describe('IA4 — P11 : « humalis tester » connaît les routes des agents', () => {
  it('donne à l’IA simulée l’adresse exacte de chaque route d’agent (comme la page)', () => {
    const { application } = compiler(SERVEUR_AGENT + '\n' + PAGE_P11);
    const action = application!.ecrans[0]!.gestionnaires[0]!.actions[0] as { route: string };
    expect(routesDesAgents(application!)).toEqual([{ adresse: action.route, agent: 'conseiller' }]);
    expect(action.route).toBe('/api/aide');
  });
});

describe('IA4, suites — le libellé de la fiche dans une demande d’accord (code serveur produit)', () => {
  const serveurAvec = (donnee: string) => `serveur "boutique" :
    roles gerant
    ia
${donnee}
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" :
        consignes "Tu aides."
        peut lire commande
        peut faire "rembourser" sur commande avec accord
    route "aide" :
        connecte peut parler a agent "conseiller"
`;
  const codeServeur = (source: string) => {
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    return [...genererProjetServeur(application!.serveurs[0]!, { nom: 'b', source: 'b.humalis' }).values()].join('\n');
  };

  it('lit le premier champ de texte qui n’est pas secret, avec la séparation de la personne', () => {
    const code = codeServeur(serveurAvec('    donnee commande par compte :\n        code : texte en secret\n        article : texte\n        statut : texte au depart "ouverte"'));
    const libelle = code.slice(code.indexOf('libelle: async'), code.indexOf('parametres:', code.indexOf('libelle: async')));
    expect(libelle).toContain('["article"]');
    expect(libelle).not.toContain('"code"');
    expect(libelle).toContain('porteeDe(moi, separation');
    expect(libelle).toContain('dansPortee(fiche, portee)');
  });

  it('sans champ de texte lisible, aucun libellé : la page montre l’identifiant', () => {
    const code = codeServeur(serveurAvec('    donnee commande :\n        code : texte en secret\n        total : nombre\n        statut : nombre'));
    expect(code).not.toContain('libelle: async');
  });

  it('la décision en flux reprend la conversation seulement pour un accord de la personne elle-même', () => {
    const code = codeServeur(serveurAvec('    donnee commande :\n        article : texte\n        statut : texte au depart "ouverte"'));
    expect(code).toContain("String(req.headers.accept ?? '').includes('text/event-stream')");
    expect(code).toContain('meta.compteId === String(moi.id) && !meta.roleRequis');
    expect(code).toContain("(req.query as Record<string, unknown> | undefined)?.pour === 'moi'");
  });
});
