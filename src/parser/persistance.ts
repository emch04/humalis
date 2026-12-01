import type { Affectation, Comparaison, Expression, Instruction, OperationGeneraliste } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { estLeMot } from './parser.js';

export const OPERATIONS_PARTIES = {
  enregistrerPartie: 'sauvegarder … dans la partie',
  lirePartie: 'charger la partie … dans',
  supprimerPartie: 'supprimer la partie',
  versionPartie: 'version de la partie',
  partieExiste: 'la partie … existe',
  partiesSauvegardees: 'parties sauvegardees',
  declarerSucces: 'succes … titre … avec description',
  debloquerSucces: 'debloquer le succes',
  succesEstDebloque: 'le succes … est debloque',
  succesDebloques: 'succes debloques',
} as const;

export type OperationPersistance = keyof typeof OPERATIONS_PARTIES;
export interface ActionPersistance {
  type: 'ActionPersistance';
  valeur: OperationGeneraliste;
  ligne: number;
}

export function estChargement(instruction: Instruction): instruction is Affectation & { valeur: OperationGeneraliste } {
  return instruction.type === 'Affectation' && instruction.valeur.type === 'OperationGeneraliste' && instruction.valeur.operation === 'lirePartie';
}

function lireMot(flux: FluxTokens, mot: string, decalage = 0): boolean {
  return estLeMot(flux.regarder(decalage), mot);
}

function attendre(flux: FluxTokens, mot: string): void {
  if (!lireMot(flux, mot)) throw new ErreurSyntaxique(`il manque « ${mot} » dans cette phrase de sauvegarde ou de succès.`, flux.actuel().ligne);
  flux.avancer();
}

function texte(flux: FluxTokens): Expression {
  const token = flux.attendre('CHAINE', undefined, 'un texte entre guillemets pour la partie ou le succès');
  return { type: 'Chaine', parties: token.parties ?? [{ type: 'texte', valeur: token.valeur }], ligne: token.ligne };
}

function operation(nom: OperationPersistance, ligne: number, ...args: Expression[]): OperationGeneraliste {
  return { type: 'OperationGeneraliste', operation: nom, arguments: args, ligne };
}

export function analyserActionPersistance(flux: FluxTokens, lire: (flux: FluxTokens) => Expression): ActionPersistance | Affectation | undefined {
  const ligne = flux.actuel().ligne;
  let valeur: OperationGeneraliste;
  if (lireMot(flux, 'sauvegarder') && flux.regarder(1).valeur !== '(') {
    flux.avancer();
    const fiche = lire(flux);
    attendre(flux, 'dans');
    attendre(flux, 'partie');
    const nom = texte(flux);
    if (lireMot(flux, 'avec')) {
      flux.avancer();
      attendre(flux, 'version');
      valeur = operation('enregistrerPartie', ligne, fiche, nom, lire(flux));
    } else {
      valeur = operation('enregistrerPartie', ligne, fiche, nom, { type: 'Nombre', valeur: 1, ligne });
    }
  } else if (lireMot(flux, 'charger') && lireMot(flux, 'partie', 1)) {
    flux.avancer();
    flux.avancer();
    valeur = operation('lirePartie', ligne, texte(flux));
    attendre(flux, 'dans');
    return { type: 'Affectation', nom: flux.attendreNom('la variable qui reçoit la partie').nom, valeur, ligne };
  } else if (lireMot(flux, 'supprimer') && lireMot(flux, 'partie', 1)) {
    flux.avancer();
    flux.avancer();
    valeur = operation('supprimerPartie', ligne, texte(flux));
  } else if (lireMot(flux, 'succes') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    const nom = texte(flux);
    attendre(flux, 'titre');
    const titre = texte(flux);
    attendre(flux, 'avec');
    attendre(flux, 'description');
    valeur = operation('declarerSucces', ligne, nom, titre, texte(flux));
  } else if (lireMot(flux, 'debloquer') && lireMot(flux, 'succes', 1)) {
    flux.avancer();
    flux.avancer();
    valeur = operation('debloquerSucces', ligne, texte(flux));
  } else return undefined;
  return { type: 'ActionPersistance', valeur, ligne };
}

export function analyserValeurPersistance(flux: FluxTokens): OperationGeneraliste | undefined {
  const ligne = flux.actuel().ligne;
  if (lireMot(flux, 'version') && lireMot(flux, 'partie', 1) && flux.regarder(2).type === 'CHAINE') {
    flux.avancer();
    flux.avancer();
    return operation('versionPartie', ligne, texte(flux));
  }
  if (lireMot(flux, 'parties') && lireMot(flux, 'sauvegardees', 1)) {
    flux.avancer();
    flux.avancer();
    return operation('partiesSauvegardees', ligne);
  }
  if (lireMot(flux, 'succes') && lireMot(flux, 'debloques', 1)) {
    flux.avancer();
    flux.avancer();
    return operation('succesDebloques', ligne);
  }
  return undefined;
}

export function commenceTestPersistance(flux: FluxTokens, decalage: number): boolean {
  if (flux.regarder(decalage + 1).type !== 'CHAINE') return false;
  return (lireMot(flux, 'partie', decalage) && lireMot(flux, 'existe', decalage + 2)) ||
    (lireMot(flux, 'succes', decalage) && lireMot(flux, 'est', decalage + 2) && lireMot(flux, 'debloque', decalage + 3));
}

export function analyserTestPersistance(flux: FluxTokens): Comparaison | undefined {
  const ligne = flux.actuel().ligne;
  let gauche: OperationGeneraliste;
  if (lireMot(flux, 'partie') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    gauche = operation('partieExiste', ligne, texte(flux));
    attendre(flux, 'existe');
  } else if (lireMot(flux, 'succes') && flux.regarder(1).type === 'CHAINE') {
    flux.avancer();
    gauche = operation('succesEstDebloque', ligne, texte(flux));
    attendre(flux, 'est');
    attendre(flux, 'debloque');
  } else return undefined;
  return { type: 'Comparaison', gauche, operateur: 'vrai', seule: true, ligne };
}

/** Dans une vue, « essayer » peut protéger les actions de persistance à l'ouverture. */
export function estEssaiPersistance(instruction: Instruction): boolean {
  function contient(lignes: Instruction[]): boolean {
    return lignes.some((ligne) => {
      if (ligne.type === 'ActionPersistance' || estChargement(ligne)) return true;
      switch (ligne.type) {
        case 'Essayer': return contient(ligne.corps) || contient(ligne.siErreur);
        case 'Condition': return contient(ligne.alors) || contient(ligne.sinon);
        case 'Boucle': case 'TantQue': case 'Repeter': return contient(ligne.corps);
        case 'Selon': return ligne.cas.some((cas) => contient(cas.corps)) || contient(ligne.sinon);
        default: return false;
      }
    });
  }
  return instruction.type === 'Essayer' && (contient(instruction.corps) || contient(instruction.siErreur));
}
