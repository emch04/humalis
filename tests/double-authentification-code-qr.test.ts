import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme } from './analyse/aide.js';

/**
 * « Scanne ce code dans ton application d'authentification » : le code QR se dessine avec un fichier que la fenêtre charge à
 * l'ouverture. Vers une API existante, il manquait dans le site : la fenêtre s'ouvrait sans aucun code.
 */
const PAGE = ['page "accueil" reservee a connecte sinon vers "entree" :', '>titre "Sécurité"', '>bouton "Activer"', '>quand l\'utilisateur clique sur "Activer" :', '>>activer double authentification', '', 'page "entree" :', '>titre "Entrée"', '>champ email "Adresse"', '>champ mot de passe "Mot de passe"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>se connecter avec champ "Adresse" et champ "Mot de passe"'];
const produit = (...debut: string[]) => {
  const r = compiler(programme(...debut, '', ...PAGE));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' });
};

describe('le code QR de la double authentification', () => {
  it.each([
    ['une API existante', ['source "s" :', '>adresse "https://api.exemple.fr"', '>session astratra']],
    ['le serveur du programme', ['serveur "s" :', '>double authentification']],
  ])('%s : le fichier qui le dessine est dans le site', (_nom, debut) => {
    const fichiers = produit(...debut);
    const appeles = [...String(fichiers.get('src/humalis/compte-securise.js')).matchAll(/src = '\/(humalis\/[^']+)'/g)].map((m) => `public/${m[1]}`);
    expect(appeles).toContain('public/humalis/qrcode.js');
    for (const fichier of appeles) expect(fichiers.has(fichier), fichier).toBe(true);
  });
});
