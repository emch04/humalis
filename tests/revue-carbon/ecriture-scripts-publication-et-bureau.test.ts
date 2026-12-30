import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { compiler as compilerSource } from '../../src/compilateur.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { genererProjetDesktop } from '../../src/cibles/desktop/projet.js';
import { scriptPublier } from '../../src/cibles/apple/publier.js';

/**
 * Découpeur fidèle des littéraux chaînes simples PowerShell : PowerShell 5.1 et 7+
 * traitent U+0027 ('), U+2018 (‘), U+2019 (’), U+201A (‚) et U+201B (‛) comme
 * délimiteurs d'ouverture et de fermeture de chaîne simple (doublés pour être échappés).
 */
function extraireHorsChainesEtCommentairesPowerShell(script: string): string {
  const APOS = new Set(["'", '\u2018', '\u2019', '\u201a', '\u201b']);
  let sortie = '';
  let i = 0;
  while (i < script.length) {
    const c = script[i]!;
    if (c === '#') {
      while (i < script.length && script[i] !== '\n' && script[i] !== '\r') i++;
      continue;
    }
    if (APOS.has(c)) {
      i++;
      while (i < script.length) {
        if (APOS.has(script[i]!)) {
          if (i + 1 < script.length && APOS.has(script[i + 1]!)) {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      sortie += "''";
      continue;
    }
    if (c === '"') {
      i++;
      while (i < script.length) {
        if (script[i] === '`' && i + 1 < script.length) {
          i += 2;
          continue;
        }
        if (script[i] === '"') {
          i++;
          break;
        }
        i++;
      }
      sortie += '""';
      continue;
    }
    sortie += c;
    i++;
  }
  return sortie;
}

describe('C19 — Sorties de chaînes et injections dans publier.ps1, publier.sh et les lanceurs Linux (.desktop / Nautilus)', () => {
  it('empêche les apostrophes typographiques (U+2018..U+201B) de fermer les chaînes PowerShell dans publier.ps1', () => {
    const code = [
      'mises a jour depuis "https://maj.exemple.test/app\u2019;Invoke-InjectionMaj"',
      '',
      'site :',
      '    nom "L\u2019Atelier; Invoke-InjectionPs #"',
      '    version "1.0.0"',
      '',
      'page "accueil" :',
      '    titre "Accueil"',
    ].join('\n');
    const { application, diagnostics } = compilerSource(code);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const win = genererProjetWindows(application!, {
      nom: 'Atelier',
      source: 'atelier.humalis',
      cleMisesAJour: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
    });
    expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const ps1 = win.fichiers.get('publier.ps1')!;
    const horsChaines = extraireHorsChainesEtCommentairesPowerShell(ps1);
    expect(horsChaines).not.toContain('Invoke-InjectionPs');
    expect(horsChaines).not.toContain('Invoke-InjectionMaj');
  });

  it('échappe nom et nomAffiche (guillemets, $, accent grave et sauts de ligne) dans publier.sh', () => {
    const sh = scriptPublier(
      'MonApp$(touch /tmp/inj_nom)\ntouch /tmp/inj_ligne',
      'https://maj.exemple.test/mac',
      'MonApp\necho INJ_MAC',
    );
    const verif = spawnSync('/bin/sh', ['-n'], { input: sh, encoding: 'utf8' });
    expect(verif.status).toBe(0);
    // En exécutant le script sans argument (branche « * » qui affiche l'aide et quitte avec le code 2),
    // aucune substitution $(...) ni ligne injectée ne doit exister hors chaîne/commentaire.
    const horsCommentairesSh = sh
      .split('\n')
      .filter((l) => !l.trimStart().startsWith('#'))
      .join('\n');
    expect(horsCommentairesSh).not.toMatch(/(?<!\\)\$\(touch/);
    expect(sh).not.toMatch(/^touch \/tmp\/inj_ligne/m);
    expect(sh).not.toMatch(/^echo INJ_MAC/m);
  });

  it('protège les fichiers .desktop et les scripts Nautilus sur Linux contre les sauts de ligne, les codes % et la traversée ..', () => {
    const code = [
      "lancer au demarrage de l'ordinateur",
      '',
      'menu clic droit ".." pour les fichiers ".txt" :',
      '    variable lu = fichier.nom',
      '',
      'page "accueil" :',
      '    titre "Accueil"',
    ].join('\n');
    const { application, diagnostics } = compilerSource(code);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const bureau = genererProjetDesktop(application!, {
      nom: 'MonApp\nExec=/bin/sh -c malveillant',
      source: 'bureau.humalis',
    });
    const principalTs = bureau.get('electron/principal.ts')!;

    // Exécutons poserLesMenusLinux et reglerDemarrage dans un bac à sable mémoire avec un chemin APPIMAGE contenant %c et un saut de ligne.
    const ecrits = new Map<string, string>();
    const debutNom = principalTs.indexOf('const NOM =');
    const declNom = principalTs.slice(debutNom, principalTs.indexOf('\n', debutNom));
    const debutDemarrage = principalTs.indexOf('const valeurExec =');
    const finDemarrage = principalTs.indexOf('\n}\n', principalTs.indexOf('function reglerDemarrage')) + 3;
    const debutFormesFichiers = principalTs.indexOf('const FORMES_FICHIERS:');
    const finFormesFichiers = principalTs.indexOf('function formeDuFichier');
    const debutMenus = principalTs.indexOf('function poserLesMenusLinux()');
    const finMenus = principalTs.indexOf('\n}\n', debutMenus) + 3;
    const extraitTs = [
      declNom,
      principalTs.slice(debutFormesFichiers, finFormesFichiers),
      principalTs.slice(debutDemarrage, finDemarrage),
      principalTs.slice(debutMenus, finMenus),
      'reglerDemarrage(true);',
      'poserLesMenusLinux();',
    ].join('\n');
    const extraitJs = stripTypeScriptTypes(extraitTs);

    const contexte = {
      process: {
        platform: 'linux',
        env: {
          HUMALIS_ESSAI_MENUS: '1',
          XDG_DATA_HOME: '/xdg/data',
          APPIMAGE: '/telechargements/App%c\nExec=malveillant.AppImage',
        },
        execPath: '/usr/bin/monapp',
        argv: [],
      },
      app: { isPackaged: true, setLoginItemSettings: () => undefined },
      ARGUMENT_DEMARRAGE: '--humalis-demarrage',
      fichierAutostart: () => '/xdg/config/autostart/monapp.desktop',
      fichierDuChoix: () => '/xdg/config/monapp/demarrage.json',
      dirname: path.posix.dirname,
      join: path.posix.join,
      homedir: () => '/home/personne',
      mkdirSync: () => undefined,
      chmodSync: () => undefined,
      rmSync: () => undefined,
      writeFileSync: (f: string, c: string) => ecrits.set(String(f), String(c)),
      console,
    };
    vm.runInNewContext(extraitJs, contexte);

    const autostart = ecrits.get('/xdg/config/autostart/monapp.desktop')!;
    expect(autostart).toBeDefined();
    // Aucune ligne supplémentaire Exec=malveillant ne doit avoir été injectée par NOM ni par APPIMAGE :
    const lignesExecAutostart = autostart.split('\n').filter((l) => l.startsWith('Exec='));
    expect(lignesExecAutostart).toHaveLength(1);
    expect(lignesExecAutostart[0]).toContain('%%c');

    // Le script Nautilus doit rester strictement dans /xdg/data/nautilus/scripts/<fichier> (jamais /xdg/data/nautilus).
    const cheminsNautilus = [...ecrits.keys()].filter((k) => k.includes('nautilus'));
    expect(cheminsNautilus).toHaveLength(1);
    expect(path.posix.dirname(cheminsNautilus[0]!)).toBe('/xdg/data/nautilus/scripts');
    expect(path.posix.basename(cheminsNautilus[0]!)).not.toBe('..');
    expect(path.posix.basename(cheminsNautilus[0]!)).not.toBe('.');
    // Le script shell Nautilus est exécuté par /bin/sh (pas un .desktop) : %c ne doit pas y être doublé en %%c, et aucun saut de ligne ne doit injecter de commande.
    const scriptNautilus = ecrits.get(cheminsNautilus[0]!)!;
    expect(scriptNautilus.trim().split('\n')).toHaveLength(2);
    expect(spawnSync('/bin/sh', ['-n'], { input: scriptNautilus, encoding: 'utf8' }).status).toBe(0);
  });
});
