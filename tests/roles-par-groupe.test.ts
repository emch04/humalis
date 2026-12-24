import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';

/** « roles … dans chaque boutique selon membre » : ce que le compilateur refuse, plutôt que d'ouvrir un droit partout. */
const BASE = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique :
        nom : texte
    donnee membre par boutique :
        compte : texte
        role : texte
    donnee commande par boutique :
        total : nombre
    donnee avis :
        texte : texte
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
    route "membres" :
        seul gerant peut modifier membre
    route "commandes" :
        ses membres peuvent lire commande
`;
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
const avec = (de: string, par: string) => { expect(BASE).toContain(de); return erreurs(BASE.replace(de, par)); };

describe('un rôle dans chaque groupe : la phrase', () => {
  it('se compile, et « ses membres » vaut pour chaque rôle', () => {
    expect(erreurs(BASE)).toEqual([]);
    const serveur = compiler(BASE).application!.serveurs[0]!;
    expect(serveur.rolesDans).toEqual({ groupe: 'boutique', selon: 'membre' });
    expect(serveur.routes.find((r) => r.adresse === 'commandes')!.droits.lire).toBe('role:gerant,vendeur');
    expect(serveur.donnees.map((d) => [d.nom, d.membres])).toEqual([['boutique', 'groupe'], ['membre', 'fiche'], ['commande', 'fiche'], ['avis', undefined]]);
  });

  it('la donnée des membres garde le compte et le rôle, par boutique', () => {
    expect(avec(' selon membre', '')[0]).toContain('selon membre');
    expect(avec('selon membre', 'selon equipier')[0]).toContain('« equipier » n\'existe pas');
    expect(avec('donnee membre par boutique', 'donnee membre')[0]).toContain('donnee membre par boutique');
    expect(avec('        role : texte\n', '        role : nombre\n')[0]).toContain('« role : texte »');
  });

  it('un rôle ne vaut que pour ce qui appartient au groupe, et ce qui appartient au groupe demande un rôle', () => {
    expect(avec('    route "commandes" :', '    route "avis" :\n        seul gerant peut lire avis\n    route "commandes" :')[0]).toContain('n\'est pas rangée par boutique');
    expect(avec('ses membres peuvent lire commande', 'connecte peut lire commande')[0]).toContain('ses membres peuvent');
    expect(avec('ses membres peuvent lire commande', 'tout le monde peut lire commande')[0]).toContain('l\'ouvrirait à toutes');
    expect(avec('connecte peut creer boutique', 'connecte peut lire et creer boutique')[0]).toContain('appartient à une boutique');
    expect(avec('    route "commandes" :', '    quand on recoit GET "/etat" :\n        seul gerant peut l\'appeler\n        repondre 204\n    route "commandes" :')[0]).toContain('l\'adresse doit dire laquelle');
  });

  it('une page ne lit pas un rôle par groupe', () => {
    expect(erreurs(`${BASE}\npage "a" reservee a gerant sinon vers "b" :\n    titre "A"\n\npage "b" :\n    titre "B"\n`)[0]).toContain('la page ne sait pas laquelle');
  });
});
