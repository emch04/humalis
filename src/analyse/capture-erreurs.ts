/**
 * « quand une erreur arrive », dans une page comme dans un serveur : une seule lecture, par liste blanche.
 *
 * Une valeur envoyée ne vient que de l'erreur (erreur.…), d'une valeur écrite, de « identifiant unique » ou de
 * « maintenant », à toute profondeur et à travers les calculs du bloc. Rien d'autre n'a de traduction ici : une variable
 * de page, un champ, une source, la session ou une forme nouvelle du langage sont refusés parce qu'ils ne sont pas prévus.
 */
import type { Expression, FonctionAnonyme, Instruction, InstructionServeur, JetonSource } from '../parser/ast.js';
import type { CaptureRI, ChampAppelRI, ChampErreurRI, RequeteCaptureRI, ValeurCaptureRI } from '../ri/types.js';
import { simplifier } from './elements.js';
import { ressembleAUnSecret } from './sources.js';
import { proposerNom } from './suggestions.js';

type Erreur = (message: string, ligne: number) => void;

/** Ce que la capture sait d'une valeur : assez pour lire un champ ou parcourir une liste. */
type TypeCapture = 'simple' | 'inconnu' | { fiche: Map<string, TypeCapture> } | { liste: TypeCapture };

const APPEL: TypeCapture = { fiche: new Map((['fichier', 'fonction', 'ligne', 'du_projet'] satisfies ChampAppelRI[]).map((nom) => [nom, 'simple'])) };
const CHAMPS_ERREUR: Record<ChampErreurRI, TypeCapture> = {
  message: 'simple', type: 'simple', pile: 'simple', appels: { liste: APPEL }, ligne: 'simple', page: 'simple', version: 'simple', date: 'simple', plateforme: 'simple',
};

/** Les noms qui annoncent une donnée sensible ; le serveur n'a jamais refusé « contenu » ni « authorization » au premier niveau. */
const SENSIBLES = /mot.?de.?passe|password|passwd|secret|token|jeton|formulaire/i;
const SENSIBLES_PAGE = /authorization|contenu/i;

/** Variables internes réservées au serveur : jamais lisibles par la capture des erreurs. */
const VARIABLES_RESERVEES = new Set([
  'DATABASE_URL', 'JWT_SECRET', 'JWT_PRIVATE_KEY', 'JWT_PUBLIC_KEY',
  'ENCRYPTION_KEY', 'HUMALIS_BASE', 'HUMALIS_SERVICE_CLE_PRIVEE', 'HUMALIS_PAIEMENT_SECRET',
]);

/** Un nom de variable d'environnement : des majuscules, des chiffres et « _ » (ERREURS_CLE). */
export function verifierNomEnvironnement(nom: string, ligne: number, erreur: Erreur): void {
  if (!/^[A-Z_][A-Z0-9_]*$/.test(nom)) erreur(`« ${nom} » n'est pas un nom de variable d'environnement : des majuscules, des chiffres et « _ », comme "ERREURS_CLE".`, ligne);
  else if (VARIABLES_RESERVEES.has(nom)) erreur(`la variable d'environnement « ${nom} » est réservée au serveur et ne peut pas être lue par la capture des erreurs.`, ligne);
}

interface Local {
  code: string;
  type: TypeCapture;
  /** Vrai si cette valeur provient d'un « transformer » (refusé dans un autre « transformer »). */
  transforme?: boolean;
}

class LectureCapture {
  private readonly calculs = new Map<string, Local & { ligne: number }>();
  private readonly codes = new Set<string>();
  /** Les paramètres de « transformer … avec (appel donne …) », du plus extérieur au plus proche. */
  private readonly elements: { nom: string; local: Local }[] = [];

  constructor(private readonly lieu: 'page' | 'serveur', private readonly erreur: Erreur) {}

