/**
 * La RI d'un micrologiciel : les durées et les fréquences écrites deviennent des nombres (microsecondes, hertz), les
 * variables de la carte gardent leur sorte, chaque corps devient une suite d'actions.
 */
import type { Expression, Instruction, Programme } from '../parser/ast.js';
import type { ResultatAnalyse } from '../analyse/analyse.js';
import type { Action, ChampRosRI, MicrologicielRI, PiloteRI, RosRI, Valeur, VariableCarteRI } from './types.js';
import { feuillesDe, nomAPlat } from '../parser/ros.js';
import type { TypeValeur } from '../analyse/types.js';
import { mesureEcrite } from '../analyse/unites.js';
import { MEMOIRE } from '../embarque/cartes.js';

/** Une mesure écrite, dans l'unité de base (secondes, hertz, octets) ; 0 si elle n'en est pas une (l'analyse l'a dit). */
const base = (e: Expression | undefined): number => (e?.type === 'Mesure' ? e.valeur * mesureEcrite(e.unite).facteur : 0);
const microsecondes = (e: Expression | undefined): number => Math.round(base(e) * 1_000_000);

/** Les pilotes : leurs champs et leurs fonctions, construites comme celles du fichier. */
export function construirePilotes(analyse: ResultatAnalyse, actionsDe: (corps: Instruction[], ligne: number, nom: string) => Action[]): PiloteRI[] {
  const inconnu = { genre: 'inconnu' } as unknown as TypeValeur;
  return [...(analyse.pilotes?.values() ?? [])].map(({ pilote, fonctions, champs }) => ({
    nom: pilote.nom,
    genre: pilote.genre,
    ...(pilote.adresse !== undefined ? { adresse: pilote.adresse } : {}),
    champs: [...champs].map(([nom, typeValeur]) => ({ nom, typeValeur })),
    fonctions: [...fonctions.values()].map(({ definition, retour, appels, types }) => ({
      nom: definition.nom,
      parametres: definition.parametres.map((q, i) => ({ nom: q.nom, type: types?.[i] ?? appels.map((a) => a[i]).find((t) => t && (t.genre as string) !== 'inconnu') ?? inconnu })),
      retour,
      corps: actionsDe(definition.corps, definition.ligne, definition.nom),
      ligne: definition.ligne,
    })),
    ligne: pilote.ligne,
  }));
}

export function construireMicrologiciel(programme: Programme, analyse: ResultatAnalyse, actionsDe: (corps: Instruction[], ligne: number) => Action[], valeurDe: (e: Expression) => Valeur): MicrologicielRI {
  const m = programme.micrologiciel!;
  const variables: VariableCarteRI[] = programme.partages.flatMap((v): VariableCarteRI[] => {
    const e = v.valeur;
    const typeValeur = analyse.types.get(v) ?? { genre: 'nombre' as const };
    const negatif = e.type === 'Calcul' && e.operateur === '-' && e.gauche.type === 'Nombre' && e.gauche.valeur === 0;
    const nombre = negatif ? -base(e.droite.type === 'Mesure' ? e.droite : undefined) || -(e.droite.type === 'Nombre' ? e.droite.valeur : 0) : e.type === 'Mesure' ? base(e) : e.type === 'Nombre' ? e.valeur : undefined;
    const options = { ...(v.options?.memorisee ? { memorisee: true as const } : {}), ...(v.options?.secret ? { secret: true as const } : {}), ...(v.options?.gardee ? { gardee: true as const } : {}) };
    if (e.type === 'Booleen') return [{ nom: v.nom, sorte: 'booleen', depart: e.valeur, typeValeur, ...options, ligne: v.ligne }];
    if (e.type === 'Chaine') return [{ nom: v.nom, sorte: 'texte', depart: e.parties.map((p) => ('valeur' in p ? p.valeur : '')).join(''), typeValeur, ...options, ligne: v.ligne }];
    if (e.type === 'CanalVide') return [{ nom: v.nom, sorte: 'canal', typeValeur, ligne: v.ligne }];
    if (e.type === 'ListeBornee') return [{ nom: v.nom, sorte: 'liste', de: e.de, borne: e.borne, typeValeur, ligne: v.ligne }];
    if (nombre !== undefined) return [{ nom: v.nom, sorte: 'nombre', depart: Number(nombre.toPrecision(15)), typeValeur, ...options, ligne: v.ligne }];
    return [];
  });
  const ros = construireRos(m);
  return {
    carte: m.carte,
    ligne: m.ligne,
    corps: actionsDe(m.corps, m.ligne),
    broches: m.branchements.map((b) => ({
      nom: b.nom,
      numero: b.numero,
      mode: b.mode,
      ...(b.tirage ? { tirage: b.tirage } : {}),
      ...(b.frequence ? { frequence: base(b.frequence) } : {}),
      ...(b.bornes ? { bornes: b.bornes } : {}),
      ligne: b.ligne,
    })),
    taches: m.taches.map((t) => ({
      nom: t.nom,
      ...(t.periode ? { periode: microsecondes(t.periode) } : {}),
      priorite: t.priorite ?? 'normale',
      ...(t.echeance ? { echeance: microsecondes(t.echeance) } : {}),
      memoire: t.memoire ? Math.round(base(t.memoire)) : MEMOIRE.zoneTache,
      ...(t.coeur !== undefined ? { coeur: t.coeur } : {}),
      corps: actionsDe(t.corps, t.ligne),
      ...(t.depasse ? { depasse: actionsDe(t.depasse.corps, t.depasse.ligne) } : {}),
      ligne: t.ligne,
    })),
    evenements: m.evenements.map((e) =>
      e.genre === 'interruption'
        ? { genre: 'interruption' as const, broche: e.broche, front: e.front, corps: actionsDe(e.corps, e.ligne), ligne: e.ligne }
        : e.genre === 'wifi'
          ? { genre: 'wifi' as const, etat: e.etat, corps: actionsDe(e.corps, e.ligne), ligne: e.ligne }
          : e.genre === 'message'
            ? { genre: 'message' as const, recevoir: ros!.recevoirs.findIndex((r) => r.nom === e.nom), corps: actionsDe(e.corps, e.ligne), ligne: e.ligne }
            : e.genre === 'service'
              ? { genre: 'service' as const, service: ros!.services.findIndex((x) => x.nom === e.nom && ros!.noeuds[x.noeud]!.nom === e.noeud), corps: actionsDe(e.corps, e.ligne), ligne: e.ligne }
              : { genre: 'minuterie' as const, periode: microsecondes(e.periode), corps: actionsDe(e.corps, e.ligne), ligne: e.ligne },
    ),
    ...(ros ? { ros } : {}),
    ...(m.chienDeGarde ? { chienDeGarde: microsecondes(m.chienDeGarde.duree) } : {}),
    variables,
    ...(m.messagerie
      ? {
          messagerie: {
            adresse: valeurDe(m.messagerie.adresse),
            abonnements: m.messagerie.abonnements.map((a) => ({ sujet: a.sujet.type === 'Chaine' ? a.sujet.parties.map((p) => ('valeur' in p ? p.valeur : '')).join('') : '', corps: actionsDe(a.corps, a.ligne), ligne: a.ligne })),
            ligne: m.messagerie.ligne,
          },
        }
      : {}),
    ...(m.bluetooth ? { bluetooth: m.bluetooth } : {}),
    ...(m.sommeilLeger ? { sommeilLeger: true as const } : {}),
    bus: m.bus.map((b) => ({ nom: b.nom, genre: b.genre, broches: b.broches.map((r) => ({ role: r.role, numero: r.numero })), frequence: b.frequence?.type === 'Mesure' ? base(b.frequence) : (b.frequence?.valeur ?? 0), ligne: b.ligne })),
    appareils: m.appareils.map((a) => {
      const adresse = a.adresse ?? analyse.pilotes?.get(a.pilote)?.pilote.adresse;
      return { nom: a.nom, bus: a.bus, pilote: a.pilote, ...(adresse !== undefined ? { adresse } : {}), ligne: a.ligne };
    }),
  };
}

