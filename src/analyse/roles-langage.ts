/**
 * Les rôles (plan du 1er décembre 2026) : « role affichable : » liste des fonctions ; « type compte qui respecte
 * affichable » promet de les écrire. Déplié au début de l'analyse, une fois les fichiers du projet réunis :
 *
 * - chaque type qui respecte un rôle est vérifié, fonction par fonction (même nom, mêmes types reçus, même type rendu) ;
 * - un rôle devient un type à plusieurs formes caché : une forme par type qui le respecte, dont le seul champ porte le
 *   nom du type et contient la fiche entière (« {"forme": "compte", "compte": {…}} ») ; les cibles savent déjà le
 *   traduire ;
 * - chaque fonction d'un rôle devient une fonction d'aiguillage, « affichable__description », qui fait « selon » sur la
 *   forme et appelle la méthode du bon type. Elle est notée comme une méthode du rôle : l'appel « chose.description() »
 *   passe par le même chemin que celui d'une méthode (voir resoudreMethode dans analyse.ts).
 *
 * Le nom du rôle (« liste de affichables », « (affichable) ») se lit ensuite comme celui d'un type déclaré.
 */
import type { DeclarationRole, DeclarationType, DefinitionFonction, Expression, InfoMethode, Instruction, Programme, TypeAnnote } from '../parser/ast.js';
import { nomDeCetteFiche, nomDeMethode } from '../parser/methodes.js';
import type { Diagnostic } from './erreurs.js';
import { proposerNom } from './suggestions.js';
import { simplifier } from './elements.js';

/** Un type écrit, lisible dans un message (« nombre », « liste de comptes »). */
function ecrire(annote: TypeAnnote | undefined): string {
  if (!annote) return 'aucun type';
  if (annote.genre === 'liste' || annote.genre === 'ensemble') return `${annote.genre} de ${ecrire(annote.de)}`;
  if (annote.genre === 'nomme') return annote.nom;
  if (annote.genre === 'sorte') return annote.nom;
  return annote.genre;
}

/** Deux types écrits identiques (« comptes » et « compte » désignent le même type déclaré). */
function memesTypes(a: TypeAnnote | undefined, b: TypeAnnote | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.genre !== b.genre || Boolean(a.ouRien) !== Boolean(b.ouRien)) return false;
  if ((a.genre === 'liste' || a.genre === 'ensemble') && (b.genre === 'liste' || b.genre === 'ensemble')) return memesTypes(a.de, b.de);
  if (a.genre === 'nomme' && b.genre === 'nomme') return simplifier(a.nom).replace(/[sx]$/, '') === simplifier(b.nom).replace(/[sx]$/, '');
  if (a.genre === 'sorte' && b.genre === 'sorte') return a.nom === b.nom;
  return true;
}

const reference = (nom: string, ligne: number): Expression => ({ type: 'Reference', nom, ligne });
const lu = (objet: Expression, champ: string, ligne: number): Expression => ({ type: 'AccesChamp', objet, champ, ligne });
const emballer = (role: string, nomType: string, valeur: Expression, ligne: number): Expression => ({ type: 'EmballageRole', role, nomType, valeur, ligne });

/**
 * Vérifie les rôles, ajoute leurs types cachés et leurs fonctions d'aiguillage. Une seule fois par programme : une
 * seconde analyse du même arbre (l'éditeur) n'ajoute rien.
 */
