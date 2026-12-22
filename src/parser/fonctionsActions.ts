/**
 * Les fonctions d'actions (plan du langage de base, tâche 1) : une fonction
 * sans « rendre » est une suite d'actions, appelée seule sur une ligne d'un
 * événement : « vider_panier() ». Elle s'écrit en haut du fichier ou dans une
 * page.
 *
 * L'appel est déplié ici, avant l'analyse : il est remplacé par le corps de la
 * fonction, précédé d'une variable locale par valeur reçue. L'analyse et les
 * cibles voient donc des actions ordinaires d'un événement, avec leurs règles
 * et leur code produit habituels.
 */
import type { DefinitionFonction, Execution, Expression, Instruction, OutilDeplie, ParlerAgent, Programme, TypeAnnote } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';

/** Vrai si un « rendre » apparaît quelque part dans ces instructions. */
export function contientRendre(instructions: Instruction[]): boolean {
  return instructions.some((i) => i.type === 'Rendre' || enfants(i).some(contientRendre));
}

/** Les suites d'instructions contenues dans une instruction (si, boucles, selon, événements…). */
function enfants(instruction: Instruction): Instruction[][] {
  const listes: Instruction[][] = [];
  const objet = instruction as unknown as Record<string, unknown>;
  for (const cle of ['corps', 'alors', 'sinon', 'siErreur', 'suite', 'puis']) if (Array.isArray(objet[cle])) listes.push(objet[cle] as Instruction[]);
  if (Array.isArray(objet.cas)) for (const c of objet.cas as { corps: Instruction[] }[]) listes.push(c.corps);
  // Le bouton d'un message (« afficher "…" avec action "Annuler" : ») : `action`, ou `message.action`.
  for (const porteur of [objet, objet.message as Record<string, unknown> | undefined]) {
    const action = porteur && typeof porteur === 'object' ? (porteur.action as { corps?: Instruction[] } | undefined) : undefined;
    if (action && typeof action === 'object' && Array.isArray(action.corps)) listes.push(action.corps);
  }
  return listes;
}

/** Les variables, calculs et variables de boucle que ces instructions déclarent, à toute profondeur. */
function declarees(instructions: Instruction[], noms = new Set<string>()): Set<string> {
  for (const i of instructions) {
    const o = i as unknown as { type: string; nom?: unknown; variable?: unknown };
    if ((o.type === 'Variable' || o.type === 'Calcul') && typeof o.nom === 'string') noms.add(o.nom);
    if ((o.type === 'Boucle' || o.type === 'Requete') && typeof o.variable === 'string') noms.add(o.variable);
    for (const liste of enfants(i)) declarees(liste, noms);
  }
  return noms;
}

