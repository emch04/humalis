import type { DeclarationVariable, Instruction } from '../parser/ast.js';
import { estChargement, estEssaiPersistance } from '../parser/persistance.js';
import { DESTINATIONS_PARTIES } from '../analyse/persistance.js';
import type { Action } from './types.js';

/** Repère les locales de dessin chargées à l'ouverture, en ignorant les événements distincts. */
export function localesChargeesDansVue(instructions: Instruction[]): DeclarationVariable[] {
  const declarees = new Set<DeclarationVariable>();
  const chargees = new Set<DeclarationVariable>();
  function parcourir(lignes: Instruction[], locales: boolean, dansEssai = false): void {
    for (const instruction of lignes) {
      if (estChargement(instruction)) {
        const declaration = DESTINATIONS_PARTIES.get(instruction);
        if (declaration && declarees.has(declaration)) chargees.add(declaration);
        continue;
      }
      switch (instruction.type) {
        case 'Variable':
          if (locales && !dansEssai) declarees.add(instruction);
          break;
        case 'Scene': case 'Bloc': case 'Boucle': case 'Fenetre': case 'Formulaire':
          parcourir(instruction.corps, true, dansEssai);
          break;
        case 'Essayer':
          if (estEssaiPersistance(instruction)) {
            parcourir(instruction.corps, false, true);
            parcourir(instruction.siErreur, false, true);
          }
          break;
        case 'Condition':
          parcourir(instruction.alors, true, dansEssai);
          parcourir(instruction.sinon, true, dansEssai);
          break;
        case 'Selon':
          for (const cas of instruction.cas) parcourir(cas.corps, true, dansEssai);
          parcourir(instruction.sinon, true, dansEssai);
          break;
      }
    }
  }
  parcourir(instructions, false);
  return [...chargees];
}

/**
 * Les effets de la vue se font à l'ouverture. On garde le test des branches, la portée
 * des boucles et les variables locales, en laissant les formes au moteur de rendu.
 */
export function actionsPersistanceVue(instructions: Instruction[], traduire: (instruction: Instruction) => Action[], locales: boolean): Action[] {
  const actions: Action[] = [];
  let utiles = false;
  for (const instruction of instructions) {
    if (instruction.type === 'ActionPersistance' || estChargement(instruction) || estEssaiPersistance(instruction)) {
      actions.push(...traduire(instruction));
      utiles = true;
    } else if (instruction.type === 'Variable' && locales) {
      actions.push(...traduire(instruction));
    } else if (instruction.type === 'Scene' || instruction.type === 'Bloc' || instruction.type === 'Fenetre' || instruction.type === 'Formulaire') {
      const corps = actionsPersistanceVue(instruction.corps, traduire, true);
      if (corps.length) {
        actions.push({ type: 'si', test: { gauche: { type: 'booleen', valeur: true }, operateur: 'vrai' }, alors: corps, sinon: [], ligne: instruction.ligne });
        utiles = true;
      }
    } else if (instruction.type === 'Condition') {
      const alors = actionsPersistanceVue(instruction.alors, traduire, true);
      const sinon = actionsPersistanceVue(instruction.sinon, traduire, true);
      if (alors.length || sinon.length) {
        const action = traduire(instruction)[0];
        if (action?.type === 'si') actions.push({ ...action, alors, sinon });
        utiles = true;
      }
    } else if (instruction.type === 'Boucle') {
      const corps = actionsPersistanceVue(instruction.corps, traduire, true);
      if (corps.length) {
        const action = traduire(instruction)[0];
        if (action?.type === 'repetition') actions.push({ ...action, corps });
        utiles = true;
      }
    } else if (instruction.type === 'Selon') {
      const branches = instruction.cas.map((cas) => actionsPersistanceVue(cas.corps, traduire, true));
      const sinon = actionsPersistanceVue(instruction.sinon, traduire, true);
      if (branches.some((branche) => branche.length) || sinon.length) {
        const action = traduire(instruction)[0];
        if (action?.type === 'selon') actions.push({ ...action, cas: action.cas.map((cas, indice) => ({ ...cas, corps: branches[indice]! })), sinon });
        utiles = true;
      }
    }
  }
  return utiles ? actions : [];
}
