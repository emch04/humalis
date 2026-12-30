import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { compiler as compilerSource } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProgrammeC } from '../../src/cibles/c/projet.js';
import { chaine } from '../../src/cibles/web/noms.js';
import { messageEnCode } from '../../src/i18n/messages.js';

function horsCommentairesEtChainesJs(code: string): string {
  return code.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\r\n\u2028\u2029]*|'(?:[^'\\\r\n]|\\[\s\S])*'|"(?:[^"\\\r\n]|\\[\s\S])*"|`(?:[^`\\]|\\[\s\S])*`/g,
    (m) => (m.startsWith('/') ? '' : '""'),
  );
}

function compiler(code: string) {
  const { application, diagnostics } = compilerSource(code);
  const erreurs = diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs).toEqual([]);
  return application!;
}

describe('C17 — Sorties de chaînes et de commentaires dans le code produit (TS, JS, Swift, Kotlin)', () => {
  it('échappe \\r, \\u2028, \\u2029 et les contrôles dans chaine() et messageEnCode()', () => {
    const brut = 'avant\rapres\u2028ls\u2029ps\x00fin';
    const jsSimple = chaine(brut);
    expect(jsSimple).not.toContain('\r');
    expect(jsSimple).not.toContain('\u2028');
    expect(jsSimple).not.toContain('\u2029');
    expect(vm.runInNewContext(jsSimple)).toBe(brut);

    const jsTraduit = messageEnCode(
      [
        { code: 'fr', texte: 'bonjour\rmonde\u2028suite' },
        { code: 'en', texte: 'hello\rworld\u2029next' },
      ],
      chaine,
    );
    expect(jsTraduit).not.toContain('\r');
    const rendu = vm.runInNewContext(jsTraduit, { t: (o: Record<string, string>) => `${o.fr}|${o.en}` });
    expect(rendu).toBe('bonjour\rmonde\u2028suite|hello\rworld\u2029next');
  });

  it('empêche une sortie de commentaire // dans le serveur TypeScript produit (signaler et options.source)', () => {
    const code = [
      'serveur "comptes" :',
      '    donnee note :',
      '        texte : texte',
      '    route "notes" :',
      '        connecte peut lire note',
      '',
      'serveur "commandes" :',
      '    comptes du serveur "comptes"',
      '    donnee article :',
      '        titre : texte',
      '    route "articles" :',
      '        tout le monde peut lire article',
      '        seul admin peut creer article',
      '        quand article est cree :',
      '            signaler "cree{saut de ligne}globalThis.__injEvenement = 1; //" avec article',
    ].join('\n');
    const ri = compiler(code);
    const serveurCommandes = ri.serveurs.find((s) => s.nom === 'commandes')!;
    const fichiers = genererProjetServeur(serveurCommandes, {
      nom: 'commandes',
      source: 'commandes\u2028globalThis.__injSource = 1;//.humalis',
    });
    for (const [chemin, contenu] of fichiers) {
      if (!/\.(?:ts|js|mjs)$/.test(chemin)) continue;
      const texteCodeSansCommentaires = horsCommentairesEtChainesJs(contenu);
      expect(texteCodeSansCommentaires, chemin).not.toContain('__injEvenement');
      expect(texteCodeSansCommentaires, chemin).not.toContain('__injSource');
    }
  });

  it('empêche une sortie de commentaire // ou /* */ dans le JavaScript produit (statique et moteur)', () => {
    const code = [
      'composant "Carte */ globalThis.__injComp = 1; /*" :',
      '    parametre etiquette',
      '    texte etiquette',
      '',
      'page "accueil" :',
      '    titre "Bienvenue"',
    ].join('\n');
    const ri = compiler(code);
    const statique = genererProjetStatique(ri, { nom: 'site', source: 'site\u2028globalThis.__injSrc = 1;//.humalis' });
    const contexte: Record<string, unknown> = {
      humalis: new Proxy({}, { get: () => () => undefined }),
      document: { addEventListener: () => undefined, querySelector: () => null, querySelectorAll: () => [] },
      window: {},
    };
    contexte.globalThis = contexte;
    vm.runInNewContext(statique.get('composants.js')!, contexte);
    for (const [chemin, contenu] of statique) {
      if (chemin.startsWith('pages/') && chemin.endsWith('.js')) vm.runInNewContext(contenu, contexte);
    }
    expect(contexte.__injComp).toBeUndefined();
    expect(contexte.__injPage).toBeUndefined();
    expect(contexte.__injSrc).toBeUndefined();

    const moteur = genererProjetMoteur(ri, { nom: 'site', source: 'site\u2028globalThis.__injSrc = 1;//.humalis' });
    for (const [chemin, contenu] of moteur) {
      if (!chemin.endsWith('.js')) continue;
      const sansCommentaires = horsCommentairesEtChainesJs(contenu);
      expect(sansCommentaires, chemin).not.toContain('__injComp');
      expect(sansCommentaires, chemin).not.toContain('__injPage');
      expect(sansCommentaires, chemin).not.toContain('__injSrc');
    }
  });

  it('empêche une sortie de commentaire Swift (*/ et /* imbriqué) et Kotlin dans les applications natives produites', () => {
    const code = [
      'source "ext */ let injectionSourceSwift = 1 /*" :',
      '    adresse "https://api.exemple.test"',
      '    donnee note :',
      '        texte : texte',
      '    route "notes" :',
      '        lire une liste de note',
      '',
      'variable compteur = 0 avec partagee',
      '',
      'widget "meteo */ val injectionWidgetKt = 1 /*" :',
      '    titre "Météo"',
      '',
      'commande vocale "Ouvrir /* imbrique */ let injectionVocaleSwift = 1 /*" :',
      '    dire "Bonjour"',
      '',
      'clavier "touches */ val injectionClavierKt = 1 /*" :',
      '    touche "A" ecrit "Bonjour"',
      '',
      'quand l\'utilisateur touche "Oui{saut de ligne}*/ val injectionBoutonKt = 1 /*" dans une notification :',
      '    changer compteur par 1',
      '',
      'page "accueil" :',
      '    titre "Accueil"',
    ].join('\n');
    const ri = compiler(code);

    const apple = genererProjetApple(ri, { nom: 'Essai', source: 'essai.humalis', equipe: 'ABCDE12345' });
    expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const donneesSwift = apple.fichiers.get('Essai/Humalis/Donnees.swift')!;
    const formesSwift = apple.fichiers.get('Essai/Humalis/Formes.swift')!;
    const sansCommentairesNiChaines = (codeNatif: string) =>
      codeNatif.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n\u2028\u2029]*|"(?:[^"\\\r\n]|\\[\s\S])*"/g, (m) =>
        m.startsWith('/') ? '' : '""',
      );
    expect(sansCommentairesNiChaines(donneesSwift)).not.toContain('injectionSourceSwift');
    expect(sansCommentairesNiChaines(formesSwift)).not.toContain('injectionVocaleSwift');
    expect(sansCommentairesNiChaines(formesSwift)).not.toContain('injectionBoutonKt');
    // En Swift, un « /* » non refermé à l'intérieur d'un « /** ... */ » ouvre un commentaire imbriqué qui avale le code.
    const codeCommandeIncomplete = [
      'commande vocale "Ouvrir /* sans fin" :',
      '    dire "Bonjour"',
      'page "accueil" :',
      '    titre "Accueil"',
    ].join('\n');
    const appleIncomplet = genererProjetApple(compiler(codeCommandeIncomplete), { nom: 'Essai', source: 'essai.humalis' });
    const formesIncomplet = appleIncomplet.fichiers.get('Essai/Humalis/Formes.swift')!;
    // Aucun « /* » brut ne doit subsister à l'intérieur du commentaire de documentation de CommandeVocale1.
    const docVocale = /\/\*\* La commande vocale[^\n]*\*\//.exec(formesIncomplet);
    expect(docVocale).not.toBeNull();
    expect(docVocale![0].slice(3, -2)).not.toContain('/*');

    const android = genererProjetAndroid(ri, { nom: 'Essai', source: 'essai.humalis' });
    expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const [chemin, contenu] of android.fichiers) {
      if (!chemin.endsWith('.kt')) continue;
      // En retirant les commentaires Kotlin et les littéraux chaînes, aucune déclaration injectée ne doit exister.
      const horsCommentaires = sansCommentairesNiChaines(contenu);
      expect(horsCommentaires, chemin).not.toContain('injectionWidgetKt');
      expect(horsCommentaires, chemin).not.toContain('injectionClavierKt');
      expect(horsCommentaires, chemin).not.toContain('injectionBoutonKt');
    }

    const codeC = ['programme :', '    afficher "ok"'].join('\n');
    const c = genererProgrammeC(compiler(codeC), {
      nom: 'essai',
      source: 'essai */ int injectionSourceC = 1; /*.humalis',
    });
    const progC = sansCommentairesNiChaines(c.get('programme.c')!);
    expect(progC).not.toContain('injectionSourceC');
  });
});
