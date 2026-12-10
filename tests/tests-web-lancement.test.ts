import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { executerDansChromium } from '../src/outils/tests-web.js';
import { dossierDEssai } from './aide-installation.js';

/**
 * « humalis tester » lance le Chromium complet sans fenêtre (channel « chromium »), et non l'ancien headless shell
 * que Playwright prend par défaut : sur un Mac dont la session est verrouillée, ce dernier ne produit plus d'images
 * (requestAnimationFrame ne se déclenche plus) et chaque « cliquer sur » attend en vain que le bouton soit stable.
 * Si seul le headless shell est installé (« playwright install --only-shell »), le moteur s'en sert quand même.
 *
 * Un faux paquet playwright note les options de chaque lancement : l'essai ne dépend ni d'un navigateur ni de
 * l'état de l'écran.
 */
const racine = dossierDEssai('humalis-tests-web-lancement');
let dossier = racine;

// Un dossier par cas : require garde en cache le module chargé depuis un même chemin.
function fauxPlaywright(sansChromiumComplet: boolean): string {
  dossier = join(racine, sansChromiumComplet ? 'shell-seul' : 'complet');
  rmSync(dossier, { recursive: true, force: true });
  const pw = join(dossier, 'node_modules', 'playwright');
  mkdirSync(pw, { recursive: true });
  writeFileSync(join(dossier, 'package.json'), '{"name":"essai","private":true}\n');
  writeFileSync(join(pw, 'package.json'), '{"name":"playwright","main":"index.js"}\n');
  writeFileSync(join(pw, 'index.js'), `
const fs = require('node:fs');
const journal = ${JSON.stringify(join(dossier, 'lancements.json'))};
const noter = (o) => { const l = fs.existsSync(journal) ? JSON.parse(fs.readFileSync(journal, 'utf8')) : []; l.push(o ?? null); fs.writeFileSync(journal, JSON.stringify(l)); };
exports.chromium = {
  async launch(options) {
    noter(options);
    if (${sansChromiumComplet} && options && options.channel === 'chromium') throw new Error('Chromium distribution "chromium" is not found');
    return { async close() {} };
  },
};
`);
  return dossier;
}

const lancements = (): unknown[] => JSON.parse(readFileSync(join(dossier, 'lancements.json'), 'utf8'));

describe('humalis tester : lancement de Chromium', () => {
  afterAll(() => rmSync(racine, { recursive: true, force: true }));

  it('lance le Chromium complet sans fenêtre (channel « chromium »), pas le headless shell', async () => {
    const resultats = await executerDansChromium(fauxPlaywright(false), 'http://127.0.0.1:1', []);
    expect(resultats).toEqual([]);
    expect(lancements()).toEqual([{ channel: 'chromium' }]);
  });

  it('se rabat sur le headless shell quand il est seul installé', async () => {
    const resultats = await executerDansChromium(fauxPlaywright(true), 'http://127.0.0.1:1', []);
    expect(resultats).toEqual([]);
    expect(lancements()).toEqual([{ channel: 'chromium' }, null]);
  });
});