const texteEcrit = (e: Expression | undefined): string => (e?.type === 'Chaine' ? e.parties.map((p) => ('valeur' in p ? p.valeur : '')).join('') : '');

/** Les tables des nœuds ROS 2 : messages reçus, publications (chaque couple message et sujet), services, paramètres, états. */
function construireRos(m: Programme['micrologiciel'] & object): RosRI | undefined {
  if (!m.ros) return undefined;
  const noeuds = m.ros.noeuds;
  const types = m.ros.types;
  const champsDe = (variable: string, message: string): ChampRosRI[] =>
    feuillesDe(message, types).map((f) => ({
      chemin: f.chemin, variable: nomAPlat(variable, f.chemin),
      ...(f.liste ? { liste: true as const } : {}),
      ...(f.type === 'string' ? (f.liste ? { listeTextes: true as const } : { texte: true as const }) : {}),
      ...(f.type === 'bool' ? { booleen: true as const } : {}),
      ...(f.twist ? { twist: true as const } : {}),
    }));

  const noeudDe = (nom: string) => Math.max(0, noeuds.findIndex((n) => n.nom === nom));
  const messageDe = new Map(noeuds.flatMap((n, i) => n.messages.map((x) => [x.nom, { message: x.message, noeud: i }] as const)));
  const recevoirs = m.evenements.flatMap((e) => (e.genre === 'message' ? [{ noeud: noeudDe(e.noeud), nom: e.nom, message: e.message, sujet: texteEcrit(e.sujet), champs: champsDe(e.nom, e.message), ligne: e.ligne }] : []));
  // Les publications : chaque « publier x sur "/s" » du micrologiciel (dans une minuterie ou dans un bloc).
  const publications: RosRI['publications'] = [];
  const vus = new Set<unknown>();
  const parcourir = (x: unknown) => {
    if (!x || typeof x !== 'object' || vus.has(x)) return;
    vus.add(x);
    const a = x as { type?: string; operation?: string; noms?: string[]; valeur?: Expression };
    if (a.type === 'ActionRos' && a.operation === 'publier') {
      const variable = a.noms![0]!;
      const sujet = texteEcrit(a.valeur);
      const connu = messageDe.get(variable);
      if (connu && !publications.some((p) => p.variable === variable && p.sujet === sujet)) {
        publications.push({ noeud: connu.noeud, variable, message: connu.message, sujet, champs: champsDe(variable, connu.message) });
      }
    }
    for (const v of Object.values(x)) parcourir(v);
  };
  parcourir([m.corps, m.taches, m.evenements]);
  return {
    types,
    messages: noeuds.flatMap((n) => n.messages.map((m) => ({ ...m, champs: champsDe(m.nom, m.message) }))),
    noeuds: noeuds.map((n) => ({ nom: n.nom, ligne: n.ligne })),
    recevoirs,
    publications,
    services: m.evenements.flatMap((e) => (e.genre === 'service' ? [{ noeud: noeudDe(e.noeud), nom: e.nom, ligne: e.ligne }] : [])),
    parametres: noeuds.flatMap((n, i) => n.parametres.map((q) => ({ noeud: i, nom: q.nom, ligne: q.ligne }))),
    etats: ['normal', ...m.ros.etats.filter((e) => e !== 'normal')],
  };
}