/** Une copie du corps où chaque valeur reçue porte son nouveau nom (« nom » → « nom_saluer »). */
export function renommer<T>(valeur: T, noms: Map<string, string>): T {
  const copie = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(copie);
    if (!v || typeof v !== 'object') return v;
    const objet = v as Record<string, unknown>;
    const resultat: Record<string, unknown> = {};
    for (const [cle, contenu] of Object.entries(objet)) resultat[cle] = copie(contenu);
    // « f(x) », f étant une valeur reçue, s'appelle par le nouveau nom aussi.
    if ((objet.type === 'Reference' || objet.type === 'Affectation' || objet.type === 'Appel' || objet.type === 'Variable' || objet.type === 'Calcul') && typeof objet.nom === 'string' && noms.has(objet.nom)) {
      resultat.nom = noms.get(objet.nom);
    }
    // Les autres places où une instruction nomme une variable : « dans x », « ajouter … à x », « pour chaque x », « changer … dans x ».
    for (const cle of ['variable', 'resultat', 'liste', 'destination']) {
      const lu = objet[cle];
      if (typeof lu === 'string' && objet.type !== 'variable') resultat[cle] = lu.replace(/^[^.\s]+/, (debut) => noms.get(debut) ?? debut);
    }
    // « (n donne …) » : une valeur reçue du même nom est renommée avec ses lectures ; l'analyse dira qu'il est déjà pris.
    if (objet.type === 'FonctionAnonyme' && Array.isArray(objet.parametres)) {
      resultat.parametres = (objet.parametres as { nom: string; ligne: number }[]).map((p) => ({ ...p, nom: noms.get(p.nom) ?? p.nom }));
    }
    // « envoyer requete … avec decisions » : le nom de la variable est celui de la donnée envoyée ; il reste celui qui est écrit.
    if (objet.type === 'Requete' && !objet.parId && Array.isArray(objet.donnees)) {
      const cles = objet.cles as (string | undefined)[] | undefined;
      const gardees = (objet.donnees as { type: string; nom?: string }[]).map((d, i) => cles?.[i] ?? (d.type === 'Reference' && noms.has(d.nom!) ? d.nom : undefined));
      if (gardees.some((c) => c !== undefined)) resultat.cles = gardees;
    }
    // « telecharger notes en csv » : le fichier s'appelle toujours « notes.csv ».
    const liste = objet.liste as { type?: string; nom?: string } | undefined;
    if (objet.type === 'TelechargementCsv' && liste?.type === 'Reference' && noms.has(liste.nom!)) resultat.fichier ??= liste.nom;
    // « {nom} », « {client.ville} », « {prix en FC} » dans un texte.
    if (objet.type === 'variable' && typeof objet.valeur === 'string') {
      // Un mot du langage peut porter le nom d'une valeur reçue : « {nombre de l} » ne lit pas la valeur « nombre ».
      if (!/^\S+\s+(?:de|du|des)\s/.test(objet.valeur.trim())) resultat.valeur = objet.valeur.replace(/^[^.\s]+/, (debut) => noms.get(debut) ?? debut);
      // « {en json de nom} » : un calcul, lu par l'analyse ; ses noms sont changés une fois lu.
      if (/[\s*+/()-]/.test(objet.valeur.trim())) resultat.renommes = [...((objet.renommes as Record<string, string>[] | undefined) ?? []), Object.fromEntries(noms)];
    }
    return resultat;
  };
  return copie(valeur) as T;
}

/** Les fonctions lancées en tâche (« lancer tache f(x) »), où qu'elles le soient. */
export function nomsLances(noeud: unknown, noms = new Set<string>()): Set<string> {
  if (Array.isArray(noeud)) {
    for (const n of noeud) nomsLances(n, noms);
    return noms;
  }
  if (!noeud || typeof noeud !== 'object') return noms;
  const objet = noeud as { type?: string; appel?: { nom?: string } };
  if (objet.type === 'LancementTache' && objet.appel?.nom) noms.add(objet.appel.nom);
  for (const valeur of Object.values(objet)) if (valeur && typeof valeur === 'object') nomsLances(valeur, noms);
  return noms;
}

/**
 * Chaque appel de « trouver » remplacé par le corps de la fonction, ses propres appels compris. `utilises` compte les appels
 * déjà dépliés : chacun a ses propres variables locales.
 */
