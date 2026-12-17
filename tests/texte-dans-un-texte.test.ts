import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';
import { lancer } from './methodes-roles/aide.js';

/** « "{p.nom}, {libelle("{p.etat}", idiome)}" » : le compilateur s'arrêtait avec une pile JavaScript, sans fichier ni ligne. */
const FONCTIONS = ['fonction libelle avec etat (texte) et idiome (texte) rend texte :', '>rendre "<{etat}-{idiome}>"', ''];
const refus = (...lignes: string[]) => compiler(programme(...lignes)).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

describe('un texte dans les accolades d’un texte', () => {
  const CAS: [string, string][] = [
    ['"{k}, {libelle("{k}", "fr")}"', 'x, <x-fr>'], ['"{libelle("{k}{k}", "{k}")}!"', '<xx-x>!'], ['"{libelle("{libelle("{k}", "a")}", "b")}"', '<<x-a>-b>'],
    ['"a {libelle("sans trou", "fr")} b"', 'a <sans trou-fr> b'], ['"{libelle("}", "fr")}"', ''],
  ];
  it('donne le bon texte, lancé avec Node', () => {
    const bons = CAS.filter(([, attendu]) => attendu !== '');
    const r = lancer(programme(...FONCTIONS, 'programme :', '>variable k = "x"', ...bons.map(([t]) => `>afficher ${t}`)), process.env);
    expect(r.sortie.trim().split('\n')).toEqual(bons.map(([, attendu]) => attendu));
  });
  it('dans une fonction, une page et un composant, sur chaque cible', () => {
    const source = programme(...FONCTIONS, 'fonction titre_de avec nom (texte) et idiome (texte) rend texte :', '>rendre "{nom}, {libelle("{nom}", idiome)}"', '', 'composant "Bulle" :', '>parametre t', '>texte "{libelle("{t}", "fr")}"', '', 'page "accueil" :', '>variable k = "x"', '>titre "T"', '>texte "{k} {libelle("{k}", "fr")}"', '>texte titre_de(k, "fr")', '>Bulle avec t k');
    expect(refus(source)).toEqual([]);
    const a = compiler(source).application! as never, options = { nom: 'Essai', source: 'a.humalis' } as never;
    const tout = (f: Map<string, unknown>) => [...f].filter(([n, v]) => typeof v === 'string' && /accueil|onctions|omposant|Bulle/i.test(n)).map(([, v]) => v).join('\n');
    expect(tout(genererProjetMoteur(a, options))).toContain("libelle(`${nom}`, idiome)");
    for (const f of [genererProjetApple(a, options).fichiers, genererProjetAndroid(a, options).fichiers, genererProjetWindows(a, options).fichiers]) expect(tout(f)).not.toMatch(/\{nom\}"|\{k\}"/);
  });
  it('mal fermé : une erreur normale, à la ligne du programme', () => {
    for (const texte of ['"{libelle("{k}, "fr")}"', '"{libelle("{k}", "fr)}"', '"{libelle("{k", "fr")}"']) {
      const e = refus(...FONCTIONS, 'page "accueil" :', '>variable k = "x"', '>titre "T"', `>texte ${texte}`);
      expect(e.length, texte).toBeGreaterThan(0);
      expect(e[0], texte).toMatch(/^7 : /);
    }
    expect(refus(...FONCTIONS, 'source "s" :', '>adresse "https://a.b"', '', 'page "accueil" :', '>titre "T"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>supprimer 3 de "x/{libelle("a)}" de la source "s"')[0]).toMatch(/^11 : /);
  });
  it('la commande dit le fichier et la ligne, sans pile', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-texte-'));
    try {
      writeFileSync(join(dossier, 'p.humalis'), programme(...FONCTIONS, 'fonction t avec k (texte) rend texte :', '>rendre "{libelle("{k}", "fr)}"', '', 'page "accueil" :', '>titre "T"'));
      const r = spawnSync('npx', ['-y', 'tsx', 'src/cli.ts', 'compile', join(dossier, 'p.humalis'), '--cible', 'web', '--sortie', join(dossier, 'x')], { encoding: 'utf8' });
      expect(r.status).not.toBe(0);
      expect(r.stdout + r.stderr).toMatch(/Erreur, ligne 5 : /);
      expect(r.stdout + r.stderr).not.toMatch(/\bat \w+.*\.ts:\d+/);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 60_000);
});
