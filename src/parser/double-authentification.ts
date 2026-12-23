/**
 * La protection d'un compte, sous « serveur … : » :
 *   double authentification [par application et email et sms]
 *   appareils de confiance pendant 30 jours
 *   code avant de changer le mot de passe
 */
import type { MoyenDouble } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import { estLeMot } from './miseEnPage.js';

const MOYENS: readonly MoyenDouble[] = ['application', 'email', 'sms'];
const finDeLigne = (flux: FluxTokens) => ['FIN_LIGNE', 'FIN_FICHIER', 'DEDENT'].includes(flux.actuel().type);

/** Après « double authentification » : la liste des moyens, ou rien (l'application de codes). */
export function analyserMoyensDouble(flux: FluxTokens, ligne: number): MoyenDouble[] | undefined {
  if (!estLeMot(flux.actuel(), 'par')) return undefined;
  flux.avancer();
  const moyens: MoyenDouble[] = [];
  do {
    const token = flux.actuel();
    const moyen = MOYENS.find((m) => estLeMot(token, m));
    if (!moyen) throw new ErreurSyntaxique(`« ${finDeLigne(flux) ? 'double authentification par' : token.original ?? token.valeur} » : les moyens de la double authentification sont application, email et sms. Exemple : double authentification par application et email.`, ligne);
    if (moyens.includes(moyen)) throw new ErreurSyntaxique(`« ${moyen} » est écrit deux fois dans « double authentification par … ».`, ligne);
    flux.avancer();
    moyens.push(moyen);
  } while (flux.accepter('MOT_CLE', 'et') || flux.accepter('PONCTUATION', ','));
  if (!finDeLigne(flux)) throw new ErreurSyntaxique('les moyens de la double authentification se séparent par « et » : double authentification par application et email et sms.', ligne);
  return moyens;
}

/** « appareils de confiance pendant 30 jours » : de 1 à 90 jours sans servir. */
export function analyserAppareilsConfiance(flux: FluxTokens): { jours: number; ligne: number } {
  const { ligne } = flux.avancer();
  flux.avancer();
  const exemple = 'appareils de confiance pendant 30 jours';
  if (!estLeMot(flux.actuel(), 'pendant')) throw new ErreurSyntaxique(`dites pendant combien de temps un appareil reste connu : ${exemple}.`, ligne);
  flux.avancer();
  const nombre = flux.actuel();
  if (nombre.type !== 'NOMBRE') throw new ErreurSyntaxique(`après « pendant », on attend un nombre de jours : ${exemple}.`, ligne);
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'jours') && !estLeMot(flux.actuel(), 'jour')) throw new ErreurSyntaxique(`la durée des appareils de confiance se compte en jours : ${exemple}.`, ligne);
  flux.avancer();
  const jours = Number(nombre.valeur);
  if (!Number.isInteger(jours) || jours < 1 || jours > 90) throw new ErreurSyntaxique('un appareil reste de confiance entre 1 et 90 jours, en jours entiers.', ligne);
  if (!finDeLigne(flux)) throw new ErreurSyntaxique(`« appareils de confiance » s'écrit seul sur sa ligne : ${exemple}.`, ligne);
  return { jours, ligne };
}

/** « code avant de changer le mot de passe » (« de » et « le » sont des petits mots). */
export function analyserCodeAvant(flux: FluxTokens): number {
  const { ligne } = flux.avancer();
  flux.avancer();
  const phrase = 'code avant de changer le mot de passe';
  if (estLeMot(flux.actuel(), 'de')) flux.avancer();
  for (const mot of ['changer', 'mot', 'passe']) {
    while (!estLeMot(flux.actuel(), mot) && (estLeMot(flux.actuel(), 'le') || estLeMot(flux.actuel(), 'de'))) flux.avancer();
    if (!estLeMot(flux.actuel(), mot)) throw new ErreurSyntaxique(`cette ligne s'écrit « ${phrase} ».`, ligne);
    flux.avancer();
  }
  if (!finDeLigne(flux)) throw new ErreurSyntaxique(`cette ligne s'écrit « ${phrase} », sans rien après.`, ligne);
  return ligne;
}