function remplacerLesAppels(instructions: Instruction[], trouver: (appel: Execution) => DefinitionFonction | undefined, utilises: Map<string, number>, pile: string[]): Instruction[] {
  const deplier = (liste: Instruction[], dedans: string[]): Instruction[] => remplacerLesAppels(liste, trouver, utilises, dedans);
  return instructions.flatMap((instruction): Instruction[] => {
    for (const liste of enfants(instruction)) liste.splice(0, liste.length, ...deplier(liste, pile));
    if (instruction.type !== 'Execution') return [instruction];
    const definition = trouver(instruction);
    if (!definition) return [instruction];
    if (pile.includes(instruction.nom)) {
      throw new ErreurSyntaxique(`« ${instruction.nom} » s'appelle elle-même : une fonction d'actions ne peut pas se rappeler (elle ne s'arrêterait jamais).`, instruction.ligne);
    }
    if (instruction.arguments.length !== definition.parametres.length) {
      const attendu = definition.parametres.length;
      throw new ErreurSyntaxique(
        `« ${instruction.nom} » attend ${attendu} valeur${attendu > 1 ? 's' : ''}${attendu ? ` (${definition.parametres.map((p) => p.nom).join(', ')})` : ''} ; ici, ${instruction.arguments.length}.`,
        instruction.ligne,
      );
    }
    // Chaque appel a ses propres variables locales : « nom_saluer », puis « nom_saluer_2 »…
    const fois = (utilises.get(instruction.nom) ?? 0) + 1;
    utilises.set(instruction.nom, fois);
    const suffixe = `_${instruction.nom}${fois > 1 ? `_${fois}` : ''}`;
    // Les valeurs reçues, et les variables que la fonction déclare : l'événement qui l'appelle peut avoir les mêmes noms.
    const nouveaux = new Map([...definition.parametres.map((p) => p.nom), ...declarees(definition.corps)].map((nom) => [nom, `${nom}${suffixe}`]));
    const locales: Instruction[] = definition.parametres.map((p, i) => ({ type: 'Variable', nom: nouveaux.get(p.nom)!, valeur: instruction.arguments[i], ligne: instruction.ligne }));
    return [...locales, ...deplier(renommer(definition.corps, nouveaux), [...pile, instruction.nom])];
  });
}

/**
 * Déplie les appels de fonctions d'actions dans tout le programme, et retire
 * ces fonctions de la liste des fonctions de calcul. Rend leurs noms, pour
 * que l'analyse explique un appel employé comme une valeur.
 */
export function deplierFonctionsActions(programme: Programme): string[] {
  // « lancer tache f(x) » : f travaille à côté, dans sa propre fonction ; elle n'est jamais dépliée.
  const lancees = nomsLances(programme);
  // Une fonction qui « rend suite de … » produit ses valeurs : elle n'est jamais dépliée, même sans « rendre ».
  const enHaut = new Map(programme.fonctions.filter((f) => !f.externe && !contientRendre(f.corps) && !lancees.has(f.nom) && f.retour?.genre !== 'suite').map((f) => [f.nom, f]));
  programme.fonctions = programme.fonctions.filter((f) => !enHaut.has(f.nom));
  programme.definitionsActions = [...enHaut.values()];
  const noms = new Set(enHaut.keys());
  const utilises = new Map<string, number>();
  programme.actionsEnHaut = { noms: [...noms], utilises };
  const outilsAgents = fonctionsOutilsAgents(programme);

  const deplier = (instructions: Instruction[], fonctions: Map<string, DefinitionFonction>, pile: string[]): Instruction[] =>
    remplacerLesAppels(instructions, (appel) => fonctions.get(appel.nom), utilises, pile);

  // Les outils des agents de l'appareil : dépliés dans chaque « parler a agent » qui leur parle.
  if (outilsAgents.agents.size) {
    for (const parler of parlersAgents([programme.pages, programme.composants, programme.entete, programme.pied, programme.ouverture])) {
      const outils = outilsAgents.agents.get(parler.agent);
      if (!outils) continue;
      parler.outils = outils.flatMap(({ fonction, ligne }) => {
        const definition = outilsAgents.definitions.get(fonction);
        if (!definition || definition.externe || definition.retour?.genre === 'suite') return [];
        // Chaque paramètre devient une variable locale, d'abord d'une valeur du bon type (l'analyse la voit),
        // remplacée par l'argument vérifié dans le code produit.
        const nouveaux = new Map(definition.parametres.map((p) => [p.nom, `${p.nom}_outil_${fonction}`]));
        const locales: Instruction[] = definition.parametres.map((p) => ({ type: 'Variable', nom: nouveaux.get(p.nom)!, valeur: valeurDeDepart(p.type, ligne), ligne }));
        const outil: OutilDeplie = {
          fonction,
          parametres: definition.parametres.map((p) => ({ nom: nouveaux.get(p.nom)!, cle: p.nom, ligne: p.ligne })),
          corps: deplier([...locales, ...renommer(definition.corps, nouveaux)], enHaut, [fonction]),
          rend: contientRendre(definition.corps),
          ligne,
        };
        return [outil];
      });
    }
  }

  for (const lieu of [...programme.pages, ...programme.composants, ...(programme.entete ? [programme.entete] : []), ...(programme.pied ? [programme.pied] : []), ...(programme.ouverture ? [programme.ouverture] : [])]) {
    // Les fonctions écrites dans la page : seulement des fonctions d'actions.
    const locales = lieu.corps.filter((i): i is DefinitionFonction => i.type === 'Fonction');
    for (const f of locales) {
      if (contientRendre(f.corps)) {
        throw new ErreurSyntaxique(`« ${f.nom} » rend une valeur : une fonction de calcul s'écrit en haut du fichier, pour servir à toutes les pages.`, f.ligne);
      }
      noms.add(f.nom);
      programme.definitionsActions.push(f);
    }
    const fonctions = new Map([...enHaut, ...locales.map((f): [string, DefinitionFonction] => [f.nom, f])]);
    lieu.corps = deplier(lieu.corps.filter((i) => i.type !== 'Fonction'), fonctions, []);
  }
  // « programme : » appelle aussi les fonctions d'actions écrites en haut du fichier.
  if (programme.programme) programme.programme.corps = deplier(programme.programme.corps, enHaut, []);
  return [...noms];
}

