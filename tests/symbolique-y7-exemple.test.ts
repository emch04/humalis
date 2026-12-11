/**
 * Essais de la Zone 7, étape Y7 : exemples complets de la zone (§ 9 du plan)
 * - `exemples/symbolique/mecanique.humalis` exécuté en Node (WASM) et en C natif (pont Z7 -> Z2) ;
 * - `exemples/symbolique/etude-fonction.humalis` compilé en projet web et exécuté dans Playwright Chromium.
 */
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { lireSymboliqueWasm } from '../src/cibles/commun/symbolique-natif.js';
import { executerNodeEtC } from './outils-symbolique.js';
import { playwright } from './aide-godot-rendu.js';

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

describe('Zone 7 — Y7 : exemples complets de la zone', () => {
  it('1. Compile et exécute exemples/symbolique/mecanique.humalis en Node et C natif (pont Z7 -> Z2)', () => {
    const source = readFileSync(new URL('../exemples/symbolique/mecanique.humalis', import.meta.url), 'utf8');
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const out = node.stdout;
    expect(out).toContain('V(x) = (1/2)*x^2 + (1/4)*x^4');
    expect(out).toContain('F(x) = -(x + x^3)');
    expect(out).toContain('F_fact = -x*(1 + x^2)');
    expect(out).toContain('equilibres = 0');
    expect(out).toContain('travail_0_1 = -3/4');
    expect(out).toContain('nb_points = 21');
    expect(out).toContain('conservation_ok = vrai');
  }, 60_000);

  it.skipIf(!playwright())('2. Compile et exécute exemples/symbolique/etude-fonction.humalis dans Playwright Chromium', async () => {
    const pw = playwright()!;
    const source = readFileSync(new URL('../exemples/symbolique/etude-fonction.humalis', import.meta.url), 'utf8');
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const symboliqueWeb = lireSymboliqueWasm({ horsLigne: true });
    const fichiers = genererProjetMoteur(res.application!, {
      nom: 'etude-fonction',
      source: 'etude-fonction.humalis',
      symboliqueWeb,
    });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-sym-y7-exemple-'));
    ecrireProjet(dossier, fichiers);

    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      let chemin: string;
      if (url === '/' || url === '/index.html') chemin = join(dossier, 'index.html');
      else if (url.startsWith('/humalis/')) chemin = join(dossier, 'public', url.slice(1));
      else chemin = join(dossier, url.slice(1));
      try {
        const octets = readFileSync(chemin);
        const type = chemin.endsWith('.wasm')
          ? 'application/wasm'
          : chemin.endsWith('.js') || chemin.endsWith('.mjs')
            ? 'text/javascript; charset=utf-8'
            : chemin.endsWith('.css')
              ? 'text/css; charset=utf-8'
              : chemin.endsWith('.html')
                ? 'text/html; charset=utf-8'
                : 'application/octet-stream';
        resHttp.writeHead(200, { 'content-type': type });
        resHttp.end(octets);
      } catch {
        resHttp.writeHead(404);
        resHttp.end('introuvable');
      }
    });

    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    const { port } = serveur.address() as { port: number };
    const navigateur = await pw.chromium.launch({ headless: true });
    try {
      const page = await navigateur.newPage();
      const erreurs: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Étudier la fonction' }).click();
      await page.waitForFunction(() => document.body.innerText.includes('3*x^2'), { timeout: 30_000 });
      const texte = (await page.locator('body').innerText()).replace(/[\u00a0\u202f]/g, ' ');
      expect(texte).toContain('Dérivée : -3 + 3*x^2');
      expect(texte).toContain('Dérivée seconde : 6*x');
      expect(texte).toContain('Dérivée factorisée : 3*(1 + x)*(-1 + x)');
      expect(texte).toContain('Points critiques : -1, 1');
      expect(texte).toContain('Intégrale de 0 à 2 : 0');
      expect(texte).toContain('Limites (±infini) : -infini / infini');
      expect(texte).toContain('LaTeX : -3 + 3 x^2');
      expect(await page.locator('svg').count()).toBeGreaterThan(0);
      expect(erreurs).toEqual([]);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
