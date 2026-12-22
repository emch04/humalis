import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { pageJouable } from './aide-page-web.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « quand la fenetre "Ajouter une clé" se ferme : » : après chaque fermeture de la fenêtre, quelle qu'en soit la façon (son bouton,
 * la croix, Échap, un toucher hors de la fenêtre, « cacher »). Sert à effacer de la page un jeton neuf montré une seule fois.
 */
const PAGE = (lignes: string[] = []) => programme('source "s" :', '>adresse "https://api.exemple.org"', '', 'page "cles" :', '>variable jeton = ""', '>variable liste = []', '>titre "Clés"', '>quand la page se charge :', '>>envoyer requete vers "cles" de la source "s" dans liste', '>bouton "Ajouter"', '>quand l\'utilisateur clique sur "Ajouter" :', '>>changer jeton par "abc"', '>>montrer "Ajouter une clé"',
  '>fenetre "Ajouter une clé" :', '>>texte "{jeton}"', '>>bouton "Fermer"', '>>quand l\'utilisateur clique sur "Fermer" :', '>>>cacher "Ajouter une clé"',
  '>quand la fenetre "Ajouter une clé" se ferme :', '>>changer jeton par ""', '>>afficher "Fermée"', ...lignes);
const app = (s: string) => compiler(s).application!;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' };

describe('quand la fenêtre se ferme — l’analyse', () => {
  it('passe', () => expect(erreurs(PAGE())).toEqual([]));
  it('une fenêtre qui n’existe pas : refusée avec la ligne', () => {
    expect(erreurs(programme('page "p" :', '>titre "P"', '>quand la fenetre "Absente" se ferme :', '>>afficher "x"')).join('\n')).toContain('aucune fenêtre « Absente » dans cette page');
  });
  it('mal écrite : une phrase qui dit comment l’écrire', () => {
    expect(compiler(programme('page "p" :', '>titre "P"', '>fenetre "F" :', '>>texte "x"', '>quand la fenetre "F" :', '>>afficher "x"')).diagnostics.map((d) => d.message).join('\n')).toContain('quand la fenetre "F" se ferme :');
  });
});

describe('le web : exécuté', () => {
  it('chaque passage d’ouverte à fermée appelle l’événement, une fois ; l’ouverture, jamais', async () => {
    const p = await pageJouable(PAGE(), () => ({ statut: 200 }), 'cles');
    const tour = () => new Promise((fin) => setTimeout(fin, 0));
    expect(await p.jouer('quandCliqueAjouter')).toEqual([]);
    await tour();
    expect(p.messages).toEqual([]);
    await p.jouer('quandCliqueFermer');
    await tour();
    expect(p.messages).toEqual([['info', 'Fermée']]);
    // Déjà fermée : rien.
    await p.jouer('quandCliqueFermer');
    await tour();
    expect(p.messages).toEqual([]);
    // Rouverte puis refermée : encore une fois.
    await p.jouer('quandCliqueAjouter');
    await p.jouer('quandCliqueFermer');
    await tour();
    expect(p.messages).toEqual([['info', 'Fermée']]);
  });
});

describe('le site statique', () => {
  it('la refuse avec la page, au lieu de l’ignorer', () => {
    expect(verifierPourLeStatique(app(PAGE())).map((d) => d.message)).toContain('la page « cles » utilise « quand la fenetre … se ferme », qui n\'est pas encore produit pour le site statique. Compile-la pour le web.');
  });
});

describe('Apple, Android et Windows', () => {
  it('Apple : un changement de l’état de la fenêtre, d’ouverte à fermée', () => {
    const swift = tout(genererProjetApple(app(PAGE()) as never, options).fichiers, /PageCles\.swift$/);
    expect(swift).toMatch(/\.onChange\(of: visibilite\["[^"]+"\] \?\? false\) \{ avant, apres in if avant && !apres && placeHumalis\?\.couverte != true \{ [^\n]*quandFermeFenetre/);
  });
  it('Android', () => {
    const kt = tout(genererProjetAndroid(app(PAGE()) as never, options).fichiers, /PageCles\.kt$/);
    expect(kt).toMatch(/LaunchedEffect\(ouverteFenetre\d+\) \{/);
    expect(kt).toContain('quandFermeFenetre');
  });
  it('Windows', () => {
    const cs = tout(genererProjetWindows(app(PAGE()) as never, options).fichiers, /PageCles\.cs$/);
    expect(cs).toMatch(/SurFermeture\("[^"]+", QuandFermeFenetre/);
  });
});