/**
 * Les appels d'une fonction d'actions écrite dans un autre fichier du projet (« utiliser fichier ») : chaque fichier a déjà
 * déplié les siens, il reste ceux-là. La fonction du fichier où l'appel est écrit passe devant ; sinon elle doit être seule
 * à porter ce nom. `fichierDe` dit le fichier d'une ligne du projet réuni.
 */
export function deplierEntreFichiers(programmes: Programme[], projet: Programme, fichierDe: (ligne: number) => string): ErreurSyntaxique[] {
  const definitions = new Map<string, DefinitionFonction[]>();
  const utilises = new Map<string, number>();
  for (const p of programmes) {
    const enHaut = new Set(p.actionsEnHaut?.noms ?? []);
    for (const f of p.definitionsActions ?? []) if (enHaut.has(f.nom)) definitions.set(f.nom, [...(definitions.get(f.nom) ?? []), f]);
    for (const [nom, fois] of p.actionsEnHaut?.utilises ?? []) utilises.set(nom, Math.max(utilises.get(nom) ?? 0, fois));
  }
  projet.fonctionsActions = [...new Set(programmes.flatMap((p) => p.fonctionsActions ?? []))];
  // « lancer tache f(x) » d'un autre fichier : f travaille à côté, dans sa propre fonction.
  for (const nom of nomsLances(projet)) {
    const [f] = definitions.get(nom) ?? [];
    if (f && !projet.fonctions.some((x) => x.nom === nom)) projet.fonctions.push(f);
  }
  const erreurs: ErreurSyntaxique[] = [];
  const trouver = (appel: Execution): DefinitionFonction | undefined => {
    const toutes = definitions.get(appel.nom) ?? [];
    const ici = toutes.find((f) => fichierDe(f.ligne) === fichierDe(appel.ligne));
    if (ici || toutes.length < 2) return ici ?? toutes[0];
    throw new ErreurSyntaxique(`« ${appel.nom} » est définie dans deux fichiers (${toutes.map((f) => fichierDe(f.ligne)).join(', ')}) : donnez un autre nom à l'une des deux.`, appel.ligne);
  };
  const lieux = [...projet.pages, ...projet.composants, projet.entete, projet.pied, projet.barreDessinee, projet.ouverture, projet.programme];
  for (const lieu of lieux) {
    if (!lieu) continue;
    try {
      lieu.corps = remplacerLesAppels(lieu.corps, trouver, utilises, []);
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
      erreurs.push(erreur);
    }
  }
  return erreurs;
}

