import { describe, expect, it } from 'vitest';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « fonction ajouter_un : » (des actions, sans « rendre ») dans un fichier pris avec « utiliser fichier » : « la fonction
 * ajouter_un n'existe pas » ailleurs, alors qu'une fonction qui rend une valeur se partageait.
 */
const projet = (fichiers: Record<string, string[]>) => {
  const textes = new Map(Object.entries(fichiers).map(([nom, lignes]) => [`/p/${nom}.humalis`, programme(...lignes)]));
  return compilerProjet('/p/principal.humalis', (chemin) => textes.get(chemin.startsWith('/') ? chemin : `/${chemin}`));
};
const erreurs = (r: ReturnType<typeof projet>) => r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.fichier ?? ''}:${d.ligne} ${d.message}`);
const COMMUN = ['variable compteur = 0 avec partagee', 'fonction ajouter_un :', '>changer compteur par compteur + 1', 'fonction ajouter avec n (nombre) :', '>changer compteur par compteur + n', 'fonction deux_fois :', '>ajouter_un()', '>ajouter(10)'];
const PAGE = (...appels: string[]) => ['page "accueil" :', '>titre "Essai"', '>texte "{compteur}"', '>bouton "Plus"', '>quand l\'utilisateur clique sur "Plus" :', ...appels.map((a) => `>>${a}`)];
const options = { nom: 'E', source: 'principal.humalis', adresse: 'https://s.exemple.org' } as never;
const tout = (f: Map<string, unknown>) => [...f].filter(([n, v]) => typeof v === 'string' && /accueil/i.test(n)).map(([, v]) => v).join('\n');

describe('une fonction d’actions écrite dans un autre fichier', () => {
  it('s’appelle partout, seule ou dans une autre, sur toutes les cibles', () => {
    const r = projet({ principal: ['utiliser fichier "commun.humalis"', ...PAGE('ajouter_un()', 'ajouter(4)', 'deux_fois()')], commun: COMMUN });
    expect(erreurs(r)).toEqual([]);
    const a = r.application! as never;
    for (const code of [tout(genererProjetMoteur(a, options) as never), tout(genererProjetApple(a, options).fichiers), tout(genererProjetAndroid(a, options).fichiers), tout(genererProjetWindows(a, options).fichiers)]) {
      // Quatre additions : +1, +4, puis +1 et +10 par « deux_fois ».
      expect(code.match(/compteur[^\n]*(\+|Additionner|plus)[^\n]*/gi)?.length ?? 0).toBeGreaterThanOrEqual(4);
    }
  });
  it('dans les deux sens, et entre deux fichiers utilisés', () => {
    const r = projet({
      principal: ['utiliser fichier "commun.humalis"', 'utiliser fichier "menu.humalis"', 'fonction remettre :', '>changer compteur par 0', ...PAGE('ajouter_un()')],
      commun: [...COMMUN, 'page "autre" :', '>titre "Autre"', '>bouton "Zéro"', '>quand l\'utilisateur clique sur "Zéro" :', '>>remettre()', '>>ajouter(1)', '>>tout_refaire()'],
      menu: ['fonction tout_refaire :', '>remettre()', '>ajouter(2)'],
    });
    expect(erreurs(r)).toEqual([]);
  });
  it('dans un composant et dans l’en-tête', () => {
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', 'entete :', '>bouton "Tout"', '>quand l\'utilisateur clique sur "Tout" :', '>>ajouter_un()', 'composant "Boutons" :', '>bouton "Un"', '>quand l\'utilisateur clique sur "Un" :', '>>ajouter(1)', ...PAGE('ajouter(2)'), '>Boutons'], commun: COMMUN }))).toEqual([]);
  });
  it('s’appelle aussi dans « si erreur », le bouton d’un message, une minuterie et une question', () => {
    const appels = ['essayer :', '>refuser "non"', 'si erreur :', '>ajouter_un()', 'afficher "x" avec action "Refaire" :', '>ajouter_un()', 'apres 2 secondes :', '>ajouter_un()', 'en meme temps :', '>ajouter_un()', '>ajouter(2)', 'confirmer "Sûr ?" :', '>ajouter_un()', 'sinon :', '>ajouter(3)'];
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', ...PAGE(...appels)], commun: COMMUN }))).toEqual([]);
    expect(erreurs(projet({ principal: [...COMMUN, ...PAGE(...appels)] }))).toEqual([]);
  });
  it('une erreur d’appel donne le fichier et la ligne de l’appel', () => {
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', ...PAGE('ajouter()')], commun: COMMUN }))[0]).toMatch(/^(principal\.humalis)?:7 .*« ajouter » attend 1 valeur \(n\)/);
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', 'fonction ping :', '>pong()', ...PAGE('ping()')], commun: ['variable compteur = 0 avec partagee', 'fonction pong :', '>ping()'] }))[0]).toContain('s\'appelle elle-même');
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', ...PAGE('ajouter_deux()')], commun: COMMUN }))[0]).toContain('n\'existe pas');
  });
  it('chaque fichier garde la sienne quand deux portent le même nom ; un troisième doit choisir', () => {
    const r = { commun: COMMUN, autre: ['fonction ajouter_un :', '>changer compteur par compteur + 100', 'page "autre" :', '>titre "Autre"', '>bouton "Cent"', '>quand l\'utilisateur clique sur "Cent" :', '>>ajouter_un()'] };
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', 'utiliser fichier "autre.humalis"', ...PAGE('ajouter(1)')], ...r }))).toEqual([]);
    expect(erreurs(projet({ principal: ['utiliser fichier "commun.humalis"', 'utiliser fichier "autre.humalis"', ...PAGE('ajouter_un()')], ...r }))[0]).toMatch(/« ajouter_un » est définie dans deux fichiers.*commun\.humalis.*autre\.humalis/);
  });
});
