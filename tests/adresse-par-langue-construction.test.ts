import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { programme } from './analyse/aide.js';

// « langues : … avec adresse par langue » compilé sans --adresse : les liens hreflang étaient relatifs
// (« /carte »), faux pour les moteurs de recherche, et Vite 8 les lisait comme des fichiers à copier :
// « vite build » échouait (EISDIR sur le dossier carte/). Ils ne s'écrivent plus qu'avec l'adresse publique.

const SOURCE = programme(
  'langues : francais, anglais avec adresse par langue',
  '',
  'site :',
  '>nom "Exemple" en anglais "Example"',
  '>description "Un site d’exemple en deux langues, pour essayer les adresses par langue." en anglais "An example site in two languages, to try one address per language."',
  '',
  'page "accueil" :',
  '>titre "Bienvenue" en anglais "Welcome"',
  '>texte "La page d’accueil du site d’exemple, écrite en deux langues pour l’essai." en anglais "The home page of the example site, in two languages."',
  '>lien "La carte" en anglais "The map" vers "carte"',
  '',
  'page "carte" :',
  '>titre "Notre carte" en anglais "Our map"',
  '>texte "La carte du site d’exemple, avec tous ses plats du jour et leurs prix." en anglais "The example site map, with its dishes of the day."',
  '>lien "Accueil" en anglais "Home" vers "accueil"',
);

const application = () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

const PAGES = ['index.html', 'carte/index.html', 'en/index.html', 'en/carte/index.html'];

const projet = (adresse?: string) => genererProjetMoteur(application(), { nom: 'exemple', source: 'exemple.humalis', ...(adresse ? { adresse } : {}) } as never);

function ecrire(dossier: string, fichiers: Map<string, string | Uint8Array>): void {
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
}

describe('les liens hreflang d’un site à une adresse par langue', () => {
  it('sans adresse publique, ils ne s’écrivent pas : une adresse relative ne vaut rien pour un moteur de recherche', () => {
    const f = projet();
    for (const page of PAGES) expect(f.get(page), page).not.toContain('rel="alternate"');
  });

  it('avec l’adresse publique, chaque version de chaque page nomme toutes les autres, en adresses complètes', () => {
    const f = projet('https://exemple.test/');
    for (const page of ['index.html', 'en/index.html']) {
      const html = f.get(page)!;
      expect(html, page).toContain('<link rel="alternate" hreflang="fr" href="https://exemple.test/" />');
      expect(html, page).toContain('<link rel="alternate" hreflang="en" href="https://exemple.test/en/" />');
      expect(html, page).toContain('<link rel="alternate" hreflang="x-default" href="https://exemple.test/" />');
    }
    for (const page of ['carte/index.html', 'en/carte/index.html']) {
      const html = f.get(page)!;
      expect(html, page).toContain('<link rel="alternate" hreflang="fr" href="https://exemple.test/carte" />');
      expect(html, page).toContain('<link rel="alternate" hreflang="en" href="https://exemple.test/en/carte" />');
      expect(html, page).toContain('<link rel="alternate" hreflang="x-default" href="https://exemple.test/carte" />');
    }
    // Aucun lien relatif ne reste.
    for (const page of PAGES) expect(f.get(page)!, page).not.toMatch(/rel="alternate"[^>]*href="\//);
  });

  it('l’adresse du bloc « site » suffit, comme --adresse', () => {
    const r = compiler(SOURCE.replace('site :\n', 'site :\n    adresse "https://exemple.test"\n'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const f = genererProjetMoteur(r.application!, { nom: 'exemple', source: 'exemple.humalis', adresse: r.application!.site!.adresse } as never);
    expect(f.get('en/carte/index.html')).toContain('<link rel="alternate" hreflang="fr" href="https://exemple.test/carte" />');
  });
});

describe('vite build, vraiment', { timeout: 300_000 }, () => {
  const construire = (nom: string, adresse?: string) => {
    const dossier = dossierDEssai(nom);
    // Les paquets restent installés d'une fois sur l'autre ; le reste du projet est réécrit.
    for (const entree of ['index.html', 'en', 'carte', 'src', 'public', 'dist']) rmSync(join(dossier, entree), { recursive: true, force: true });
    mkdirSync(dossier, { recursive: true });
    ecrire(dossier, projet(adresse));
    installerSiBesoin(dossier);
    const vite = spawnSync('npx', ['vite', 'build'], { cwd: dossier, encoding: 'utf8' });
    return { dossier, vite };
  };

  it('sans --adresse, la construction passe et chaque langue a ses pages', () => {
    const { dossier, vite } = construire('humalis-langues-sans-adresse');
    expect(vite.status, vite.stderr + vite.stdout).toBe(0);
    for (const page of PAGES) {
      const html = readFileSync(join(dossier, 'dist', page), 'utf8');
      expect(html, page).not.toContain('rel="alternate"');
    }
    expect(readFileSync(join(dossier, 'dist', 'en/carte/index.html'), 'utf8')).toContain('lang="en"');
  });

  it('avec --adresse, la construction passe et les liens restent complets', () => {
    const { dossier, vite } = construire('humalis-langues-avec-adresse', 'https://exemple.test');
    expect(vite.status, vite.stderr + vite.stdout).toBe(0);
    const html = readFileSync(join(dossier, 'dist', 'en/carte/index.html'), 'utf8');
    expect(html).toContain('<link rel="alternate" hreflang="fr" href="https://exemple.test/carte" />');
    expect(html).toContain('<link rel="alternate" hreflang="en" href="https://exemple.test/en/carte" />');
  });
});

describe('la commande prévient', () => {
  const cli = new URL('../dist/cli.js', import.meta.url).pathname;
  const compile = (...options: string[]) => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-langues-cli-'));
    try {
      // Un logo, pour que « --exigeant » n'ait que l'avertissement des langues à refuser.
      writeFileSync(join(dossier, 'site.humalis'), SOURCE.replace('site :\n', 'site :\n    logo "./logo.svg"\n'));
      writeFileSync(join(dossier, 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512"/></svg>');
      return spawnSync(process.execPath, [cli, 'compile', 'site.humalis', '--cible', 'web', '--sortie', 'sortie', ...options], { cwd: dossier, encoding: 'utf8' });
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  };

  it('sans --adresse : un avertissement, à la ligne des langues, qui conseille --adresse', () => {
    const r = compile();
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain('Avertissement, ligne 1 : sans --adresse, les pages de chaque langue ne se nomment pas entre elles pour les moteurs de recherche (liens hreflang)');
    expect(r.stderr).toContain('--adresse https://');
  });

  it('avec --adresse : pas d’avertissement', () => {
    const r = compile('--adresse', 'https://exemple.test');
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).not.toContain('hreflang');
  });

  it('« --exigeant » en fait une erreur, comme les autres avertissements de publication', () => {
    const r = compile('--exigeant');
    expect(r.status).not.toBe(0);
    expect(r.stderr).toContain('Erreur, ligne 1 : sans --adresse, les pages de chaque langue');
  });
});
