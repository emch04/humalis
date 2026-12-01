import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { lireApiExterne } from '../src/cibles/serveur/api-externe.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { Machine } from '../src/machine/machine.js';
import { erreurs, programme } from './analyse/aide.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

// Sur le serveur : les fonctions sans nom, « transformer », « filtrer », « trier … avec », « cumuler », et une
// condition rendue comme une valeur.

const serveur = (tache: string[]) => programme(
  'serveur "mots" :',
  '>donnee mot :',
  '>>texte : texte',
  '>>rang : nombre',
  '>route "mots" :',
  '>>tout le monde peut lire mot',
  '>>seul admin peut modifier mot',
  '>tous les jours a 4 h :',
  ...tache.map((l) => '>>' + l),
  '',
  'page "accueil" :',
  '>titre "a"',
);

const TACHE = serveur([
  'calcul liste = trier (filtrer (transformer ["un", "deux", "trois", "quatre"] avec (m donne majuscules de m)) avec (m donne longueur de m est superieur a 2)) avec (m donne longueur de m) decroissant',
  'calcul total = cumuler [1, 2, 3] avec (somme et n donne somme + n) depuis 0',
  'pour chaque m dans liste :',
  '>creer mot avec texte = m et rang = total',
]);

describe('les fonctions sans nom sur le serveur', () => {
  it('une tâche transforme, filtre, trie et cumule (machine)', async () => {
    const machine = new Machine({ adresse: () => 'http://localhost:5173', lireApiExterne, journal: () => undefined });
    await machine.charger(TACHE);
    expect(machine.erreurs).toBe('');
    try {
      expect(await machine.serveur!.lancerTache(machine.serveur!.etat().taches[0])).toEqual({ ok: true });
      const lus = JSON.parse(String((await machine.traiter({ methode: 'GET', chemin: '/api/mots', requete: new URLSearchParams(), entetes: {} })).corps)) as { texte: string; rang: number }[];
      expect(lus.map((m) => m.texte)).toEqual(['QUATRE', 'TROIS', 'DEUX']);
      expect(lus.map((m) => m.rang)).toEqual([6, 6, 6]);
    } finally {
      machine.arreter();
    }
  });

  it('le serveur produit se construit (TypeScript)', () => {
    const { application, diagnostics } = compiler(TACHE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const dossier = dossierDEssai('humalis-serveur-fonctions');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    const fichiers = genererProjetServeur(application!.serveurs[0], { nom: 'mots', source: 'mots.humalis' });
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    expect(fichiers.get('src/serveur.ts')).toContain('transformerHumalis(["un", "deux", "trois", "quatre"], ((json_1: any) => operationTexteHumalis("majuscules", json_1)))');
    installerSiBesoin(dossier);
    expect(() => execFileSync('npx', ['tsc', '--noEmit'], { cwd: dossier, stdio: 'pipe' })).not.toThrow();
  }, 240_000);

  it('une fonction passée par son nom n’existe pas sur le serveur : on l’écrit sur place', () => {
    expect(erreurs(serveur(['calcul liste = transformer [1] avec double'])).join('\n')).toContain('sur le serveur, la fonction s\'écrit sur place');
  });
});
