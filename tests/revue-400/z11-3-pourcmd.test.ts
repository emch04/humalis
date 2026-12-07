/**
 * Revue 4.0.0, zone 11 (cible Windows), piste 3 : le débogueur VS Code sous Windows lance `humalis.cmd` et `npm.cmd`
 * par l'interpréteur de commandes (`editeur/vscode/src/commande-windows.ts`). Le nom du dossier du projet vient de
 * la personne, ou d'un dépôt téléchargé : il ne doit ni lancer une autre commande, ni changer de chemin.
 *
 * Windows n'est pas sur cette machine : l'essai passe la commande par une simulation des règles de cmd.exe, du « .cmd »
 * de npm et de node.exe (`z11-windows/cmd-simule.ts`). La séance Windows rejoue les mêmes noms dans le vrai cmd.exe
 * (LISEZMOI-SEANCE.txt, partie 3).
 *
 * L'ancienne version de pourCmd y est rejouée aussi : la simulation attrape bien ses deux défauts (un dossier nommé
 * « %USERPROFILE% » changeait de chemin ; « C:\Sortie\ » avalait l'argument suivant).
 */
import { describe, expect, it } from 'vitest';
import { commandeCmd, pourCmd } from '../../editeur/vscode/src/commande-windows.js';
import { argv, parcourir, pourcentages, phase2 } from './z11-windows/cmd-simule.js';

/** pourCmd avant la revue de la zone 11, recopiée telle quelle. */
const pourCmdAvant = (morceau: string) => (/^[\w\-.:\\/=@]+$/.test(morceau) ? morceau : `"${morceau.replace(/"/g, '""')}"`);
const commandeAvant = (commande: string, args: string[]) => ['/d', '/s', '/c', `"${[commande, ...args].map(pourCmdAvant).join(' ')}"`];

const ENV = { USERPROFILE: 'C:\\Users\\Jean', PATH: 'C:\\Windows;"C:\\Program Files\\outil', TEMP: 'C:\\Users\\Jean\\AppData\\Local\\Temp', OS: 'Windows_NT' };

/** Des noms de dossiers permis par Windows (ni « " », ni « : », ni « < > | ? * » dans un nom). */
export const DOSSIERS_PIEGES = [
  'C:\\Users\\Jean Dupont\\boutique',
  'C:\\Projets\\a & calc',
  'C:\\Projets\\%USERPROFILE%',
  'C:\\Projets\\50% de 100%',
  'C:\\Projets\\x%CMDCMDLINE%y & mkdir piege',
  'C:\\Projets\\%PATH% & calc',
  'C:\\Projets\\a^&b ^^ c',
  'C:\\Projets\\(essai) & calc',
  'C:\\Projets\\Bonjour!',
  'C:\\Projets\\été, hiver; printemps=ok',
  'C:\\Projets\\%TEMP:~0,2%',
];

function compiler(dossier: string, sortie = `${dossier}\\.humalis\\web`) {
  const commande = `${dossier}\\node_modules\\.bin\\humalis.cmd`;
  const args = ['compile', `${dossier}\\app.humalis`, '--cible', 'web', '--sortie', sortie];
  return { commande, args };
}

describe('revue 4.0.0, Z11-3 — la simulation de cmd.exe elle-même', () => {
  it('développe %NOM% même entre guillemets, prend les morceaux, laisse les noms inconnus', () => {
    expect(pourcentages('"%USERPROFILE%" %INCONNU% %TEMP:~0,2% %cd:~,%x', { USERPROFILE: 'C:\\U', TEMP: 'C:\\T', CD: 'C:\\P' })).toBe('"C:\\U" %INCONNU% C: x');
  });

  it('voit les opérateurs hors guillemets seulement, et le ^ hors guillemets', () => {
    expect(phase2('"a & b" c ^& d & e').operateurs).toEqual(['&']);
    expect(phase2('"a & b" c ^& d').texte).toBe('"a & b" c & d');
  });

  it('découpe comme CommandLineToArgvW', () => {
    expect(argv('"C:\\a b\\" c')).toEqual(['C:\\a b" c']);
    expect(argv('"C:\\a b\\\\" c')).toEqual(['C:\\a b\\', 'c']);
    expect(argv('"un ""mot"""')).toEqual(['un "mot"']);
  });
});

describe('revue 4.0.0, Z11-3 — l\'ancienne pourCmd : la simulation attrape ses défauts', () => {
  it('un dossier nommé %USERPROFILE% changeait de chemin', () => {
    const { commande, args } = compiler('C:\\Projets\\%USERPROFILE%');
    const r = parcourir(commandeAvant(commande, args), ENV);
    expect(r.arguments[1]).toBe('C:\\Projets\\C:\\Users\\Jean\\app.humalis');
  });

  it('un dossier « %PATH% & calc » lançait calc quand le PATH a un nombre impair de guillemets', () => {
    const { commande, args } = compiler('C:\\Projets\\%PATH% & calc');
    expect(parcourir(commandeAvant(commande, args), ENV).injections).toContain('&');
  });

  it('une sortie finie par « \\ » avalait l\'argument suivant', () => {
    const { commande } = compiler('C:\\Projets\\boutique');
    const r = parcourir(commandeAvant(commande, ['compile', 'C:\\Projets\\a b\\', '--cible', 'web']), ENV);
    expect(r.arguments).not.toEqual(['compile', 'C:\\Projets\\a b\\', '--cible', 'web']);
  });
});

describe('revue 4.0.0, Z11-3 — pourCmd : chaque dossier piégé arrive entier, sans commande injectée', () => {
  for (const dossier of DOSSIERS_PIEGES) {
    it(dossier, () => {
      const { commande, args } = compiler(dossier);
      const [interprete, argsCmd] = commandeCmd(commande, args);
      expect(interprete).toMatch(/cmd\.exe$/i);
      expect(argsCmd.slice(0, 4)).toEqual(['/d', '/v:off', '/s', '/c']);
      const r = parcourir(argsCmd, ENV);
      expect(r.injections).toEqual([]);
      expect(r.programme).toBe(commande);
      expect(r.arguments).toEqual(args);
    });
  }

  it('une sortie finie par « \\ » reste un seul argument, et le suivant aussi', () => {
    const { commande } = compiler('C:\\Projets\\boutique');
    const args = ['compile', 'C:\\Projets\\a b\\', '--cible', 'web'];
    expect(parcourir(commandeCmd(commande, args)[1], ENV).arguments).toEqual(args);
  });

  it('les commandes de npm (arguments fixes) restent telles quelles', () => {
    expect(commandeCmd('npm.cmd', ['install', '--no-audit', '--no-fund'])[1][4]).toBe('"npm.cmd install --no-audit --no-fund"');
  });

  it('un retour à la ligne dans un chemin est refusé', () => {
    expect(() => pourCmd('C:\\a\r\ncalc')).toThrow(/retour à la ligne/);
  });
});
