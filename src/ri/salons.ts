/**
 * La RI du multijoueur (étape 6D) : les salons d'un serveur, les phrases et valeurs de salon d'une page.
 */
import type { Page, Serveur } from '../parser/ast.js';
import type { ActionSalon, ValeurSalon } from '../parser/salons.js';
import { CADENCE_DEFAUT, TYPES_JOUEURS, evenementsDesClients } from '../analyse/salons.js';
import { traduireBlocSalon } from '../analyse/logique.js';
import type { Action, InstructionServeurRI, SalonRI, Valeur } from './types.js';

/** Vrai si ces instructions lisent ou écrivent les données du serveur (le pas n'ouvre alors une transaction que s'il le faut). */
function toucheLesDonnees(corps: InstructionServeurRI[]): boolean {
  return /"type":"(creer|modifier|supprimer|lire|liste|compter|requete|email|notification|activite|archive|xml)"|"genre":"(champ|fiche|filtreDonnee|compteDonnee|tableau)"/.test(JSON.stringify(corps));
}

export function salonsDuServeur(serveur: Serveur, pages: readonly Page[]): SalonRI[] | undefined {
  if (!serveur.salons?.length) return undefined;
  const sansErreur = () => undefined;
  const clients = evenementsDesClients(pages);
  const interceptes = new Set((serveur.blocsSalons ?? []).filter((b) => b.quand === 'evenement' && b.evenement).map((b) => b.evenement!));
  return serveur.salons.map((salon) => {
    const blocs = (serveur.blocsSalons ?? []).filter((b) => b.salon === salon.nom);
    const corps = (quand: 'rejoint' | 'quitte' | 'pas') => {
      const bloc = blocs.find((b) => b.quand === quand);
      return bloc ? traduireBlocSalon(bloc, serveur, sansErreur) : [];
    };
    const evenementsServeur = blocs.filter((b) => b.quand === 'evenement').map((b) => ({ nom: b.evenement!, corps: traduireBlocSalon(b, serveur, sansErreur) }));
    const duServeur = new Set(evenementsServeur.map((e) => e.nom));
    const pas = corps('pas');
    return {
      nom: salon.nom,
      max: salon.max,
      cadence: salon.cadence ?? CADENCE_DEFAUT,
      pour: salon.pour ?? ['tous'],
      rejoint: corps('rejoint'),
      quitte: corps('quitte'),
      pas,
      ...(toucheLesDonnees(pas) ? { pasEcrit: true as const } : {}),
      evenementsServeur,
      evenementsClients: clients.filter((nom) => !interceptes.has(nom) || duServeur.has(nom)),
      ligne: salon.ligne,
    };
  });
}

/** Tous les blocs de salon du serveur, pour les relevés qui parcourent le code du serveur. */
export function blocsDesSalons(serveur: Serveur): InstructionServeurRI[][] {
  return (serveur.blocsSalons ?? []).map((b) => traduireBlocSalon(b, serveur, () => undefined));
}

/** Une phrase de salon d'une page devient une ou deux actions : « creer … dans code » range ensuite le code du salon. */
export function actionsDuSalon(action: ActionSalon, valeur: (e: NonNullable<ActionSalon['valeur']>) => Valeur): Action[] {
  const base = {
    type: 'salon' as const,
    operation: action.operation,
    ...(action.salon !== undefined ? { salon: action.salon } : {}),
    ...(action.code ? { code: valeur(action.code) } : {}),
    ...(action.valeur ? { valeur: valeur(action.valeur) } : {}),
    ...(action.evenement !== undefined ? { evenement: action.evenement } : {}),
    ligne: action.ligne,
  };
  if (action.operation === 'creer' && action.destination !== undefined) {
    return [base, { type: 'affectation', nom: action.destination, valeur: { type: 'salon', operation: 'code' }, ligne: action.ligne }];
  }
  return [base];
}

export function valeurDuSalon(valeur: ValeurSalon): Valeur {
  const type = TYPES_JOUEURS.get(valeur);
  return { type: 'salon', operation: valeur.operation, ...(type ? { typeValeur: type } : {}) };
}

/** Le résumé que lisent les pages : le serveur qui sert les salons, et leurs noms. */
export function salonsDeLApplication(serveurs: readonly Serveur[]): { serveur: string; noms: string[] } | undefined {
  const serveur = serveurs.find((s) => s.salons?.length);
  return serveur ? { serveur: serveur.nom, noms: serveur.salons!.map((s) => s.nom) } : undefined;
}
