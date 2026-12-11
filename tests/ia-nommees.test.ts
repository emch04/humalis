import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';

/**
 * Étape IA0 du langage : plusieurs IA nommées dans un serveur (P1), « demander a ia "rapide" "…" dans reponse » sur
 * les cibles à écran, et l'IA simulée des essais de page (P17).
 */
const serveur = (lignes: string[]) => ['serveur "boutique" :', '    roles gerant', ...lignes.map((l) => `    ${l}`), '    donnee resa :', '        total : nombre', '    route "resas" :', '        seul gerant peut lire resa', '        seul gerant peut modifier resa', ''].join('\n');
const page = (action: string) => ['page "aide" :', '    variable reponse = ""', '    titre "Aide"', '    texte reponse', '    bouton "Demander"', '    quand l\'utilisateur clique sur "Demander" :', `        ${action}`, ''].join('\n');
const DEUX = ['ia', 'ia "rapide"', 'connecte peut demander a ia'];

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `ligne ${d.ligne} : ${d.message}`);
const application = (source: string) => {
  const { application: a, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return a!;
};

describe('P1 : plusieurs IA nommées dans un serveur', () => {
  it('« ia » et « ia "rapide" » compilent, et la RI garde leurs noms (« » pour l’IA sans nom)', () => {
    const a = application(serveur([...DEUX, 'ia "vision"']) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse'));
    expect(a.serveurs[0]!.ias).toEqual(['', 'rapide', 'vision']);
  });

  it('un serveur peut n’avoir que des IA nommées', () => {
    const a = application(serveur(['ia "rapide"', 'connecte peut demander a ia']) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse'));
    expect(a.serveurs[0]!.ias).toEqual(['rapide']);
  });

  it('le .env.exemple liste les réglages de chaque IA nommée et le choix du format, tous vides', () => {
    const f = genererProjetServeur(application(serveur(['ia', 'ia "rapide"', 'ia "Vision 2"', 'connecte peut demander a ia'])).serveurs[0]!, { nom: 'b', source: 'b.humalis' });
    const env = f.get('.env.exemple')!;
    for (const v of ['HUMALIS_IA_ADRESSE', 'HUMALIS_IA_FORMAT', 'HUMALIS_IA_FORMAT_2', 'HUMALIS_IA_RAPIDE_ADRESSE', 'HUMALIS_IA_RAPIDE_MODELE', 'HUMALIS_IA_RAPIDE_CLE', 'HUMALIS_IA_RAPIDE_FORMAT', 'HUMALIS_IA_RAPIDE_ADRESSE_2', 'HUMALIS_IA_RAPIDE_MODELE_2', 'HUMALIS_IA_RAPIDE_CLE_2', 'HUMALIS_IA_RAPIDE_JETONS', 'HUMALIS_IA_RAPIDE_PAR_HEURE', 'HUMALIS_IA_VISION_2_JETONS', 'HUMALIS_IA_VISION_2_ADRESSE', 'HUMALIS_IA_VISION_2_MODELE']) {
      expect(env, v).toMatch(new RegExp(`^${v}=$`, 'm'));
    }
    expect(env).toContain('openai');
    expect(env).toContain('gemini');
    const paquet = JSON.parse(f.get('package.json')!);
    expect(paquet.dependencies['@astratra/ai']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(paquet.dependencies['@astratra/resilience']).toMatch(/^\d+\.\d+\.\d+$/);
    expect(f.get('src/creer-serveur.ts') ?? [...f.values()].join('\n')).toContain('ias: ["", "rapide", "Vision 2"]');
  });

  it('un serveur sans IA n’installe pas le pack', () => {
    const f = genererProjetServeur(application(serveur([])).serveurs[0]!, { nom: 'b', source: 'b.humalis' });
    expect(JSON.parse(f.get('package.json')!).dependencies['@astratra/ai']).toBeUndefined();
  });

  it.each([
    ['ia ""', 'ligne 3 : « ia "" » : un nom d’IA commence par une lettre, puis des lettres, des chiffres, des espaces, - ou _ (30 caractères au plus), car il nomme ses réglages dans le .env (HUMALIS_IA_RAPIDE_ADRESSE pour « ia "rapide" »).'],
    ['ia "2x"', 'ligne 3 : « ia "2x" » : un nom d’IA commence par une lettre'],
    ['ia "rapide!"', 'ligne 3 : « ia "rapide!" » : un nom d’IA commence par une lettre'],
    ['ia "' + 'a'.repeat(31) + '"', 'un nom d’IA commence par une lettre'],
  ])('« %s » : un nom qui ne peut pas nommer de réglage est refusé, avec la ligne', (ligne, attendu) => {
    expect(erreurs(serveur([ligne, 'connecte peut demander a ia'])).join('\n')).toContain(attendu);
  });

  it('une IA déclarée deux fois, ou deux noms qui donneraient les mêmes réglages, sont refusés', () => {
    expect(erreurs(serveur(['ia "rapide"', 'ia "rapide"', 'connecte peut demander a ia']))).toContain('ligne 4 : l’IA « rapide » est déjà déclarée dans ce serveur (ligne 3).');
    expect(erreurs(serveur(['ia "rapide"', 'ia "Rapide"', 'connecte peut demander a ia']))).toContain('ligne 4 : « ia "Rapide" » et « ia "rapide" » se règleraient par les mêmes variables (HUMALIS_IA_RAPIDE_…) : donnez-leur des noms différents.');
    expect(erreurs(serveur(['ia', 'ia', 'connecte peut demander a ia']))).toContain('ligne 4 : l’IA sans nom est déjà déclarée dans ce serveur (ligne 3).');
  });

  it('« ia "rapide" par … » est refusé : aucun service ne s’écrit dans le programme', () => {
    expect(erreurs(serveur(['ia "rapide" par autre', 'connecte peut demander a ia'])).join('\n')).toContain('« ia "rapide" » s’écrit seul : le service se choisit dans le .env (HUMALIS_IA_RAPIDE_ADRESSE), pas dans le programme.');
  });

  it('une IA nommée sans droit, ou un droit sans aucune IA : les messages d’aujourd’hui', () => {
    expect(erreurs(serveur(['ia "rapide"'])).join('\n')).toContain('ligne 3 : chaque question à l\'IA coûte : dites qui peut la poser');
    expect(erreurs(serveur(['connecte peut demander a ia'])).join('\n')).toContain('« peut demander a ia » demande la ligne « ia » dans le serveur "boutique".');
  });

  it('toutes les IA d’un projet vont dans un seul service', () => {
    const projet = serveur(['ia', 'connecte peut demander a ia']) + '\n' + serveur(['comptes du serveur "boutique"', 'ia "rapide"', 'connecte peut demander a ia']).replace('"boutique" :', '"autre" :');
    expect(erreurs(projet).join('\n')).toContain('« ia » s\'écrit dans un seul service du projet : il est déjà dans « boutique ».');
  });
});

describe('« demander a ia "nom" "…" dans reponse » depuis une page', () => {
  it('un nom d’IA inconnu est refusé à la compilation, avec la ligne et les IA du serveur', () => {
    const e = erreurs(serveur(DEUX) + '\n' + page('demander a ia "rapdie" "Bonjour" dans reponse'));
    expect(e).toHaveLength(1);
    expect(e[0]).toMatch(/^ligne 18 : l’IA « rapdie » n’existe pas dans le serveur "boutique"\. IA du serveur : ia, ia "rapide"\./);
    expect(e[0]).toContain('rapide');
  });

  it('sans nom alors que le serveur n’a que des IA nommées : refusé, le message propose les noms', () => {
    expect(erreurs(serveur(['ia "rapide"', 'connecte peut demander a ia']) + '\n' + page('demander a ia "Bonjour" dans reponse'))).toEqual([
      'ligne 17 : « demander a ia » sans nom demande la ligne « ia » dans le serveur "boutique" ; ou nommez une de ses IA : demander a ia "rapide" "…" dans reponse.',
    ]);
  });

  it('sans aucune IA dans le serveur : le message d’aujourd’hui', () => {
    expect(erreurs(serveur([]) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse')).join('\n')).toContain('« demander a ia » demande la ligne « ia » dans le serveur "boutique".');
  });

  it('la question peut être une variable ; la forme sans nom ne change pas', () => {
    expect(erreurs(serveur(DEUX) + '\n' + page('demander a ia "rapide" reponse dans reponse'))).toEqual([]);
    expect(erreurs(serveur(DEUX) + '\n' + page('demander a ia reponse dans reponse'))).toEqual([]);
    expect(erreurs(serveur(DEUX) + '\n' + page('demander a ia "rapide" "Bonjour" reponse')).join('\n')).toContain('on écrit : demander a ia');
  });

  it('le web et le bureau (moteur) envoient le nom de l’IA ; sans nom, rien de plus', () => {
    const a = application(serveur(DEUX) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse'));
    const code = [...genererProjetMoteur(a, { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(code).toMatch(/utilisateur\.demanderIa\(String\('Bonjour'\), \(texte\) => \{[^}]*\}, false, "rapide"\)/);
    // IA1 : la question passe par demanderIaAvec, qui envoie aussi la forme, l'image ou le « classer » des outils.
    expect(code).toMatch(/demanderIaAvec\(\{ question, \.\.\.\(ia \? \{ ia \} : \{\}\) \}, surTexte, dansUnEssai\)/);
    const sans = [...genererProjetMoteur(application(serveur(DEUX) + '\n' + page('demander a ia "Bonjour" dans reponse')), { nom: 'e', source: 'e.humalis' }).values()].join('\n');
    expect(sans).toMatch(/utilisateur\.demanderIa\(String\('Bonjour'\), \(texte\) => \{[^}]*\}, false\)\)/);
  });

  it('Apple et Android envoient le nom de l’IA', () => {
    const a = application(serveur(DEUX) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse'));
    const apple = genererProjetApple(a, { nom: 'essai', source: 'essai.humalis' });
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(apple.fichiers.get('Essai/Pages/PageAide.swift')).toContain('await Serveur.commun.demanderIa("Bonjour", ia: "rapide") { reponse += $0 }');
    expect([...apple.fichiers.values()].join('\n')).toContain('if let ia { envoi["ia"] = .texte(ia) }');
    const android = genererProjetAndroid(a, { nom: 'essai', source: 'essai.humalis' });
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const kotlin = [...android.fichiers.values()].join('\n');
    expect(kotlin).toContain('Serveur.demanderIa("Bonjour", "rapide") { reponse = texte(reponse) + it }');
    expect(kotlin).toContain('suspend fun demanderIa(question: String, ia: String? = null, recevoir: (String) -> Unit)');
  });

  it('Windows produit la forme nommée, et le site statique la refuse comme la forme sans nom', () => {
    const a = application(serveur(DEUX) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse'));
    const win = genererProjetWindows(a, { nom: 'essai', source: 'essai.humalis' });
    expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(win.fichiers.get('Pages/PageAide.cs')).toContain('IaServeur.Demander("Bonjour", "rapide"');
    expect(win.fichiers.has('Humalis/IaServeur.cs')).toBe(true);
    expect(verifierPourLeStatique(a).map((d) => d.message).join('\n')).toContain('demander a ia');
  });
});

describe('P17 : l’IA simulée des essais de page', () => {
  const tests = (source: string) => analyserSyntaxe(analyser(source)).tests;

  it('« avec une ia simulee qui repond "…" » est une étape d’essai de page', () => {
    const [cas] = tests('test "l\'aide répond" de page "aide" :\n    avec une ia simulee qui repond "Bonjour à vous"\n    cliquer sur "Demander"\n    verifier que texte "Bonjour à vous" est visible\n');
    expect(cas!.etapes[0]).toEqual({ type: 'IaSimulee', geste: { genre: 'repond', texte: 'Bonjour à vous' }, ligne: 2 });
    expect(cas!.etapes).toHaveLength(3);
  });

  it('le programme avec son essai compile', () => {
    expect(erreurs(serveur(DEUX) + '\n' + page('demander a ia "rapide" "Bonjour" dans reponse') + '\ntest "aide" de page "aide" :\n    avec une ia simulee qui repond "Salut"\n    cliquer sur "Demander"\n    verifier que texte "Salut" est visible\n')).toEqual([]);
  });

  it('« qui demande … » est accepté pour les agents (P17, seconde forme)', () => {
    const [cas] = tests('test "t" de page "aide" :\n    avec une ia simulee qui demande "rembourser" sur commande\n');
    expect(cas!.etapes[0]).toEqual({ type: 'IaSimulee', geste: { genre: 'demande', outil: 'rembourser', donnee: 'commande' }, ligne: 2 });
  });

  it('une forme mal écrite, ou l’IA simulée dans un essai de fonctions, sont refusées avec un message clair', () => {
    expect(() => tests('test "t" de page "aide" :\n    avec une ia simulee "Bonjour"\n')).toThrow('on écrit : avec une ia simulee qui repond "…"');
    expect(() => tests('test "t" de page "aide" :\n    avec une ia simulee qui repond reponse\n')).toThrow('on écrit : avec une ia simulee qui repond "…"');
    expect(() => tests('test "t" :\n    avec une ia simulee qui repond "x"\n    verifier que 1 vaut 1\n')).toThrow('l’IA simulée sert dans un essai de page (test "…" de page "…" :) : un essai de fonctions n’interroge pas l’IA.');
  });
});
