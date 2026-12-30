import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

// « direction: rtl », « writing-mode: vertical-rl », « columns » : lus du CSS, et compilés pour de vrai. Leur place à l'écran est
// comparée à Chromium par les essais « …-dessin-placer ».
const CSS = '.a{direction:rtl;margin-inline-start:9px;border-start-start-radius:4px} .b{writing-mode:vertical-rl} .c{columns:3 120px} .d{text-align:end} .e{direction:ltr} .n{counter-increment:rang} .n p::before{content:counter(rang) ". "}';
const bloc = (classe: string, ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes: [classe], corps, ligne: 1 }) as unknown as NoeudVue;

describe('le sens de l’écriture et les colonnes', () => {
  const style = (vue: NoeudVue, vise: NoeudVue) => {
    const exact = new CssExact([{ css: CSS }], new Set()), code = exact.resoudreVariantes([vue], { largeur: 800, hauteur: 600 }, 'macos').de(vise)!.code;
    return JSON.parse(exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json);
  };
  it('de droite à gauche : le début est à droite, et ce que la boîte contient en hérite', () => {
    const dedans = bloc('x'), fin = bloc('d'), retour = bloc('e'), a = bloc('a', dedans, fin, retour);
    expect(style(a, a)).toMatchObject({ dr: true, ta: 'e', ma: [{ p: 0 }, { p: 9 }, { p: 0 }, { p: 0 }], ar: [0, 4, 0, 0] });
    expect(style(a, dedans)).toMatchObject({ dr: true, ta: 'e' });
    expect(style(a, fin)).toMatchObject({ dr: true, ta: 's' });
    expect(style(a, retour).dr).toBeUndefined();
  });
  it('texte debout, colonnes de journal', () => {
    const b = bloc('b'), c = bloc('c');
    expect(style(b, b).ev).toBe(1);
    expect(style(c, c)).toMatchObject({ cn: 3, cw: 120, gc: 16 });
  });

  const PAGE = 'utiliser style "./a.css"\n\npage "accueil" dessinee pour 800 par 600 :\n    bloc avec style "a" :\n        texte "مرحبا"\n    bloc avec style "b" :\n        texte "Mathématiques"\n    bloc avec style "c" :\n        texte "Un"\n        texte "Deux"\n    bloc avec style "n" :\n        texte "Le premier"\n    pour chaque x dans ["un", "deux"] :\n        bloc avec style "n" :\n            texte "{x}"\n';
  const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./a.css', CSS]]) };
  it('« counter(rang) » : un nombre écrit d’avance, ou le rang de la ligne après ce qui précède la liste', () => {
    const pages = [genererProjetApple(compiler(PAGE).application!, options), genererProjetAndroid(compiler(PAGE).application!, options), genererProjetWindows(compiler(PAGE).application!, options)].map((p) => [...p.fichiers].filter(([n, t]) => /\/?(Dessin|StylesDessines|PageAccueil|TextesDesStyles\w*)\.(swift|kt|cs)$/.test(n) && typeof t === 'string').map(([, t]) => t).join('\n'));
    for (const p of pages) { expect(p).toMatch(/numeroHumalis\((?!_|s: |StyleDessine s)/); expect(p).toMatch(/\\?"ct\\?":\\?"1\. \\?"/); expect(p).toMatch(/\\?"nu\\?":1/); }
  });
  it.skipIf(!avecSwift)('Apple compile', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-sens-'));
    try {
      const sources = [...genererProjetApple(compiler(PAGE).application!, options).fichiers].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t as string); return f; });
      const c = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
  it.skipIf(manqueCompose() !== null)('Android compile', () => {
    expect(compilerCompose(genererProjetAndroid(compiler(PAGE).application!, options).fichiers)).toEqual([]);
  }, 400_000);
});
