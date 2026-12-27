/**
 * Ce que l'analyse vérifie d'une conversation en direct (src/parser/voix.ts) : la route, la source, son jeton
 * et les valeurs envoyées à l'ouverture. Un jeton ne part jamais dans l'adresse : les serveurs la notent.
 */
import type { Programme, Source } from '../parser/ast.js';
import type { ActionVoix } from '../parser/voix.js';
import type { TypeValeur } from './types.js';
import { routeDeSource, type InfoSource } from './sources.js';
import { proposerNom } from './suggestions.js';

type Erreur = (message: string, ligne: number) => void;

const TEXTE: TypeValeur = { genre: 'texte' };

/** Ce que contient la variable de « parler en direct … dans appel ». */
export const TYPE_APPEL_DIRECT: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'etat', type: TEXTE },
    { nom: 'entendu', type: TEXTE },
    { nom: 'dit', type: TEXTE },
    { nom: 'niveau', type: { genre: 'nombre' } },
    { nom: 'duree', type: { genre: 'nombre' } },
    { nom: 'fin', type: TEXTE },
  ],
};

/** Vrai si une page ou un composant du programme écrit « parler en direct ». */
export function parleEnDirect(programme: Programme): boolean {
  const voir = (noeud: unknown): boolean => {
    if (noeud === null || typeof noeud !== 'object') return false;
    if (Array.isArray(noeud)) return noeud.some(voir);
    const n = noeud as { type?: string; operation?: string };
    return (n.type === 'ActionVoix' && n.operation === 'parler') || Object.values(n).some(voir);
  };
  return voir(programme);
}

/** Les noms qui porteraient un jeton dans l'adresse. */
const NOMS_DE_JETON = new Set(['token', 'jeton', 'access_token', 'accesstoken', 'authorization', 'api_key', 'apikey', 'cle_api', 'jwt', 'secret']);

export function verifierParler(action: ActionVoix, sources: Map<string, InfoSource>, erreur: Erreur): void {
  const info = sources.get(action.source!);
  if (!info) {
    erreur(`aucune source « ${action.source} ». Sources : ${[...sources.keys()].join(', ') || 'aucune'}.${proposerNom(action.source!, sources.keys())}`, action.ligne);
    return;
  }
  const { source } = info;
  const route = routeDeSource(source, action.adresse!, action.morceaux);
  const enDirect = source.routes.filter((r) => r.direct);
  if (!route) {
    erreur(`aucune route « ${action.adresse} » dans la source « ${source.nom} ». Routes : ${source.routes.map((r) => r.adresse).join(', ') || 'aucune'}. Une conversation se déclare : route "${action.adresse}" : puis, en dessous, parler en direct.`, action.ligne);
    return;
  }
  if (!route.direct) {
    erreur(`la route « ${route.adresse} » de la source « ${source.nom} » n'ouvre pas de conversation : écrivez « parler en direct » en dessous d'elle${enDirect.length ? `, ou visez ${enDirect.map((r) => `« ${r.adresse} »`).join(', ')}` : ''}.`, action.ligne);
  }
  verifierJeton(source, action.ligne, erreur);
  for (const { cle } of action.parametres ?? []) {
    if (NOMS_DE_JETON.has(cle.toLowerCase())) erreur(`« ${cle} = … » partirait dans l'adresse de la conversation, que les serveurs notent : un jeton n'y va jamais, jamais dans l'adresse. Écrivez « session astratra » ou « jeton public "…" » dans la source « ${source.nom} ».`, action.ligne);
  }
}

function verifierJeton(source: Source, ligne: number, erreur: Erreur): void {
  if (source.jeton?.genre === 'secret') {
    erreur(`la source « ${source.nom} » a un jeton secret : la passerelle du serveur ne porte pas de conversation en direct. Écrivez « session astratra » (la connexion de la personne).`, ligne);
  } else if (source.jeton && source.jeton.place.genre !== 'autorisation') {
    erreur(`la source « ${source.nom} » met son jeton dans ${source.jeton.place.genre === 'parametre' ? 'un paramètre' : 'un en-tête à elle'} : pour parler en direct, un jeton part par la connexion elle-même, jamais dans l'adresse. Écrivez jeton public "…" sans « dans ».`, ligne);
  }
}
