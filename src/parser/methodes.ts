/**
 * Les méthodes des types (plan du 1er décembre 2026) : « fonction deposer avec montant (nombre) : » écrite dans le bloc
 * d'un type devient, avant tout le reste, une fonction ordinaire du haut du fichier, « compte__deposer », qui reçoit la
 * fiche en premier (« ce_compte »).
 *
 * Dans son corps, un champ se lit par son nom (« solde » devient « ce_compte.solde »), une méthode sœur s'appelle sans
 * point, et « ce compte » désigne la fiche entière. Les fiches sont des valeurs copiées : une méthode qui change un champ
 * rend la fiche changée, et son appel la range dans sa case (l'analyse réécrit l'appel, voir appelsDeMethodes). Une
 * méthode qui change et rend une valeur rend « fiche avec fiche … et valeur … ».
 *
 * L'analyse et les cibles ne voient donc que des fonctions ordinaires.
 */
import type { DeclarationType, DefinitionFonction, Expression, InfoMethode, Instruction, Programme } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';

/** Le nom de la fonction produite pour une méthode. */
export const nomDeMethode = (type: string, methode: string) => `${type}__${methode}`;

/** Le nom de la fiche reçue par la fonction produite (« ce compte » dans le corps). */
export const nomDeCetteFiche = (type: string) => `ce_${type}`;

type Noeud = Record<string, unknown>;

const estNoeud = (v: unknown): v is Noeud => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Visite chaque nœud (objet portant un `type`) d'un arbre. */
function visiter(valeur: unknown, faire: (noeud: Noeud) => void): void {
  if (Array.isArray(valeur)) {
    for (const v of valeur) visiter(v, faire);
    return;
  }
  if (!estNoeud(valeur)) return;
  if (typeof valeur.type === 'string') faire(valeur);
  for (const v of Object.values(valeur)) if (typeof v === 'object' && v !== null) visiter(v, faire);
}

/** Les noms déclarés dans un corps : variables locales, éléments de boucle, valeurs des fonctions sans nom. */
function nomsDeclares(corps: Instruction[]): { nom: string; ligne: number }[] {
  const noms: { nom: string; ligne: number }[] = [];
  visiter(corps, (n) => {
    const ligne = typeof n.ligne === 'number' ? n.ligne : 0;
    if (n.type === 'Variable' && typeof n.nom === 'string') noms.push({ nom: n.nom, ligne });
    if (n.type === 'Boucle' && typeof n.variable === 'string') noms.push({ nom: n.variable, ligne });
    if (n.type === 'FonctionAnonyme' && Array.isArray(n.parametres)) for (const p of n.parametres as { nom: string }[]) noms.push({ nom: p.nom, ligne });
  });
  return noms;
}

/** Les champs d'un type, ceux de toutes ses formes compris : ils se lisent par leur nom dans une méthode. */
function champsDu(type: DeclarationType): string[] {
  return [...new Set([...type.champs.map((c) => c.nom), ...(type.formes ?? []).flatMap((f) => f.champs.map((c) => c.nom))])];
}

const echapper = (nom: string) => nom.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

/**
 * Le corps d'une méthode, réécrit : les champs lus par leur nom, les méthodes sœurs, « ce compte ». La copie est
 * profonde : la méthode écrite reste intacte (l'éditeur lit encore son corps).
 */
function reecrire<T>(valeur: T, type: string, champs: Set<string>, methodes: Set<string>): T {
  const fiche = nomDeCetteFiche(type);
  const lecture = (ligne: number): Expression => ({ type: 'Reference', nom: fiche, ligne });
  const motifs = [...champs].map((c) => [c, new RegExp(`(?<![\\p{L}\\p{N}_.])${echapper(c)}(?![\\p{L}\\p{N}_])`, 'gu')] as const);
  const copie = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(copie);
    if (!estNoeud(v)) return v;
    const ligne = typeof v.ligne === 'number' ? v.ligne : 0;
    // « solde » : le champ de la fiche reçue.
    if (v.type === 'Reference' && typeof v.nom === 'string' && champs.has(v.nom)) return { type: 'AccesChamp', objet: lecture(ligne), champ: v.nom, ligne };
    // « ce compte » : la fiche entière.
    if (v.type === 'CetteFiche') return lecture(ligne);
    // « deposer(solde) » : une méthode sœur, appelée sur la fiche.
    if (v.type === 'Appel' && typeof v.nom === 'string' && methodes.has(v.nom)) {
      return { type: 'AppelMethode', objet: lecture(ligne), methode: v.nom, arguments: copie(v.arguments), ligne };
    }
    if (v.type === 'Execution' && typeof v.nom === 'string' && methodes.has(v.nom)) {
      return { type: 'ExecutionMethode', appel: { type: 'AppelMethode', objet: lecture(ligne), methode: v.nom, arguments: copie(v.arguments), ligne }, ligne };
    }
    const resultat: Noeud = {};
    for (const [cle, contenu] of Object.entries(v)) resultat[cle] = copie(contenu);
    // « changer solde par … » : le champ de la fiche reçue.
    if (v.type === 'Affectation' && typeof v.nom === 'string' && champs.has(v.nom)) {
      resultat.nom = fiche;
      resultat.champs = [v.nom, ...((v.champs as string[] | undefined) ?? [])];
    }
    // « {titulaire} », « {solde en euros} » dans un texte.
    if (v.type === 'variable' && typeof v.valeur === 'string') {
      // Hors des textes entre guillemets écrits dans les accolades (« {remplacer "solde" par …} »).
      resultat.valeur = v.valeur
        .split(/("[^"]*")/u)
        .map((morceau, i) => (i % 2 === 1 ? morceau : motifs.reduce((texte, [champ, motif]) => texte.replace(motif, `${fiche}.${champ}`), morceau)))
        .join('');
    }
    return resultat;
  };
  return copie(valeur) as T;
}

