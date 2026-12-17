import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * « utiliser fichier "../source.humalis" » : un fichier Humalis commun, rangé au-dessus. La garde qui empêche un programme
 * de lire le reste du disque le refusait aussi, en le disant introuvable.
 */
const cli = new URL('../dist/cli.js', import.meta.url).pathname;
let racine: string;
const ecrire = (chemin: string, contenu: string) => { mkdirSync(dirname(join(racine, chemin)), { recursive: true }); writeFileSync(join(racine, chemin), contenu); };
const verifier = (chemin: string, depuis = '.') => { const r = spawnSync(process.execPath, [cli, 'verifier', chemin], { cwd: join(racine, depuis), encoding: 'utf8', timeout: 30_000 }); return { statut: r.status, texte: r.stdout + r.stderr }; };
const page = (utilise: string) => `utiliser ${utilise}\npage "essai" :\n    titre "Essai"\n    texte "{partagee_commune}"\n`;
const COMMUN = 'variable partagee_commune = "commun" avec partagee\n';

beforeAll(() => {
  racine = mkdtempSync(join(tmpdir(), 'humalis-au-dessus-'));
  ecrire('commun.humalis', COMMUN);
  ecrire('voisin/commun.humalis', COMMUN);
  ecrire('essais/parent.humalis', page('fichier "../commun.humalis"'));
  ecrire('essais/cousin.humalis', page('fichier "../voisin/commun.humalis"'));
  ecrire('essais/profond/a/b.humalis', page('fichier "../../../commun.humalis"'));
  ecrire('SECRET.txt', 'mot-de-passe-du-voisin');
  ecrire('.cache/secret.humalis', 'mot-de-passe-du-voisin');
  ecrire('essais/texte.humalis', page('fichier "../SECRET.txt"'));
  ecrire('essais/cache.humalis', page('fichier "../.cache/secret.humalis"'));
  ecrire('essais/lien.humalis', page('fichier "../lien.humalis"'));
  symlinkSync(join(racine, 'SECRET.txt'), join(racine, 'lien.humalis'));
  ecrire('essais/donnees.humalis', 'utiliser donnees "noms" depuis "../SECRET.json"\npage "essai" :\n    titre "Essai"\n');
  ecrire('SECRET.json', '["mot-de-passe-du-voisin"]');
  ecrire('projet/paquets/curieux/paquet.humalis', 'paquet "curieux" version "1.0.0"\nutiliser fichier "../../../commun.humalis"\n');
  ecrire('projet/a.humalis', page('paquet "curieux"'));
  ecrire('projet/paquets/range/paquet.humalis', 'paquet "range" version "1.0.0"\nutiliser fichier "./parties/une.humalis"\n');
  ecrire('projet/paquets/range/parties/une.humalis', 'utiliser fichier "../base.humalis"\n');
  ecrire('projet/paquets/range/base.humalis', COMMUN);
  ecrire('projet/b.humalis', page('paquet "range"'));
});
afterAll(() => rmSync(racine, { recursive: true, force: true }));

describe('un fichier Humalis au-dessus du fichier principal', { timeout: 60_000 }, () => {
  it.each([
    ['essais/parent.humalis', '.'], ['parent.humalis', 'essais'], ['essais/cousin.humalis', '.'], ['b.humalis', 'essais/profond/a'],
  ])('%s, lancé depuis %s', (chemin, depuis) => {
    expect(verifier(chemin, depuis)).toEqual({ statut: 0, texte: expect.stringContaining('Aucune erreur') });
  });

  it('se lit aussi avec un chemin complet, et se compile', () => {
    expect(verifier(join(racine, 'essais/parent.humalis')).statut).toBe(0);
    execFileSync(process.execPath, [cli, 'compile', 'essais/parent.humalis', '--cible', 'web', '--sortie', 'sortie'], { cwd: racine });
  });

  it('rien d’autre du disque ne se lit ainsi', () => {
    for (const nom of ['texte', 'cache', 'lien', 'donnees']) {
      const r = verifier(`essais/${nom}.humalis`);
      expect(r.statut, nom).not.toBe(0);
      expect(r.texte, nom).not.toContain('mot-de-passe');
      expect(r.texte, nom).toMatch(/introuvable|sort du projet/);
    }
  });

  it('un paquet reste dans son dossier', () => {
    const r = verifier('projet/a.humalis');
    expect(r.statut).not.toBe(0);
    expect(r.texte).toContain('sort du dossier du paquet');
    expect(verifier('projet/b.humalis').texte).toContain('Aucune erreur');
  });
});