export function deplierRoles(programme: Programme): Diagnostic[] {
  const marque = programme as Programme & { rolesDeplies?: true };
  if (marque.rolesDeplies) return [];
  marque.rolesDeplies = true;
  const roles = programme.roles ?? [];
  const types = programme.typesDeclares ?? [];
  const diagnostics: Diagnostic[] = [];
  const erreur = (message: string, ligne: number) => diagnostics.push({ gravite: 'erreur', message, ligne });
  if (roles.length === 0 && !types.some((t) => t.respecte?.length)) return diagnostics;

  const parNom = new Map<string, DeclarationRole>();
  for (const role of roles) {
    const deja = parNom.get(role.nom);
    if (deja) erreur(`le rôle « ${role.nom} » est déjà déclaré (ligne ${deja.ligne}).`, role.ligne);
    else parNom.set(role.nom, role);
  }

  // Le respect de chaque rôle promis.
  const respectants = new Map<string, DeclarationType[]>([...parNom.keys()].map((nom) => [nom, []]));
  for (const type of types) {
    for (const promis of type.respecte ?? []) {
      const role = parNom.get(promis.nom);
      if (!role) {
        erreur(`le rôle « ${promis.nom} » n'existe pas : déclarez-le en haut du fichier (role ${promis.nom} : puis ses fonctions, décalées).${proposerNom(promis.nom, [...parNom.keys()])}`, promis.ligne);
        continue;
      }
      if (type.formes?.length) {
        erreur(`« ${type.nom} » a plusieurs formes : un type à plusieurs formes ne respecte pas encore de rôle.`, promis.ligne);
        continue;
      }
      if (type.champs.some((c) => simplifier(c.nom) === 'forme')) {
        erreur(`le champ « forme » est réservé : « ${type.nom} » respecte un rôle, et sur une valeur de ce rôle « .forme » donne le nom du type. Donnez un autre nom à ce champ.`, type.champs.find((c) => simplifier(c.nom) === 'forme')!.ligne);
        continue;
      }
      let respecte = true;
      for (const voulue of role.fonctions) {
        const info = programme.methodes?.get(type.nom)?.get(voulue.nom);
        if (!info) {
          erreur(`le type « ${type.nom} » respecte « ${role.nom} » : il lui manque la fonction « ${voulue.nom} » (fonction ${voulue.nom}${voulue.parametres.length ? ` avec ${voulue.parametres.map((p) => `${p.nom} (${ecrire(p.type)})`).join(' et ')}` : ''}${voulue.retour ? ` rend ${ecrire(voulue.retour)}` : ''} :).`, type.ligne);
          respecte = false;
          continue;
        }
        const ecrite = info.definition;
        if (ecrite.parametres.length !== voulue.parametres.length || ecrite.parametres.some((p, i) => !memesTypes(p.type, voulue.parametres[i]!.type))) {
          const decrire = (ps: DefinitionFonction['parametres']) => (ps.length ? ps.map((p) => `${p.nom} (${ecrire(p.type)})`).join(' et ') : 'aucune valeur');
          erreur(`« ${voulue.nom} » de « ${type.nom} » reçoit ${decrire(ecrite.parametres)}, mais le rôle « ${role.nom} » la veut avec ${decrire(voulue.parametres)}.`, ecrite.ligne);
          respecte = false;
          continue;
        }
        if (voulue.retour ? !memesTypes(ecrite.retour, voulue.retour) : info.rendValeur) {
          erreur(`« ${voulue.nom} » de « ${type.nom} » ${ecrite.retour ? `rend ${ecrire(ecrite.retour)}` : info.rendValeur ? 'rend une valeur' : 'ne rend rien'}, mais le rôle « ${role.nom} » la veut avec ${voulue.retour ? `rend ${ecrire(voulue.retour)}` : 'aucune valeur rendue'}.`, ecrite.ligne);
          respecte = false;
        }
      }
      if (respecte) respectants.get(role.nom)!.push(type);
    }
  }

  // Le type caché de chaque rôle, et ses fonctions d'aiguillage.
  const methodes = programme.methodes ?? new Map<string, Map<string, InfoMethode>>();
  for (const role of parNom.values()) {
    const ligne = role.ligne;
    const lesTypes = respectants.get(role.nom)!;
    programme.typesDeclares = [
      ...(programme.typesDeclares ?? []),
      {
        type: 'DeclarationType',
        nom: role.nom,
        role: true,
        ...(role.interne ? { interne: true as const } : {}),
        champs: [],
        formes: lesTypes.map((t) => ({ nom: t.nom, champs: [{ nom: t.nom, type: { genre: 'nomme', nom: t.nom, ligne }, ligne }], ligne })),
        ligne,
      },
    ];
    const duRole = new Map<string, InfoMethode>();
    for (const voulue of role.fonctions) {
      const infos = lesTypes.map((t) => ({ type: t.nom, info: methodes.get(t.nom)!.get(voulue.nom)! }));
      const change = infos.some((x) => x.info.change);
      const rendValeur = voulue.retour !== undefined;
      const fiche = nomDeCetteFiche(role.nom);
      const valeursRecues = voulue.parametres.map((p) => reference(p.nom, ligne));
      const cas = infos.map(({ type, info }) => {
        const appel: Expression = { type: 'Appel', nom: info.fonction, arguments: [lu(reference(fiche, ligne), type, ligne), ...valeursRecues], ligne };
        let corps: Instruction[];
        if (!change) corps = [{ type: 'Rendre', valeur: appel, ligne }];
        else if (!rendValeur) corps = [{ type: 'Rendre', valeur: emballer(role.nom, type, appel, ligne), ligne }];
        else if (info.change) {
          const resultat = `${nomDeMethode(role.nom, voulue.nom)}_${type}`;
          corps = [
            { type: 'Variable', nom: resultat, valeur: appel, ligne },
            { type: 'Rendre', valeur: { type: 'Fiche', champs: [{ nom: 'fiche', valeur: emballer(role.nom, type, lu(reference(resultat, ligne), 'fiche', ligne), ligne), ligne }, { nom: 'valeur', valeur: lu(reference(resultat, ligne), 'valeur', ligne), ligne }], ligne }, ligne },
          ];
        } else corps = [{ type: 'Rendre', valeur: { type: 'Fiche', champs: [{ nom: 'fiche', valeur: reference(fiche, ligne), ligne }, { nom: 'valeur', valeur: appel, ligne }], ligne }, ligne }];
        return { valeurs: [reference(type, ligne)], corps, ligne };
      });
      // Une valeur venue d'ailleurs (un JSON écrit à la main) dont la forme n'est aucun des types : on le dit.
      const inconnue: Instruction = { type: 'Refus', message: { type: 'Chaine', parties: [{ type: 'texte', valeur: `on ne sait pas quel type est cette valeur de « ${role.nom} »` }], ligne }, ligne } as unknown as Instruction;
      const definition: DefinitionFonction = {
        type: 'Fonction',
        nom: nomDeMethode(role.nom, voulue.nom),
        ...(role.interne ? { interne: true as const } : {}),
        parametres: [{ nom: fiche, type: { genre: 'nomme', nom: role.nom, ligne }, ligne }, ...voulue.parametres],
        ...(!change && voulue.retour ? { retour: voulue.retour } : change && !rendValeur ? { retour: { genre: 'nomme' as const, nom: role.nom, ligne } } : {}),
        corps: [{ type: 'Selon', valeur: reference(fiche, ligne), cas, sinon: [inconnue], ligne }],
        ligne,
      };
      const proche = (nom: string) => nom.replace(/_/g, '').toLowerCase();
      const voisine = programme.fonctions.find((f) => proche(f.nom) === proche(definition.nom));
      if (voisine) erreur(`la fonction « ${voisine.nom} » est trop proche du nom que Humalis donne à la fonction « ${voulue.nom} » du rôle « ${role.nom} » (${definition.nom}) : les cibles les écriraient de la même façon. Renommez la fonction.`, voisine.ligne);
      programme.fonctions.push(definition);
      duRole.set(voulue.nom, { type: role.nom, nom: voulue.nom, fonction: definition.nom, change, rendValeur, definition: { ...definition, nom: voulue.nom, parametres: voulue.parametres } });
    }
    methodes.set(role.nom, duRole);
  }
  programme.methodes = methodes;
  return diagnostics;
}