/** Vrai si le corps (déjà réécrit) change un champ de la fiche reçue, ou appelle une méthode sœur qui change. */
function changeLaFiche(corps: Instruction[], type: string, change: (methode: string) => boolean): boolean {
  const fiche = nomDeCetteFiche(type);
  let oui = false;
  visiter(corps, (n) => {
    if (n.type === 'Affectation' && n.nom === fiche) oui = true;
    if (n.type === 'AppelMethode' && estNoeud(n.objet) && n.objet.type === 'Reference' && n.objet.nom === fiche && typeof n.methode === 'string' && change(n.methode)) oui = true;
  });
  return oui;
}

/** Vrai si un « rendre » apparaît dans le corps. */
function rend(corps: Instruction[]): boolean {
  let oui = false;
  visiter(corps, (n) => {
    if (n.type === 'Rendre') oui = true;
  });
  return oui;
}

/** « rendre v » devient « rendre fiche avec fiche ce_compte et valeur v » : la fiche changée part avec la valeur. */
function rendreAvecLaFiche(corps: Instruction[], type: string): Instruction[] {
  const fiche = nomDeCetteFiche(type);
  const copie = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(copie);
    if (!estNoeud(v)) return v;
    if (v.type === 'FonctionAnonyme') return v;
    const resultat: Noeud = {};
    for (const [cle, contenu] of Object.entries(v)) resultat[cle] = copie(contenu);
    if (v.type === 'Rendre') {
      const ligne = v.ligne as number;
      resultat.valeur = { type: 'Fiche', champs: [{ nom: 'fiche', valeur: { type: 'Reference', nom: fiche, ligne }, ligne }, { nom: 'valeur', valeur: resultat.valeur, ligne }], ligne };
    }
    return resultat;
  };
  return copie(corps) as Instruction[];
}

/**
 * Déplie les méthodes de tous les types en fonctions du haut du fichier, et note pour chacune ce que son appel doit
 * faire (programme.methodes). Lève une ErreurSyntaxique pour un nom en conflit.
 */
