import type { Action, Application, Ecran, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import { sousActions } from '../../ri/actions.js';
import { camel, chaine } from './noms.js';

/** Une lecture du chargement d'une page, dont la réponse peut servir de valeur de départ. */
export interface LectureDuChargement {
  variable: string;
  /** L'adresse en TypeScript, telle que la page la lit (« `/api/produits/${encodeURIComponent(id)}` »). */
  code: string;
  /** L'adresse avec « :id » pour un paramètre de page, pour la préparer depuis un lien. */
  modele: string;
  /** « ?produit=… » : le filtre déduit d'un « calcul … = photos dont produit est egal a id ». */
  filtre?: { champ: string; parametre: string };
  /** Vrai si tout le monde peut lire cette route du serveur (seules celles-là se préparent). */
  publique: boolean;
}

/** Les adresses (« /api/produits ») des routes du serveur que tout le monde peut lire. */
export function routesPubliques(application: Application): Set<string> {
  return new Set(
    application.serveurs.flatMap((s) => s.routes.filter((r) => r.droits.lire === 'tout_le_monde').map((r) => r.chemin ?? `/api/${r.adresse.replace(/^\/+/, '')}`)),
  );
}

/** Toutes les valeurs d'un objet de la RI, en profondeur (les nœuds « variable » compris). */
function* noeuds(objet: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(objet)) {
    for (const element of objet) yield* noeuds(element);
  } else if (objet !== null && typeof objet === 'object') {
    yield objet as Record<string, unknown>;
    for (const valeur of Object.values(objet)) yield* noeuds(valeur);
  }
}

const lectureSimple = (a: Action): a is Extract<Action, { type: 'requete' }> =>
  a.type === 'requete' && a.source === undefined && a.resultat !== undefined && (a.mode === 'lire' || a.mode === 'lireUn') && a.filtrant === undefined && a.morceaux === undefined;

/**
 * « calcul ses_photos = photos dont produit est egal a id » juste après
 * « envoyer requete vers "photos" dans photos » : si la page ne se sert de
 * « photos » que par ce filtre, sur un paramètre de la page (qui ne change
 * pas pendant la lecture), la lecture ne demande que ces éléments au serveur
 * (« ?produit=… »). Le filtre de la page reste : il donne le même résultat,
 * même avec un serveur qui ignorerait la demande.
 */
function filtreDeduit(ecran: Ecran, variable: string): { champ: string; parametre: string } | undefined {
  const parametres = ecran.parametresAdresse ?? [];
  if (parametres.length === 0) return undefined;
  let trouve: { champ: string; parametre: string } | undefined;
  let filtres = 0;
  for (const calcul of ecran.calculs) {
    const v = calcul.valeur;
    if (v.type !== 'filtre' || v.liste.type !== 'variable' || v.liste.nom !== variable) continue;
    const test = v.test;
    if (estCombine(test) || test.negation || test.operateur !== 'egal' || !test.droite) return undefined;
    if (test.gauche.type !== 'variable' || !v.champs.includes(test.gauche.nom)) return undefined;
    if (test.droite.type !== 'variable' || !parametres.includes(test.droite.nom)) return undefined;
    const ici = { champ: test.gauche.nom, parametre: test.droite.nom };
    if (trouve && (trouve.champ !== ici.champ || trouve.parametre !== ici.parametre)) return undefined;
    trouve = ici;
    filtres++;
  }
  if (!trouve) return undefined;
  // La liste ne sert nulle part ailleurs : chaque lecture de « photos » est l'un de ces filtres.
  const tout = [ecran.vue, ecran.calculs.map((c) => c.valeur), ecran.gestionnaires];
  let lectures = 0;
  for (const noeud of noeuds(tout)) {
    if (noeud.type === 'variable' && noeud.nom === variable) lectures++;
    // Un autre usage nommé (changée, ajoutée, état de requête…) : pas de filtre.
    else if (noeud.type !== 'requete' && ['nom', 'liste', 'variable', 'resultat'].some((cle) => noeud[cle] === variable)) return undefined;
  }
  return lectures === filtres ? trouve : undefined;
}

/**
 * Les lectures du serveur faites au chargement de la page (au premier niveau,
 * hors condition) dans une variable de la page : leur dernière réponse est
 * la valeur de départ de la variable. Une adresse qui dépend d'autre chose
 * qu'un paramètre de la page n'en fait pas partie.
 */
export function lecturesDuChargement(ecran: Ecran, publiques: Set<string> = new Set()): LectureDuChargement[] {
  const parametres = ecran.parametresAdresse ?? [];
  const variables = new Set(ecran.etat.filter((e) => !e.memorisee).map((e) => e.nom));
  // Une variable remplie par plusieurs lectures n'a pas une seule adresse : elle est laissée de côté.
  const aplatir = (actions: Action[]): Action[] => actions.flatMap((a) => [a, ...aplatir(sousActions(a).flat())]);
  const toutes = ecran.gestionnaires.flatMap((g) => aplatir(g.actions));
  const remplie = (nom: string) => toutes.filter((a) => a.type === 'requete' && a.resultat === nom).length;
  const resultat: LectureDuChargement[] = [];
  for (const gestionnaire of ecran.gestionnaires.filter((g) => g.declencheur === 'chargement')) {
    for (const action of gestionnaire.actions) {
      if (!lectureSimple(action) || !variables.has(action.resultat!) || remplie(action.resultat!) !== 1) continue;
      const variable = action.resultat!;
      const publique = publiques.has(action.adresse);
      if (action.mode === 'lireUn') {
        const id: Valeur | undefined = action.donnees[0];
        if (id?.type !== 'variable' || !parametres.includes(id.nom)) continue;
        resultat.push({ variable, code: `\`${action.adresse}/\${encodeURIComponent(${camel(id.nom)})}\``, modele: `${action.adresse}/:${camel(id.nom)}`, publique });
        continue;
      }
      const filtre = filtreDeduit(ecran, variable);
      resultat.push(
        filtre
          ? { variable, code: adresseFiltree(action.adresse, filtre), modele: `${action.adresse}?${encodeURIComponent(filtre.champ)}=:${camel(filtre.parametre)}`, filtre, publique }
          : { variable, code: chaine(action.adresse), modele: action.adresse, publique },
      );
    }
  }
  return resultat;
}

/**
 * « `/api/produits?limite=${encodeURIComponent(21)}&depuis=${encodeURIComponent(n)}` » : le morceau d'une
 * liste lue « par 20 » sur le serveur du fichier.
 */
export function adresseAvecParametres(adresse: string, filtrant: { cle: string; valeur: Valeur }[], x: (valeur: Valeur) => string): string {
  return `\`${adresse}?${filtrant.map((f) => `${encodeURIComponent(f.cle)}=\${encodeURIComponent(${x(f.valeur)})}`).join('&')}\``;
}

/** « `/api/photos?produit=${encodeURIComponent(id)}` ». */
function adresseFiltree(adresse: string, filtre: { champ: string; parametre: string }): string {
  return `\`${adresse}?${encodeURIComponent(filtre.champ)}=\${encodeURIComponent(${camel(filtre.parametre)})}\``;
}
