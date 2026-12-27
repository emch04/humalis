/** « logo "./Boutique.icon" sur macos » : l'icône du Mac en plusieurs versions (claire, sombre, verre), un document d'Icon Composer. */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';

const page = (...site: string[]) => ['site :', ...site.map((l) => '    ' + l), '', 'page "accueil" :', '    titre "Bonjour"', ''].join('\n');
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne}: ${d.message}`);

describe('ce que le langage lit', () => {
  it('le logo de tous, et celui du Mac, dans l’ordre qu’on veut', () => {
    for (const lignes of [['nom "A"', 'logo "./logo.png"', 'logo "./A.icon" sur macos'], ['nom "A"', 'logo "./A.icon" sur macos', 'logo "./logo.png"']]) {
      const r = compiler(page(...lignes));
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(r.application!.site).toMatchObject({ logo: './logo.png', logoMac: './A.icon' });
    }
  });
  it('refuse deux logos du Mac, une autre plateforme, un autre fichier, et une adresse', () => {
    expect(erreurs(page('logo "./A.icon" sur macos', 'logo "./B.icon" sur macos'))[0]).toMatch(/^3: .*« logo … sur macos » est déjà donné.*ligne 2/);
    expect(erreurs(page('logo "./A.icon" sur windows'))[0]).toMatch(/^2: .*seulement « sur macos »/);
    expect(erreurs(page('logo "./logo.png" sur macos'))[0]).toMatch(/^2: .*\.icon.*Icon Composer/);
    expect(erreurs(page('logo "https://a.example/A.icon" sur macos'))[0]).toMatch(/^2: .*\.icon.*dossier du projet/);
  });
  it('le logo du Mac seul ne remplace pas celui des autres : l’avertissement reste', () => {
    expect(compiler(page('logo "./A.icon" sur macos')).diagnostics.some((d) => d.gravite === 'avertissement' && /n'a pas d'icône/.test(d.message))).toBe(true);
  });
});

describe('la commande', () => {
  let d = '';
  afterEach(() => rmSync(d, { recursive: true, force: true }));
  const jouer = (cible: string, preparer: (d: string) => void) => {
    d = mkdtempSync(join(tmpdir(), 'humalis-logo-'));
    writeFileSync(join(d, 'a.humalis'), page('nom "A"', 'logo "./logo.svg"', 'logo "./A.icon" sur macos'));
    writeFileSync(join(d, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
    preparer(d);
    const r = spawnSync('npx', ['tsx', 'src/cli.ts', 'compile', join(d, 'a.humalis'), '--cible', cible, '--sortie', join(d, 'sortie')], { encoding: 'utf8' });
    return { statut: r.status, dit: r.stdout + r.stderr };
  };
  const icone = (contenu: string, images: string[] = ['signe.svg']) => (d: string) => {
    mkdirSync(join(d, 'A.icon/Assets'), { recursive: true });
    writeFileSync(join(d, 'A.icon/icon.json'), contenu);
    for (const i of images) writeFileSync(join(d, 'A.icon/Assets', i), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  };
  const BON = JSON.stringify({ groups: [{ layers: [{ 'image-name': 'signe.svg', name: 'signe' }] }], 'supported-platforms': { squares: ['macOS'] } });

  it('recopie le document dans le projet Apple, pour le Mac seulement', () => {
    const r = jouer('apple', icone(BON));
    expect(r.statut, r.dit).toBe(0);
    const nom = join(d, 'sortie/A');
    expect(readFileSync(join(nom, 'IconeMac.icon/icon.json'), 'utf8')).toBe(BON);
    expect(existsSync(join(nom, 'IconeMac.icon/Assets/signe.svg'))).toBe(true);
    const projet = readFileSync(join(d, 'sortie/A.xcodeproj/project.pbxproj'), 'utf8');
    expect(projet.match(/"ASSETCATALOG_COMPILER_APPICON_NAME\[sdk=macosx\*\]" = IconeMac;/g)?.length).toBeGreaterThanOrEqual(1);
  }, 60_000);
  it('dit ce qui manque : le document, son icon.json, une image', () => {
    expect(jouer('apple', () => {}).dit).toMatch(/« \.\/A\.icon ».*introuvable/);
    rmSync(d, { recursive: true, force: true });
    expect(jouer('apple', icone('{oups')).dit).toMatch(/icon\.json.*illisible/);
    rmSync(d, { recursive: true, force: true });
    const r = jouer('apple', icone(BON, []));
    expect(r.dit).toMatch(/signe\.svg.*introuvable/);
    expect(r.statut).not.toBe(0);
  }, 90_000);
  it('les autres cibles gardent le logo de tous', () => {
    const r = jouer('web', icone(BON));
    expect(r.statut, r.dit).toBe(0);
    expect(r.dit).not.toMatch(/A\.icon/);
  }, 60_000);
});
