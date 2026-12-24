import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';

/** « modifier » ouvre aussi la création et la suppression ; « personne ne peut … » ferme ce qui ne doit pas l'être. */
const programme = (regles: string[]) => `serveur "s" :\n    donnee boutique :\n        nom : texte\n    route "boutiques" :\n${regles.map((r) => `        ${r}\n`).join('')}`;
const lire = (regles: string[]) => compiler(programme(regles));
const erreurs = (regles: string[]) => lire(regles).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('« personne ne peut supprimer boutique »', () => {
  it('ferme la suppression, et rien d’autre', () => {
    const ouvert = lire(['seul admin peut modifier boutique']).application!.serveurs[0]!, ferme = lire(['seul admin peut modifier boutique', 'personne ne peut supprimer boutique']).application!.serveurs[0]!;
    expect(ouvert.routes[0]!.droits).toMatchObject({ creer: 'admin', modifier: 'admin', supprimer: 'admin' });
    expect(ferme.routes[0]!.droits).toMatchObject({ creer: 'admin', modifier: 'admin', supprimer: null });
    const code = (s: typeof ouvert) => genererProjetServeur(s, { nom: 's', source: 's.humalis' }).get('src/serveur.ts')!;
    expect(code(ouvert)).toMatch(/\.delete\('\/:id', \.\.\.acces\.seulAdmin/);
    expect(code(ferme)).toMatch(/\.delete\('\/:id', refuse,/);
  });

  it('ferme plusieurs actions d’un coup, et aussi celles qu’une règle avec « si » ouvrirait', () => {
    expect(lire(['seul admin peut modifier boutique', 'personne ne peut creer et supprimer boutique']).application!.serveurs[0]!.routes[0]!.droits).toMatchObject({ creer: null, modifier: 'admin', supprimer: null });
    const avecSi = lire(['connecte peut lire boutique', 'connecte peut modifier boutique si boutique.nom est utilisateur.email', 'personne ne peut supprimer boutique']);
    expect(avecSi.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(avecSi.application!.serveurs[0]!.routes[0]!.conditions?.supprimer ?? []).toEqual([]);
  });

  it('refuse une contradiction, une autre donnée, et une action inconnue', () => {
    expect(erreurs(['seul admin peut supprimer boutique', 'personne ne peut supprimer boutique'])[0]).toContain('contredit la règle de la ligne 5');
    expect(erreurs(['seul admin peut modifier boutique', 'personne ne peut supprimer livre'])[0]).toContain('cette route sert « boutique »');
    expect(erreurs(['seul admin peut modifier boutique', 'personne ne peut effacer boutique'])[0]).toContain('n\'est pas une action');
  });
});
