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
import type { DefinitionFonction, Expression, Instruction, OutilDeplie, ParlerAgent, Programme, TypeAnnote } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';

/** Vrai si un « rendre » apparaît quelque part dans ces instructions. */
export function contientRendre(instructions: Instruction[]): boolean {
  return instructions.some((i) => i.type === 'Rendre' || enfants(i).some(contientRendre));
}

/** Les suites d'instructions contenues dans une instruction (si, boucles, selon, événements…). */
function enfants(instruction: Instruction): Instruction[][] {
  const listes: Instruction[][] = [];
  const objet = instruction as unknown as Record<string, unknown>;
  for (const cle of ['corps', 'alors', 'sinon']) if (Array.isArray(objet[cle])) listes.push(objet[cle] as Instruction[]);
  if (Array.isArray(objet.cas)) for (const c of objet.cas as { corps: Instruction[] }[]) listes.push(c.corps);
  const action = objet.action as { corps?: Instruction[] } | undefined;
  if (action && typeof action === 'object' && Array.isArray(action.corps)) listes.push(action.corps);
  return listes;
}

/** Une copie du corps où chaque valeur reçue porte son nouveau nom (« nom » → « nom_saluer »). */
function renommer<T>(valeur: T, noms: Map<string, string>): T {
  const copie = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(copie);
    if (!v || typeof v !== 'object') return v;
    const objet = v as Record<string, unknown>;
    const resultat: Record<string, unknown> = {};
    for (const [cle, contenu] of Object.entries(objet)) resultat[cle] = copie(contenu);
    // « f(x) », f étant une valeur reçue, s'appelle par le nouveau nom aussi.
    if ((objet.type === 'Reference' || objet.type === 'Affectation' || objet.type === 'Appel') && typeof objet.nom === 'string' && noms.has(objet.nom)) {
      resultat.nom = noms.get(objet.nom);
    }
    // « (n donne …) » : une valeur reçue du même nom est renommée avec ses lectures ; l'analyse dira qu'il est déjà pris.
    if (objet.type === 'FonctionAnonyme' && Array.isArray(objet.parametres)) {
      resultat.parametres = (objet.parametres as { nom: string; ligne: number }[]).map((p) => ({ ...p, nom: noms.get(p.nom) ?? p.nom }));
    }
    // « {nom} », « {client.ville} », « {prix en FC} » dans un texte.
    if (objet.type === 'variable' && typeof objet.valeur === 'string') {
      resultat.valeur = objet.valeur.replace(/^[^.\s]+/, (debut) => noms.get(debut) ?? debut);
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
  const outilsAgents = fonctionsOutilsAgents(programme);

  const deplier = (instructions: Instruction[], fonctions: Map<string, DefinitionFonction>, pile: string[]): Instruction[] =>
    instructions.flatMap((instruction): Instruction[] => {
      for (const liste of enfants(instruction)) liste.splice(0, liste.length, ...deplier(liste, fonctions, pile));
      if (instruction.type !== 'Execution') return [instruction];
      const definition = fonctions.get(instruction.nom);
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
      const nouveaux = new Map(definition.parametres.map((p) => [p.nom, `${p.nom}_${instruction.nom}${fois > 1 ? `_${fois}` : ''}`]));
      const locales: Instruction[] = definition.parametres.map((p, i) => ({ type: 'Variable', nom: nouveaux.get(p.nom)!, valeur: instruction.arguments[i], ligne: instruction.ligne }));
      return [...locales, ...deplier(renommer(definition.corps, nouveaux), fonctions, [...pile, instruction.nom])];
    });

  // Les outils des agents de l'appareil (IA6, P14) : dépliés dans chaque « parler a agent » qui leur parle.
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
 * Les outils des agents de l'appareil (IA6, P14) : pour chaque agent, ses fonctions ; et la définition de chacune.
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