/** La valeur de départ d'un paramètre d'outil, du type écrit (un autre type est refusé par l'analyse). */
function valeurDeDepart(type: TypeAnnote | undefined, ligne: number): Expression {
  if (type?.genre === 'nombre') return { type: 'Nombre', valeur: 0, ligne };
  if (type?.genre === 'booleen') return { type: 'Booleen', valeur: false, ligne };
  return { type: 'Chaine', parties: [{ type: 'texte', valeur: '' }], ligne };
}

/** Les « parler a agent » écrits dans ces lieux, où qu'ils soient (événements, conditions, boucles…). */
function parlersAgents(noeud: unknown, trouves: ParlerAgent[] = []): ParlerAgent[] {
  if (Array.isArray(noeud)) {
    for (const n of noeud) parlersAgents(n, trouves);
    return trouves;
  }
  if (!noeud || typeof noeud !== 'object') return trouves;
  const objet = noeud as { type?: string };
  if (objet.type === 'ParlerAgent') trouves.push(noeud as ParlerAgent);
  for (const valeur of Object.values(objet)) if (valeur && typeof valeur === 'object') parlersAgents(valeur, trouves);
  return trouves;
}

/** Les noms appelés ou lus quelque part (« f(x) », « f » passée comme valeur). */
function nomsAppeles(noeud: unknown, noms = new Set<string>()): Set<string> {
  if (Array.isArray(noeud)) {
    for (const n of noeud) nomsAppeles(n, noms);
    return noms;
  }
  if (!noeud || typeof noeud !== 'object') return noms;
  const objet = noeud as { type?: string; nom?: unknown };
  if ((objet.type === 'Appel' || objet.type === 'Reference' || objet.type === 'Execution') && typeof objet.nom === 'string') noms.add(objet.nom);
  for (const valeur of Object.values(objet)) if (valeur && typeof valeur === 'object') nomsAppeles(valeur, noms);
  return noms;
}

/**
 * Les outils des agents de l'appareil : pour chaque agent, ses fonctions ; et la définition de chacune.
 * Une fonction-outil qui rend une valeur n'est plus une fonction de calcul à part si rien d'autre ne l'appelle : elle
 * est dépliée dans la page, comme une fonction d'actions, et lit donc les variables partagées.
 */
function fonctionsOutilsAgents(programme: Programme): { agents: Map<string, { fonction: string; ligne: number }[]>; definitions: Map<string, DefinitionFonction> } {
  const agents = new Map<string, { fonction: string; ligne: number }[]>();
  const definitions = new Map<string, DefinitionFonction>();
  if (!programme.agentsAppareil?.length) return { agents, definitions };
  for (const f of [...programme.fonctions, ...(programme.definitionsActions ?? [])]) definitions.set(f.nom, f);
  programme.definitionsOutils = [...definitions.values()];
  const outils = new Set<string>();
  for (const agent of programme.agentsAppareil) {
    if (agents.has(agent.nom)) continue;
    const liste = agent.outils.flatMap((o) => (o.genre === 'fonction' ? [{ fonction: o.fonction, ligne: o.ligne }] : []));
    agents.set(agent.nom, liste);
    for (const o of liste) outils.add(o.fonction);
  }
  const { agentsAppareil: _agents, ...reste } = programme;
  const appeles = nomsAppeles(reste);
  const retirees = programme.fonctions.filter((f) => outils.has(f.nom) && !f.externe && contientRendre(f.corps) && !appeles.has(f.nom));
  if (retirees.length) {
    programme.fonctions = programme.fonctions.filter((f) => !retirees.includes(f));
    programme.definitionsActions = [...(programme.definitionsActions ?? []), ...retirees];
  }
  return { agents, definitions };
}
