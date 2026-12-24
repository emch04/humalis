import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';

/**
 * « donnee commande dans la table "orders" » : une donnée rangée dans une table qui existe déjà. La phrase, ses
 * erreurs et ce qu'elle donne au serveur. Le serveur produit, contre un vrai PostgreSQL, est essayé dans
 * tables-existantes-postgres.test.ts.
 */
const COMMERCE = `serveur "commerce" :
    roles gerant
    donnee boutique dans la table "shops" :
        nom : texte dans la colonne "name"
        creeLe : date dans la colonne "created_at" au depart maintenant
    donnee commande par boutique dans la table "public.orders" :
        identifiant dans la colonne "order_id"
        boutique : boutique dans la colonne "shop_id"
        total : nombre
    route "boutiques" :
        seul gerant peut lire boutique
    route "commandes" :
        seul gerant peut lire commande
        seul gerant peut creer commande
`;

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => ({ message: d.message, ligne: d.ligne }));

/** Le programme COMMERCE, avec une ligne remplacée : la faute est à cette ligne. */
const avec = (avant: string, apres: string) => {
  if (!COMMERCE.includes(avant)) throw new Error(`COMMERCE n'a pas « ${avant} »`);
  return COMMERCE.replace(avant, apres);
};
const ligneDe = (source: string, morceau: string) => source.split('\n').findIndex((l) => l.includes(morceau)) + 1;

describe('« dans la table », « dans la colonne », « identifiant dans la colonne »', () => {
  it('la phrase du plan se compile, et le serveur sait où chaque champ est rangé', () => {
    const { application, diagnostics } = compiler(COMMERCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const [boutique, commande] = application!.serveurs[0]!.donnees;
    expect(boutique!.table).toEqual({ nom: 'shops', ligne: 3 });
    expect(boutique!.champs.map((c) => [c.nom, c.colonne, c.ligne])).toEqual([
      ['nom', 'name', 4],
      ['creeLe', 'created_at', 5],
    ]);
    expect(boutique!.champs[1]!.regle).toEqual({ genre: 'depart', valeur: { genre: 'maintenant' } });
    expect(commande!.table).toEqual({ nom: 'public.orders', identifiant: 'order_id', ligne: 6 });
    // « par boutique » et le champ « boutique » écrit à la main ne font qu'un : le groupe, rangé dans « shop_id ».
    expect(commande!.champs.map((c) => [c.nom, c.colonne, c.regle?.genre])).toEqual([
      ['boutique', 'shop_id', 'groupe'],
      ['total', undefined, undefined],
    ]);
  });

  it('une donnée ordinaire ne change pas : ni table, ni colonne', () => {
    const { application } = compiler(`serveur "s" :\n    donnee produit :\n        nom : texte\n    route "produits" :\n        tout le monde peut lire produit\n`);
    const [produit] = application!.serveurs[0]!.donnees;
    expect(produit).not.toHaveProperty('table');
    expect(produit!.champs[0]).not.toHaveProperty('colonne');
    expect(produit!.champs[0]).not.toHaveProperty('ligne');
  });

  it('« au depart maintenant » vaut pour une date, dans une donnée ordinaire aussi', () => {
    const ordinaire = `serveur "s" :\n    donnee note :\n        le : date au depart maintenant\n    route "notes" :\n        tout le monde peut lire note\n`;
    expect(erreurs(ordinaire)).toEqual([]);
    expect(erreurs(ordinaire.replace('le : date', 'le : texte'))).toEqual([{ message: expect.stringContaining('« au depart » ne convient pas à son type'), ligne: 3 }]);
  });

  it('« dans la colonne » sans « dans la table » : erreur claire, à sa ligne', () => {
    const source = `serveur "s" :\n    donnee produit :\n        nom : texte dans la colonne "name"\n    route "produits" :\n        tout le monde peut lire produit\n`;
    expect(erreurs(source)).toEqual([{ message: expect.stringContaining('donnee produit dans la table'), ligne: 3 }]);
  });

  it('« identifiant dans la colonne » sans « dans la table » : erreur claire, à sa ligne', () => {
    const source = `serveur "s" :\n    donnee produit :\n        identifiant dans la colonne "uid"\n        nom : texte\n    route "produits" :\n        tout le monde peut lire produit\n`;
    expect(erreurs(source)).toEqual([{ message: expect.stringContaining('dans la table'), ligne: 3 }]);
  });

  it('un nom de table ou de colonne piégé est refusé à la compilation, à sa ligne', () => {
    for (const [avant, apres, morceau] of [
      ['"shops"', '"shops; DROP TABLE x"', 'DROP'],
      ['"shops"', '"a.b.c"', 'a.b.c'],
      ['"shops"', '""', 'boutique dans la table'],
      ['"name"', '"name\\" OR 1=1"', 'OR 1=1'],
      ['"order_id"', '"order id"', 'order id'],
    ] as const) {
      const source = avec(avant, apres);
      const trouvees = erreurs(source);
      expect(trouvees.length, apres).toBeGreaterThan(0);
      expect(trouvees[0]!.ligne, apres).toBe(ligneDe(source, morceau));
    }
  });

  it('deux champs dans la même colonne, ou un champ dans la colonne de l’identifiant : refusé', () => {
    const double = avec('total : nombre', 'total : nombre dans la colonne "shop_id"');
    expect(erreurs(double)).toEqual([{ message: expect.stringContaining('« shop_id »'), ligne: ligneDe(double, 'total : nombre') }]);
    const surId = avec('total : nombre', 'total : nombre dans la colonne "order_id"');
    expect(erreurs(surId)).toEqual([{ message: expect.stringContaining('« order_id »'), ligne: ligneDe(surId, 'total : nombre') }]);
  });

  it('ce qu’une table existante ne peut pas recevoir est refusé, avec sa ligne', () => {
    for (const [avant, apres] of [
      ['total : nombre', 'total : liste de nombre'],
      ['total : nombre', 'total : nombre unique'],
      ['total : nombre', 'total : nombre en secret'],
      ['total : nombre', 'total : nombre (avant "prix")'],
      ['total : nombre', 'total : fichier accepte pdf avec maximum 2 Mo'],
      ['total : nombre', 'total : nombre\n        index sur total'],
    ] as const) {
      const source = avec(avant, apres);
      const trouvees = erreurs(source);
      expect(trouvees.length, apres).toBe(1);
      expect(trouvees[0]!.ligne, apres).toBeGreaterThanOrEqual(ligneDe(source, 'total :'));
    }
  });

  it('un type qui n’est ni un type ni une donnée du serveur : refusé à sa ligne', () => {
    const source = avec('boutique : boutique dans', 'boutique : magasin dans');
    expect(erreurs(source)).toEqual([{ message: expect.stringContaining('« magasin »'), ligne: ligneDe(source, 'magasin') }]);
  });

  it('« donnees de depart » ne remplit jamais une table existante', () => {
    const source = COMMERCE + `    donnees de depart pour boutique :\n        nom "Kin"\n`;
    expect(erreurs(source)).toEqual([{ message: expect.stringContaining('existe déjà'), ligne: ligneDe(source, 'donnees de depart') }]);
  });

  it('« dans la table » deux fois, ou deux identifiants : refusé', () => {
    const deux = avec('        identifiant dans la colonne "order_id"\n', '        identifiant dans la colonne "order_id"\n        identifiant dans la colonne "uid"\n');
    expect(erreurs(deux)).toEqual([{ message: expect.stringContaining('déjà'), ligne: ligneDe(deux, '"uid"') }]);
  });
});
