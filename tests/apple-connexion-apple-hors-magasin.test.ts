import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Apple refuse « Se connecter avec Apple » à une application Mac distribuée hors de l'App Store (Developer ID) : avec ce droit, elle ne
 * se signe pas. Une application Mac qui cherche ses mises à jour sur un site est distribuée hors du magasin.
 */
const droits = (tete: string[], options: object) => {
  const r = compiler(programme(...tete, 'serveur "carnet" :', '>connexion apple', '>donnee note :', '>>nom : texte', '>route "notes" :', '>>seul admin peut lire note', '', 'page "accueil" :', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>se connecter avec apple'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', equipe: 'ABCDE12345', ...options } as never);
  return { mac: String([...fichiers].find(([c]) => c.endsWith('-mac.entitlements'))?.[1] ?? ''), ios: String([...fichiers].find(([c]) => /Essai\/Essai\.entitlements$/.test(c))![1]) };
};

describe('« se connecter avec apple », sur Mac', () => {
  it('hors du magasin, l’application Mac ne demande pas ce droit ; l’iPhone le garde', () => {
    const { mac, ios } = droits(['mises a jour depuis "https://exemple.fr/versions/"', ''], { cleMisesAJour: `${'A'.repeat(43)}=` });
    expect(mac).toContain('app-sandbox');
    expect(mac).not.toContain('applesignin');
    expect(ios).toContain('applesignin');
  });
});