export function deplierMethodes(programme: Programme): void {
  const types = (programme.typesDeclares ?? []).filter((t) => t.methodes?.length);
  if (types.length === 0) return;
  const pris = new Set(programme.fonctions.map((f) => f.nom));
  // Les cibles écrivent les noms à leur façon (« compte__lire » devient « compteLire » en JavaScript) : un nom écrit qui
  // donnerait le même nom produit est refusé.
  const proche = (nom: string) => nom.replace(/_/g, '').toLowerCase();
  const prisProches = new Map(programme.fonctions.map((f) => [proche(f.nom), f.nom]));
  const infos = new Map<string, Map<string, InfoMethode>>();
  const produites: DefinitionFonction[] = [];

  for (const type of types) {
    const champs = new Set(champsDu(type));
    const methodes = type.methodes!;
    const nomsMethodes = new Set<string>();
    const fiche = nomDeCetteFiche(type.nom);
    for (const m of methodes) {
      if (nomsMethodes.has(m.nom)) throw new ErreurSyntaxique(`le type « ${type.nom} » a deux méthodes « ${m.nom} » : donnez-leur deux noms.`, m.ligne);
      nomsMethodes.add(m.nom);
      if (champs.has(m.nom)) throw new ErreurSyntaxique(`la méthode « ${m.nom} » porte le nom d'un champ du type « ${type.nom} » : donnez-lui un autre nom (calculer_${m.nom}, par exemple).`, m.ligne);
      if (pris.has(nomDeMethode(type.nom, m.nom))) throw new ErreurSyntaxique(`le nom « ${nomDeMethode(type.nom, m.nom)} » est déjà pris par une fonction : Humalis l'emploie pour la méthode « ${m.nom} » du type « ${type.nom} ».`, m.ligne);
      const voisine = prisProches.get(proche(nomDeMethode(type.nom, m.nom)));
      if (voisine !== undefined) throw new ErreurSyntaxique(`la fonction « ${voisine} » est trop proche du nom que Humalis donne à la méthode « ${m.nom} » du type « ${type.nom} » (${nomDeMethode(type.nom, m.nom)}) : les cibles les écriraient de la même façon. Renommez la fonction.`, m.ligne);
      for (const p of m.parametres) {
        if (champs.has(p.nom)) throw new ErreurSyntaxique(`« ${p.nom} » est déjà un champ du type « ${type.nom} » : dans la méthode « ${m.nom} », la valeur reçue prend un autre nom (nouveau_${p.nom}, par exemple).`, p.ligne);
        if (p.nom === fiche) throw new ErreurSyntaxique(`« ${fiche} » est réservé dans les méthodes du type « ${type.nom} » : écrivez « ce ${type.nom} » pour la fiche entière.`, p.ligne);
      }
      for (const d of nomsDeclares(m.corps)) {
        if (champs.has(d.nom)) throw new ErreurSyntaxique(`« ${d.nom} » est déjà un champ du type « ${type.nom} » : dans la méthode « ${m.nom} », la variable prend un autre nom.`, d.ligne);
        if (d.nom === fiche) throw new ErreurSyntaxique(`« ${fiche} » est réservé dans les méthodes du type « ${type.nom} » : écrivez « ce ${type.nom} » pour la fiche entière.`, d.ligne);
      }
      visiter(m.corps, (n) => {
        if (n.type === 'Reference' && n.nom === fiche) throw new ErreurSyntaxique(`« ${fiche} » est réservé dans les méthodes du type « ${type.nom} » : écrivez « ce ${type.nom} » pour la fiche entière.`, n.ligne as number);
        // « ajouter x a historique » nomme une variable : le champ d'une fiche se change avec « changer ».
        if (n.type === 'ModificationListe' && typeof n.liste === 'string' && champs.has(n.liste)) {
          throw new ErreurSyntaxique(`dans une méthode, « ${n.liste} » est un champ : écrivez « changer ${n.liste} par … » pour lui donner une nouvelle liste.`, n.ligne as number);
        }
      });
    }

    // Les corps réécrits, puis ce qui change, jusqu'à ce que plus rien ne bouge (des méthodes s'appellent l'une l'autre).
    const corps = new Map(methodes.map((m) => [m.nom, reecrire(m.corps, type.nom, champs, nomsMethodes)]));
    const changent = new Set<string>();
    for (let encore = true; encore; ) {
      encore = false;
      for (const m of methodes) {
        if (!changent.has(m.nom) && changeLaFiche(corps.get(m.nom)!, type.nom, (autre) => changent.has(autre))) {
          changent.add(m.nom);
          encore = true;
        }
      }
    }

    const duType = new Map<string, InfoMethode>();
    for (const m of methodes) {
      const change = changent.has(m.nom);
      const rendValeur = rend(m.corps);
      if (!change && !rendValeur) {
        throw new ErreurSyntaxique(`la méthode « ${m.nom} » ne rend rien et ne change aucun champ du type « ${type.nom} » : elle rend une valeur (rendre …) ou change un champ (changer solde par …).`, m.ligne);
      }
      const recue = { nom: fiche, type: { genre: 'nomme' as const, nom: type.nom, ligne: m.ligne }, ligne: m.ligne };
      let corpsProduit = corps.get(m.nom)!;
      let retour = m.retour;
      if (change && !rendValeur) {
        corpsProduit = [...corpsProduit, { type: 'Rendre', valeur: { type: 'Reference', nom: fiche, ligne: m.ligne }, ligne: m.ligne }];
        retour = { genre: 'nomme', nom: type.nom, ligne: m.ligne };
      } else if (change) {
        corpsProduit = rendreAvecLaFiche(corpsProduit, type.nom);
        retour = undefined;
      }
      const definition: DefinitionFonction = {
        type: 'Fonction',
        nom: nomDeMethode(type.nom, m.nom),
        ...(type.interne ? { interne: true as const } : {}),
        parametres: [recue, ...m.parametres],
        ...(retour ? { retour } : {}),
        corps: corpsProduit,
        ligne: m.ligne,
      };
      produites.push(definition);
      pris.add(definition.nom);
      duType.set(m.nom, { type: type.nom, nom: m.nom, fonction: definition.nom, change, rendValeur, definition: m });
    }
    infos.set(type.nom, duType);
  }
  programme.fonctions.push(...produites);
  programme.methodes = infos;
}
