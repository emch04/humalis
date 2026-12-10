/**
 * Les agents de l'appareil (Zone 4, étape IA6, P14) : « agent "coach" avec ia "locale" : » en haut du fichier.
 * Son IA est une IA de l'appareil ; ses outils sont des fonctions du programme, dont les paramètres typés font le
 * schéma (texte, nombre, booleen). Ce qui ne va qu'à un agent du serveur (lectures, actions, MCP, budget en euros,
 * délégation) est refusé avec la ligne.
 */
import type { AgentAppareil, DeclarationIaAppareil, Programme } from '../parser/ast.js';
import { proposerNom } from './suggestions.js';

/** Les types qu'un paramètre d'outil peut avoir, et leur type JSON. */
export const TYPES_PARAMETRE_OUTIL = { texte: 'string', nombre: 'number', booleen: 'boolean' } as const;

export interface HoteAgentsAppareil {
  erreur(message: string, ligne: number): void;
}

/** Vérifie les agents de l'appareil et rend ceux qu'on peut appeler, par nom. */
export function analyserAgentsAppareil(
  programme: Programme,
  hote: HoteAgentsAppareil,
  iasAppareil: Map<string, DeclarationIaAppareil> | undefined,
  iaServeur: { noms: string[]; serveur: string } | undefined,
  agentsServeur: Map<string, number>,
): Map<string, AgentAppareil> {
  const agents = new Map<string, AgentAppareil>();
  const definitions = new Map((programme.definitionsOutils ?? []).map((f) => [f.nom, f]));
  for (const agent of programme.agentsAppareil ?? []) {
    const deja = agents.get(agent.nom)?.ligne ?? agentsServeur.get(agent.nom);
    if (deja !== undefined) {
      hote.erreur(`l’agent « ${agent.nom} » est déjà déclaré (ligne ${deja}) : choisissez un autre nom.`, agent.ligne);
      continue;
    }
    agents.set(agent.nom, agent);
    if (agent.ia === undefined) {
      hote.erreur(`un agent écrit en haut du fichier tourne sur l’appareil : nommez son IA de l’appareil, agent "${agent.nom}" avec ia "locale" :`, agent.ligne);
    } else {
      const ia = iasAppareil?.get(agent.ia);
      if (!ia) {
        const noms = [...(iasAppareil?.keys() ?? [])];
        const duServeur = iaServeur?.noms.includes(agent.ia) ? ` Un agent qui utilise une IA du serveur s’écrit dans le bloc « serveur "${iaServeur.serveur}" ».` : '';
        hote.erreur(`l’agent « ${agent.nom} » utilise l’IA « ${agent.ia} », qui n’est pas déclarée sur l’appareil. IA de l’appareil : ${noms.map((n) => `ia "${n}"`).join(', ') || 'aucune'}.${duServeur}${proposerNom(agent.ia, noms)}`, agent.ligne);
      } else if (ia.moteur === 'onnx') {
        hote.erreur(`l’agent « ${agent.nom} » ne peut pas réfléchir avec l’IA « ${ia.nom} » : un modèle ONNX ne sait pas rendre une décision guidée par un schéma. Utilisez le modèle du système ou un modèle .gguf.`, agent.ligne);
      }
    }
    if (!agent.consignes || agent.consignes.texte.trim() === '') {
      hote.erreur(`l’agent « ${agent.nom} » doit avoir des consignes non vides : consignes "…".`, agent.consignes?.ligne ?? agent.ligne);
    }
    if (agent.maxEtapes && (!Number.isInteger(agent.maxEtapes.valeur) || agent.maxEtapes.valeur < 1 || agent.maxEtapes.valeur > 50)) {
      hote.erreur(`« au plus ${agent.maxEtapes.valeur} etapes » : le nombre d’étapes de l’agent « ${agent.nom} » est un entier entre 1 et 50.`, agent.maxEtapes.ligne);
    }
    if (agent.maxEuros) {
      hote.erreur(`« au plus ${agent.maxEuros.valeur} euros par conversation » : l’agent « ${agent.nom} » tourne sur l’appareil et ne paie aucun service ; retirez cette ligne (« au plus N etapes » borne son travail).`, agent.maxEuros.ligne);
    }
    const vues = new Set<string>();
    for (const outil of agent.outils) {
      if (outil.genre === 'confier') {
        hote.erreur(`l’agent « ${agent.nom} » de l’appareil ne peut pas encore confier du travail à un autre agent : donnez-lui directement les fonctions dont il a besoin (peut utiliser …).`, outil.ligne);
        continue;
      }
      if (outil.genre !== 'fonction') {
        hote.erreur(`l’agent « ${agent.nom} » tourne sur l’appareil : il n’a pas les lectures, les actions ni les outils MCP du serveur. Ses outils sont les fonctions du programme : peut utiliser ajouter_seance.`, outil.ligne);
        continue;
      }
      if (vues.has(outil.fonction)) {
        hote.erreur(`la fonction « ${outil.fonction} » est donnée deux fois à l’agent « ${agent.nom} » : retirez la ligne en trop.`, outil.ligne);
        continue;
      }
      vues.add(outil.fonction);
      const definition = definitions.get(outil.fonction);
      if (!definition) {
        const noms = [...definitions.keys()];
        hote.erreur(`l’agent « ${agent.nom} » ne peut pas utiliser « ${outil.fonction} » : aucune fonction de ce nom en haut du fichier. Fonctions : ${noms.join(', ') || 'aucune'}.${proposerNom(outil.fonction, noms)}`, outil.ligne);
        continue;
      }
      if (definition.externe || definition.retour?.genre === 'suite') {
        hote.erreur(`la fonction « ${outil.fonction} » ne peut pas servir d’outil à l’agent « ${agent.nom} » : une fonction d’une bibliothèque, ou qui rend une suite, ne s’appelle pas depuis l’agent. Écrivez une fonction Humalis qui l’utilise.`, outil.ligne);
        continue;
      }
      for (const p of definition.parametres) {
        if (!p.type) {
          hote.erreur(`le paramètre « ${p.nom} » de la fonction « ${outil.fonction} » n’a pas de type : un outil d’agent en a besoin pour son schéma. Écrivez-le entre parenthèses : ${p.nom} (texte), (nombre) ou (booleen).`, outil.ligne);
        } else if (!(p.type.genre in TYPES_PARAMETRE_OUTIL) || p.type.ouRien || ('unite' in p.type && p.type.unite)) {
          hote.erreur(`le paramètre « ${p.nom} » de la fonction « ${outil.fonction} » n’est pas d’un type qu’un outil d’agent sait recevoir : texte, nombre ou booleen.`, outil.ligne);
        }
      }
    }
  }
  return agents;
}
