import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel } from '../../src/cibles/carte/projet.js';
import { creerClesDeSignature, signerMicrologiciel, signerMicrologicielHybride, versionDuMicrologiciel } from '../../src/embarque/signature.js';
import { programme } from '../analyse/aide.js';
import { ccPresent, racine, simuler } from './aide-carte-z5.js';

// Revue 4.0.0, zone E, R400-Z5-2 : l'anti-retour d'une carte qui n'a encore validé aucune mise à jour.
//
//   npx vitest run tests/revue-400/carte-z5-anti-retour.test.ts

describe.skipIf(!ccPresent)('R400-Z5-2 : une carte qui n’a jamais validé de mise à jour accepte une version plus ancienne', { timeout: 120_000 }, () => {
  const dossier = mkdtempSync(join(racine, 'maj-'));
  const { privee, priveeMlDsa, publique } = creerClesDeSignature(join(dossier, 'cles'));
  const cles = { privee: readFileSync(privee, 'utf8'), priveeMlDsa: readFileSync(priveeMlDsa, 'utf8') };
  const cle = readFileSync(publique, 'utf8').trim().split('\n').join(' ');
  const image = Buffer.alloc(4096, 0x2a);
  const signee = (version: number) => {
    const chemin = join(dossier, `v${version}.bin`);
    writeFileSync(chemin, signerMicrologicielHybride(image, { ...cles, version }));
    return chemin;
  };
  // La carte sort d'usine (flashée par le câble) avec la version 3. Le serveur de mise à jour, pris par l'attaquant (ou
  // une adresse http://), lui sert la version 1, bien signée, avec ses failles connues.
  const source = programme(
    'variable tentee = faux',
    '',
    'tache maj toutes les 1 seconde :',
    '>si tentee est faux :',
    '>>changer tentee par vrai',
    '>>essayer :',
    `>>>mettre a jour depuis "https://maj.exemple/station.signe.bin" signee par "${cle}"`,
    '>>si erreur :',
    '>>>afficher "refusée : {raison}"',
    '',
    'micrologiciel pour "esp32-s3" :',
    '>afficher "démarrage"',
    '>se connecter au wifi "Atelier" avec "cle"',
    '>valider la mise a jour',
  );
  const scenario = (fichier: string) => [`0 ms : serveur "https://maj.exemple/station.signe.bin" sert "${fichier}"`, 'fin a 1500 ms', ''].join('\n');

  it('construite en version 3 : la version 1 et la version 2 sont refusées, la 3 est « déjà installée »', () => {
    for (const ancienne of [1, 2]) {
      const r = simuler(source, scenario(signee(ancienne)), { version: 3 });
      expect(r.stderr).not.toMatch(/AddressSanitizer|runtime error/);
      // Avant la correction : « mise à jour 1 téléchargée, signatures ECDSA et ML-DSA-65 vérifiées : la carte redémarre ».
      expect(r.stdout).not.toContain('téléchargée');
      expect(r.stdout).toContain(`refusée : la mise à jour depuis « https://maj.exemple/station.signe.bin » n'a pas eu lieu : la version ${ancienne} est plus ancienne que celle de la carte (3) : le micrologiciel est refusé.`);
    }
    const meme = simuler(source, scenario(signee(3)), { version: 3 });
    expect(meme.stdout).toContain('la version 3 est déjà installée sur la carte.');
  });

  it('essai négatif : la version suivante passe, puis l’anti-retour retient la plus haute', () => {
    const r = simuler(source, scenario(signee(4)), { version: 3 });
    expect(r.stdout).toContain('mise à jour 4 téléchargée, signatures ECDSA et ML-DSA-65 vérifiées');
    expect(r.stdout).toContain('mise à jour validée');
  });
});