  lire(corps: (Instruction | InstructionServeur)[], jeton: JetonSource | undefined, ligne: number): CaptureRI {
    const capture: CaptureRI = { calculs: [], requetes: [] };
    let autre = false;
    for (const i of corps) {
      if (i.type === 'ValeurServeur' || (i.type === 'Variable' && i.calcul)) {
        const { valeur, type, transforme } = this.valeur(i.valeur);
        const code = this.declarer(i.nom, type, i.ligne, transforme);
        if (code) capture.calculs.push({ nom: i.nom, code, valeur });
      } else if (i.type === 'Requete' || i.type === 'RequeteServeur') {
        const requete = this.requete(i);
        capture.requetes.push({ ...requete, ...(jeton ? { jeton: { genre: jeton.genre, valeur: jeton.valeur, place: jeton.place } } : {}) });
      } else {
        autre = true;
        this.erreur('dans « quand une erreur arrive », seules les requêtes HTTP et les lignes « calcul » sont disponibles.', i.ligne);
      }
    }
    if (capture.requetes.length === 0 && !autre) this.erreur('« quand une erreur arrive » demande au moins une requête : envoyer requete vers "https://…" avec message = erreur.message', ligne);
    return capture;
  }

  private requete(i: Extract<Instruction, { type: 'Requete' }> | Extract<InstructionServeur, { type: 'RequeteServeur' }>): RequeteCaptureRI {
    const page = i.type === 'Requete';
    if ((page ? i.resultat : i.dans) !== undefined) this.erreur('dans « quand une erreur arrive », la requête s’écrit sans « dans » : rien n\'attend sa réponse.', i.ligne);
    // Tout ce qu'une requête sait faire d'autre (une source, un service, l'attente hors ligne, des valeurs dans l'adresse…).
    const enPlus = page
      ? i.source ?? i.serveur ?? i.filtrant ?? i.tranche ?? i.morceau ?? i.suite ?? (i.direct || i.enAttente || i.parId || undefined)
      : i.source;
    if (i.morceaux !== undefined) this.erreur(`dans « quand une erreur arrive », l'adresse « ${i.adresse} » est fixe : retirez les {…}, et envoyez la valeur dans un champ (avec page = erreur.page).`, i.ligne);
    else if (enPlus !== undefined) this.erreur('dans « quand une erreur arrive », la requête a une adresse fixe et des champs, sans source, sans service, sans « avec id », « en direct » ni « hors ligne ».', i.ligne);
    else if (i.adresseEnvironnement !== undefined) verifierNomEnvironnement(i.adresseEnvironnement, i.ligne, this.erreur);
    else if (!/^https:\/\/[^\s/?#]+(?:[/?#][^\s]*)?$/i.test(i.adresse) || !URL.canParse(i.adresse)) this.erreur('la capture des erreurs exige une adresse HTTPS complète.', i.ligne);
    else {
      const url = new URL(i.adresse);
      if (url.username || url.password) this.erreur('la capture des erreurs refuse les identifiants intégrés dans l’adresse : utilisez « jeton secret depuis l\'environnement … ».', i.ligne);
    }
    const donnees = page ? i.donnees.map((valeur, k) => ({ nom: i.cles?.[k], valeur })) : i.champs;
    if (donnees.length === 0) this.erreur('la requête de « quand une erreur arrive » demande des champs : avec message = erreur.message', i.ligne);
    const champs = this.champs(donnees, i.ligne);
    return { adresse: i.adresseEnvironnement !== undefined ? '' : i.adresse, ...(i.adresseEnvironnement !== undefined ? { adresseEnvironnement: i.adresseEnvironnement } : {}), champs: champs.map(({ nom, valeur }) => ({ nom, valeur })) };
  }

  /** Les champs d'une requête ou d'une fiche : un nom chacun, une seule fois, jamais sensible, à tous les niveaux. */
  private champs(donnees: { nom?: string; valeur: Expression }[], ligne: number): { nom: string; valeur: ValeurCaptureRI; type: TypeCapture }[] {
    const vus = new Set<string>();
    return donnees.map(({ nom, valeur }) => {
      if (nom === undefined) this.erreur('dans « quand une erreur arrive », chaque valeur envoyée porte un nom : avec message = erreur.message', ligne);
      else {
        if (vus.has(nom)) this.erreur(`le champ « ${nom} » est envoyé deux fois dans la requête.`, ligne);
        vus.add(nom);
        const lisible = `${nom} ${nom.normalize('NFD').replace(/\p{M}/gu, '')}`;
        if (SENSIBLES.test(lisible) || (this.lieu === 'page' && SENSIBLES_PAGE.test(lisible))) this.erreur(`le champ « ${nom} » ne peut pas être envoyé par une capture d'erreur.`, ligne);
      }
      return { nom: nom ?? '', ...this.valeur(valeur) };
    });
  }

  private declarer(nom: string, type: TypeCapture, ligne: number, transforme = false): string | undefined {
    const deja = this.calculs.get(nom);
    if (nom === 'erreur') this.erreur('« erreur » est déjà le nom de l\'erreur reçue : donnez un autre nom au calcul.', ligne);
    else if (deja) this.erreur(`le calcul « ${nom} » est déjà écrit ligne ${deja.ligne}.`, ligne);
    else {
      const code = this.nomDeCode('calcul', nom);
      this.calculs.set(nom, { code, type, ligne, transforme });
      return code;
    }
    return undefined;
  }

  /** « calculPile », « unAppel » : un nom sans accent ni mot réservé, valable dans le langage de chaque cible. */
  private nomDeCode(prefixe: string, nom: string): string {
    const base = prefixe + simplifier(nom).split(/[^a-z0-9]+/i).filter(Boolean).map((m) => m[0]!.toUpperCase() + m.slice(1)).join('');
    let code = base;
    for (let n = 2; this.codes.has(code); n++) code = `${base}${n}`;
    this.codes.add(code);
    return code;
  }

  private refuser(e: { ligne: number }, quoi: string): { valeur: ValeurCaptureRI; type: TypeCapture } {
    this.erreur(`${quoi} ne peut pas partir dans un rapport d'erreur : une valeur envoyée est un champ de l'erreur (erreur.message…), un texte, un nombre, « vrai » ou « faux », « identifiant unique », « maintenant », ou un calcul écrit plus haut dans le bloc.`, e.ligne);
    return { valeur: { genre: 'fixe', valeur: '' }, type: 'inconnu' };
  }

  private local(nom: string, ligne?: number): { valeur: ValeurCaptureRI; type: TypeCapture; transforme?: boolean } | undefined {
    const trouve = [...this.elements].reverse().find((x) => x.nom === nom)?.local ?? this.calculs.get(nom);
    if (!trouve) return undefined;
    if (trouve.transforme && this.elements.length > 0 && ligne !== undefined) {
      this.erreur('dans « quand une erreur arrive », un résultat de « transformer » ne peut pas être lu dans un autre « transformer ».', ligne);
      return { valeur: { genre: 'fixe', valeur: '' }, type: 'inconnu' };
    }
    return { valeur: { genre: 'local', code: trouve.code }, type: trouve.type, transforme: trouve.transforme };
  }

  private valeur(e: Expression): { valeur: ValeurCaptureRI; type: TypeCapture; transforme?: boolean } {
    switch (e.type) {
      case 'Nombre':
      case 'Booleen':
        if (typeof e.valeur === 'number' && !Number.isFinite(e.valeur)) return this.refuser(e, 'ce nombre');
        return { valeur: { genre: 'fixe', valeur: e.valeur }, type: 'simple' };
      case 'Chaine':
        return this.texte(e);
      case 'DateDuJour':
        return e.maintenant ? { valeur: { genre: 'maintenant' }, type: 'simple' } : this.refuser(e, '« aujourd\'hui »');
      case 'Reference':
        return this.local(e.nom, e.ligne) ?? this.refuser(e, `« ${e.nom} »`);
      case 'AccesChamp':
        return this.acces(e);
      case 'Fiche': {
        const champs = this.champs(e.champs, e.ligne);
        return { valeur: { genre: 'fiche', champs: champs.map(({ nom, valeur }) => ({ nom, valeur })) }, type: { fiche: new Map(champs.map((c) => [c.nom, c.type])) } };
      }
      case 'Liste': {
        const elements = e.elements.map((x) => this.valeur(x));
        const types = new Set(elements.map((x) => x.type));
        return { valeur: { genre: 'liste', elements: elements.map((x) => x.valeur) }, type: { liste: types.size === 1 ? elements[0]!.type : 'inconnu' } };
      }
      case 'ListeAvecFonction':
        if (e.operation === 'transformer' && e.fonction.type === 'FonctionAnonyme') return this.transformer(e.liste, e.fonction, e.ligne);
        break;
      case 'OperationGeneraliste':
        if (e.operation === 'identifiantUnique' && e.arguments.length === 0) return { valeur: { genre: 'identifiant' }, type: 'simple' };
        if (e.operation === 'inverse' && e.arguments.length === 1) return this.inverser(e.arguments[0]!, e.ligne);
        break;
      // Dans un serveur, « inverse de pile » se lit comme une table : aucune table n'existe dans ce bloc.
      case 'TableLue':
        if (e.table === 'inverse') return this.inverser(e.cle, e.ligne);
        break;
      default:
    }
    return this.refuser(e, 'cette valeur');
  }

  /** Un texte écrit. Un serveur y lit aussi les champs simples de l'erreur : "Panne : {erreur.message}". */
  private texte(e: Extract<Expression, { type: 'Chaine' }>): { valeur: ValeurCaptureRI; type: TypeCapture } {
    const parties = e.parties.map((p): { texte: string } | { champ: ChampErreurRI } | undefined => {
      if (p.type === 'texte') return { texte: p.valeur };
      const champ = p.type === 'variable' && this.lieu === 'serveur' && !this.local('erreur') && p.valeur.startsWith('erreur.') ? p.valeur.slice('erreur.'.length) : '';
      return Object.hasOwn(CHAMPS_ERREUR, champ) && champ !== 'appels' ? { champ: champ as ChampErreurRI } : undefined;
    });
    if (parties.some((p) => p === undefined)) return this.refuser(e, 'un texte avec une valeur entre accolades');
    const lues = parties as ({ texte: string } | { champ: ChampErreurRI })[];
    if (lues.every((p) => 'texte' in p)) return { valeur: { genre: 'fixe', valeur: lues.map((p) => ('texte' in p ? p.texte : '')).join('') }, type: 'simple' };
    return { valeur: { genre: 'texte', parties: lues }, type: 'simple' };
  }

  private acces(e: Extract<Expression, { type: 'AccesChamp' }>): { valeur: ValeurCaptureRI; type: TypeCapture } {
    if (e.objet.type === 'Reference' && e.objet.nom === 'erreur' && !this.local('erreur')) {
      if (Object.hasOwn(CHAMPS_ERREUR, e.champ)) return { valeur: { genre: 'erreur', champ: e.champ as ChampErreurRI }, type: CHAMPS_ERREUR[e.champ as ChampErreurRI] };
      const noms = Object.keys(CHAMPS_ERREUR);
      this.erreur(`la capture ne connaît pas « erreur.${e.champ} » : champs disponibles : ${noms.join(', ')}.${proposerNom(e.champ, noms)}`, e.ligne);
      return { valeur: { genre: 'fixe', valeur: '' }, type: 'inconnu' };
    }
    if (e.objet.type !== 'Reference' && e.objet.type !== 'AccesChamp') return this.refuser(e, 'cette valeur');
    const objet = this.valeur(e.objet);
    const rate = { valeur: { genre: 'fixe', valeur: '' } as ValeurCaptureRI, type: 'inconnu' as TypeCapture };
    // Déjà refusé : un seul message.
    if (objet.valeur.genre === 'fixe') return rate;
    if (typeof objet.type === 'string' || !('fiche' in objet.type)) {
      this.erreur(`dans « quand une erreur arrive », « .${e.champ} » se lit sur une fiche : ce qui est écrit avant le point n'est pas une fiche.`, e.ligne);
      return rate;
    }
    const type = objet.type.fiche.get(e.champ);
    if (type === undefined) {
      const noms = [...objet.type.fiche.keys()];
      this.erreur(`« ${e.champ} » n'existe pas ici. Champs : ${noms.join(', ')}.${proposerNom(e.champ, noms)}`, e.ligne);
      return rate;
    }
    return { valeur: { genre: 'acces', objet: objet.valeur, champ: e.champ }, type };
  }

  private transformer(liste: Expression, fonction: FonctionAnonyme, ligne: number): { valeur: ValeurCaptureRI; type: TypeCapture; transforme?: boolean } {
    if (this.elements.length > 0) {
      this.erreur('dans « quand une erreur arrive », un « transformer » ne peut pas être écrit dans un autre « transformer ».', ligne);
      return { valeur: { genre: 'fixe', valeur: '' }, type: 'inconnu' };
    }
    if (fonction.parametres.length !== 1) return this.refuser({ ligne }, 'une transformation à plusieurs noms');
    const lue = this.liste(liste, '« transformer »', ligne);
    const nom = fonction.parametres[0]!.nom;
    const code = this.nomDeCode('un', nom);
    this.elements.push({ nom, local: { code, type: lue.element } });
    const corps = this.valeur(fonction.corps);
    this.elements.pop();
    return { valeur: { genre: 'transformer', liste: lue.valeur, element: code, corps: corps.valeur }, type: { liste: corps.type }, transforme: true };
  }

  private inverser(liste: Expression, ligne: number): { valeur: ValeurCaptureRI; type: TypeCapture } {
    const lue = this.liste(liste, '« inverse de »', ligne);
    return { valeur: { genre: 'inverse', liste: lue.valeur }, type: { liste: lue.element } };
  }

  private liste(e: Expression, phrase: string, ligne: number): { valeur: ValeurCaptureRI; element: TypeCapture } {
    const { valeur, type } = this.valeur(e);
    if (typeof type !== 'string' && 'liste' in type) return { valeur, element: type.liste };
    // « inconnu » : la valeur a déjà été refusée.
    if (type !== 'inconnu') this.erreur(`dans « quand une erreur arrive », ${phrase} attend une liste, comme erreur.appels.`, ligne);
    return { valeur, element: 'inconnu' };
  }
}

/** En-têtes HTTP qu'une capture ne doit jamais écraser. */
const ENTETES_RESERVES = new Set(['content-type', 'content-length', 'host', 'transfer-encoding']);

/** La capture d'une page ou d'un serveur, lue et vérifiée. */
export function lireCapture(lieu: 'page' | 'serveur', capture: { corps: (Instruction | InstructionServeur)[]; jeton?: JetonSource; ligne: number }, erreur: Erreur): CaptureRI {
  if (capture.jeton?.genre === 'secret') verifierNomEnvironnement(capture.jeton.valeur, capture.jeton.ligne, erreur);
  else if (capture.jeton?.genre === 'public' && ressembleAUnSecret(capture.jeton.valeur)) {
    erreur('ce jeton public ressemble à un secret : utilisez « jeton secret depuis l\'environnement "…" » pour ne jamais le livrer dans l\'application.', capture.jeton.ligne);
  }
  if (capture.jeton?.place.genre === 'entete') {
    const nom = capture.jeton.place.nom;
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(nom) || ENTETES_RESERVES.has(nom.toLowerCase())) {
      erreur(`le nom d'en-tête « ${nom} » n'est pas autorisé dans « quand une erreur arrive ».`, capture.jeton.ligne);
    }
  } else if (capture.jeton?.place.genre === 'parametre' && !capture.jeton.place.nom.trim()) {
    erreur('le nom du paramètre d\'adresse ne peut pas être vide dans « quand une erreur arrive ».', capture.jeton.ligne);
  }
  return new LectureCapture(lieu, erreur).lire(capture.corps, capture.jeton, capture.ligne);
}
