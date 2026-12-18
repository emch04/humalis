import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « se connecter avec apple » attend la fenêtre d'Apple : la fonction qui l'appelle est asynchrone, comme pour Google.
 * Avant, « function quandCliqueApple() { … await utilisateur.seConnecterAvecApple(…) } » : Vite refusait le site.
 */
const SOURCE = ['source "centrale" :', '>adresse "https://api.exemple.org"', '>session astratra', ''];
const SERVEUR = ['serveur "s" :', '>connexion apple', '>donnee n :', '>>t : texte', '>route "n" :', '>>connecte peut lire n', ''];
const PAGE = (avant: string[], lignes: string[]) => programme(...avant,
  'page "connexion" :', '>titre "Connexion"', '>champ "Code"', '>bouton "Apple"', '>quand l\'utilisateur clique sur "Apple" :', ...lignes.map((l) => `>>${l}`),
  'page "accueil" :', '>titre "Accueil"');

const CAS: [string, string][] = [
  ['par une source, avec un code', PAGE(SOURCE, ['se connecter avec apple par "auth/externe" de la source "centrale" avec code champ "Code"', 'continuer vers "accueil"'])],
  ['par une source, dans « essayer »', PAGE(SOURCE, ['essayer :', '>se connecter avec apple par "auth/externe" de la source "centrale" avec code champ "Code"', 'si erreur :', '>afficher erreur raison'])],
  ['par le serveur du projet', PAGE(SERVEUR, ['se connecter avec apple', 'continuer vers "accueil"'])],
  ['par le serveur du projet, dans « essayer »', PAGE(SERVEUR, ['essayer :', '>se connecter avec apple', 'si erreur :', '>afficher erreur raison'])],
];

describe('se connecter avec apple : la page web est du JavaScript valide', () => {
  for (const [nom, source] of CAS) {
    it(nom, () => {
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const page = String(genererProjetMoteur(r.application!, { nom: 'e', adresse: 'http://localhost', source: 'a' }).get('src/couches/connexion.js'));
      expect(page).toContain('await utilisateur.seConnecterAvecApple(');
      const d = mkdtempSync(join(tmpdir(), 'humalis-apple-'));
      try {
        writeFileSync(join(d, 'connexion.mjs'), page);
        const verifie = spawnSync(process.execPath, ['--check', join(d, 'connexion.mjs')], { encoding: 'utf8' });
        expect(verifie.stderr).toBe('');
        expect(verifie.status).toBe(0);
      } finally {
        rmSync(d, { recursive: true, force: true });
      }
    });
  }
});