describe('R400-Z5-2 : essais négatifs autour du numéro de version', { timeout: 120_000 }, () => {
  const dossier = mkdtempSync(join(racine, 'maj-n-'));
  const { privee, publique } = creerClesDeSignature(join(dossier, 'cles'));
  const cleEc = readFileSync(publique, 'utf8').split(/(?=-----BEGIN PUBLIC KEY-----)/)[0]!.trim().split('\n').join(' ');

  it.skipIf(!ccPresent)('une carte encore à clé ECDSA seule, construite avec --version : la dernière mise à jour classique passe toujours', () => {
    const f = join(dossier, 'classique.bin');
    writeFileSync(f, signerMicrologiciel(Buffer.alloc(4096, 0x2b), readFileSync(privee, 'utf8')));
    const source = programme(
      'variable tentee = faux',
      'tache maj toutes les 1 seconde :',
      '>si tentee est faux :',
      '>>changer tentee par vrai',
      '>>essayer :',
      `>>>mettre a jour depuis "https://maj.exemple/c.bin" signee par "${cleEc}"`,
      '>>si erreur :',
      '>>>afficher "refusée : {raison}"',
      'micrologiciel pour "esp32-s3" :',
      '>se connecter au wifi "Atelier" avec "cle"',
    );
    const r = simuler(source, [`0 ms : serveur "https://maj.exemple/c.bin" sert "${f}"`, 'fin a 1500 ms', ''].join('\n'), { version: 3 });
    expect(r.stdout).toContain('mise à jour téléchargée, signature vérifiée');
  });

  it('le repère du numéro est écrit dans le code de la carte, et relu par la signature', () => {
    const r = compiler(programme(
      'tache maj toutes les 1 heure :',
      `>mettre a jour depuis "https://maj.exemple/s.bin" signee par "${cleEc}"`,
      'micrologiciel pour "esp32-s3" :',
      '>afficher "prêt"',
    ));
    const avec = genererMicrologiciel(r.application!, { nom: 's', source: 's.humalis', simulee: false, version: 7 });
    expect(avec.get('main/carte-esp32.c')).toMatch(/^#define HM_VERSION_PROPRE 7u\n#define HM_VERSION_TEXTE "humalis-version-micrologiciel=7"/);
    const sans = genererMicrologiciel(r.application!, { nom: 's', source: 's.humalis', simulee: false });
    expect(sans.get('main/carte-esp32.c')).not.toMatch(/^#define HM_VERSION_PROPRE/);
    expect(() => genererMicrologiciel(r.application!, { nom: 's', source: 's.humalis', simulee: false, version: 0 })).toThrow(/au moins 1/);
    expect(versionDuMicrologiciel(Buffer.concat([Buffer.alloc(100, 0xe9), Buffer.from('humalis-version-micrologiciel=12\0'), Buffer.alloc(50)]))).toBe(12);
    expect(versionDuMicrologiciel(Buffer.alloc(200, 0x41))).toBeUndefined();
  });

  it('humalis signer refuse un numéro différent de celui du micrologiciel ; humalis compile avertit sans --version', () => {
    const bin = join(dossier, 'station.bin');
    writeFileSync(bin, Buffer.concat([Buffer.alloc(64, 0xe9), Buffer.from('humalis-version-micrologiciel=3\0'), Buffer.alloc(64)]));
    const cli = join(process.cwd(), 'dist', 'cli.js');
    const faux = spawnSync('node', [cli, 'signer', bin, '--cle', join(dossier, 'cles'), '--version', '2'], { encoding: 'utf8' });
    expect(faux.status).toBe(1);
    expect(faux.stderr).toContain('construit avec --version 3 ; signez-le avec le même numéro (--version 3)');
    const bon = spawnSync('node', [cli, 'signer', bin, '--cle', join(dossier, 'cles'), '--version', '3'], { encoding: 'utf8' });
    expect(bon.status, bon.stderr).toBe(0);
    const source = join(dossier, 'station.humalis');
    writeFileSync(source, programme('tache maj toutes les 1 heure :', `>mettre a jour depuis "https://maj.exemple/s.bin" signee par "${cleEc}"`, 'micrologiciel pour "esp32-s3" :', '>afficher "prêt"'));
    const sans = spawnSync('node', [cli, 'compile', source, '--cible', 'carte', '--sortie', join(dossier, 'sans'), '--sans-construire'], { encoding: 'utf8' });
    expect(sans.stderr).toContain('Avertissement : ce micrologiciel se met à jour à distance, mais n\'a pas de numéro');
    const avec = spawnSync('node', [cli, 'compile', source, '--cible', 'carte', '--sortie', join(dossier, 'avec'), '--sans-construire', '--version', '3'], { encoding: 'utf8' });
    expect(avec.stderr).not.toContain('Avertissement');
    expect(readFileSync(join(dossier, 'avec', 'main', 'carte-esp32.c'), 'utf8')).toContain('#define HM_VERSION_PROPRE 3u');
  });
});
