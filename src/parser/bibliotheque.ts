/**
 * « utiliser bibliotheque "m" : » puis, décalées, les fonctions C qu'un programme appelle (validé le 30 novembre 2026) :
 *
 *     utiliser bibliotheque "m" :
 *         fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"
 *         fonction angle avec y (nombre) et x (nombre) rend nombre depuis "atan2"
 *
 * Chaque fonction a un nom Humalis, ses valeurs reçues avec leur type, ce qu'elle rend, et son nom C après « depuis ».
 * Elle s'appelle comme une fonction écrite en Humalis, pour les cibles C et carte. Les autres cibles la refusent
 * avec sa ligne. Les types : nombre (double), nombre entier (int), texte (const char *), booleen (bool) ; sans « rend », la
 * fonction C ne rend rien (void).
 */
import type { DefinitionFonction, TypeAnnote } from './ast.js';
import type { FluxTokens } from './fluxTokens.js';
import { ErreurSyntaxique } from './erreurs.js';
import { cheminNatifValide } from './chemin-natif.js';
import { chaqueLigne, estLeMot } from './parser.js';

/** Les types qu'une fonction C reçoit ou rend. */
const MOTS_C = new Set(('auto break case char const continue default do double else enum extern float for goto if inline int long register restrict return short signed sizeof static struct switch typedef union unsigned void volatile while _Alignas _Alignof _Atomic _Bool _Complex _Generic _Imaginary _Noreturn _Static_assert _Thread_local bool true false').split(' '));
const TYPES_C = new Set(['nombre', 'texte', 'booleen']);

function verifierType(type: TypeAnnote, ou: string, ligne: number): void {
  if (!TYPES_C.has(type.genre) || type.ouRien) {
    throw new ErreurSyntaxique(`${ou} : une fonction C reçoit et rend un nombre, un nombre entier, un texte ou un booleen.`, ligne);
  }
}

/** Le bloc entier : une définition de fonction (sans corps) par ligne. */
/** Les types qu'une fonction de bibliothèque web reçoit ou rend : texte, nombre, vrai ou faux, listes, types déclarés. */
function verifierTypeWeb(type: TypeAnnote, ou: string, ligne: number): void {
  const bon = (t: TypeAnnote): boolean => {
    if (t.genre === 'liste') return bon(t.de);
    if (t.genre === 'nomme') return !t.arguments?.length;
    return (t.genre === 'texte' || t.genre === 'booleen' || t.genre === 'nombre') && !('bornes' in t && t.bornes) && !('unite' in t && t.unite);
  };
  if (!bon(type)) throw new ErreurSyntaxique(`${ou} : une fonction de bibliothèque web reçoit et rend du texte, des nombres, des booleens, des listes ou des fiches d'un type déclaré (avec « ou rien » si la valeur peut manquer).`, ligne);
}

/**
 * L'adresse d'une bibliothèque web : « /navigateur.js » (un fichier du site, chargé au premier appel), « ./outils/x.js »
 * (un fichier à côté du programme, recopié dans le site), ou un nom de paquet (« marked »). Jamais un autre site.
 */
function verifierAdresseWeb(adresse: string, ligne: number): void {
  if (/^[a-z][a-z0-9+.-]*:/i.test(adresse) || adresse.startsWith('//')) {
    throw new ErreurSyntaxique(`« ${adresse} » : une bibliothèque se charge depuis le site lui-même (« /outils/bibliotheque.js »), d'un fichier à côté du programme (« ./outils/bibliotheque.js ») ou d'un paquet (« marked »), jamais d'un autre site.`, ligne);
  }
  if (adresse.split('/').includes('..')) throw new ErreurSyntaxique(`« ${adresse} » : le chemin d'une bibliothèque ne remonte pas avec « .. » ; placez le fichier à côté du programme ou dans un de ses dossiers.`, ligne);
  const site = adresse.startsWith('/') && /^\/[A-Za-z0-9._~\/-]+$/.test(adresse);
  const voisin = adresse.startsWith('./') && /^\.\/[A-Za-z0-9._~\/-]+\.(?:js|mjs|ts)$/.test(adresse);
  const paquet = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:\/[A-Za-z0-9._~-]+)*$/.test(adresse);
  if (!site && !voisin && !paquet) {
    throw new ErreurSyntaxique(`« ${adresse} » n'est pas une adresse de bibliothèque : écrivez « /outils/bibliotheque.js » (un fichier du site), « ./outils/bibliotheque.js » (à côté du programme) ou un nom de paquet (« marked »).`, ligne);
  }
}

export function analyserBibliotheque(flux: FluxTokens, typeAnnote: (flux: FluxTokens, description: string) => TypeAnnote): DefinitionFonction[] {
  const debut = flux.avancer();
  const code = estLeMot(flux.avancer(), 'code');
  if (code) flux.avancer(); // c
  const phrase = code ? 'utiliser code c' : 'utiliser bibliotheque';
  const nomSource = flux.attendre('CHAINE', undefined, code ? 'le chemin du fichier C entre guillemets' : 'le nom de la bibliothèque C entre guillemets').valeur;
  if (code && !cheminNatifValide(nomSource, 'c')) {
    throw new ErreurSyntaxique(`« ${nomSource} » n'est pas un chemin relatif de fichier C : écrivez par exemple « ./natif/mesure.c », sans dossier « .. ».`, debut.ligne);
  }
  // « depuis web "/navigateur.js" » : une bibliothèque JavaScript, chargée par la page (web, site statique, bureau).
  let web: string | undefined;
  if (!code && estLeMot(flux.actuel(), 'depuis') && estLeMot(flux.regarder(1), 'web')) {
    flux.avancer();
    flux.avancer();
    const adresse = flux.attendre('CHAINE', undefined, 'l\'adresse de la bibliothèque entre guillemets (depuis web "/navigateur.js")');
    verifierAdresseWeb(adresse.valeur, adresse.ligne);
    web = adresse.valeur;
    if (nomSource.trim() === '' || nomSource.length > 60) throw new ErreurSyntaxique('le nom de la bibliothèque s\'écrit entre guillemets, en 60 caractères au plus : utiliser bibliotheque "compilateur" depuis web "/navigateur.js" :', debut.ligne);
  }
  if (!code && web === undefined && !/^[A-Za-z0-9_][A-Za-z0-9_.+-]*$/.test(nomSource)) throw new ErreurSyntaxique(`« ${nomSource} » n'est pas un nom de bibliothèque C : écrivez son nom seul, comme « m » pour la bibliothèque mathématique (-lm).`, debut.ligne);
  flux.attendre('PONCTUATION', ':', 'deux-points après le chemin ou le nom, puis les fonctions en dessous, décalées');
  const source = code ? { fichier: { chemin: nomSource, ligne: debut.ligne } } : { bibliotheque: nomSource };
  const fonctions: DefinitionFonction[] = [];
  chaqueLigne(flux, () => {
    const ligne = flux.actuel();
    if (!estLeMot(ligne, 'fonction')) throw new ErreurSyntaxique(web !== undefined ? `dans « utiliser bibliotheque … depuis web », chaque ligne déclare une fonction : fonction compiler avec source (texte) rend texte depuis "compiler"` : `dans « ${phrase} », chaque ligne déclare une fonction C : fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"`, ligne.ligne);
    flux.avancer();
    const { nom } = flux.attendreNom('le nom Humalis de la fonction');
    const parametres: DefinitionFonction['parametres'] = [];
    if (flux.accepter('MOT_CLE', 'avec')) {
      do {
        const p = flux.attendreNom('le nom d\'une valeur que reçoit la fonction');
        flux.attendre('PONCTUATION', '(', `le type de « ${p.nom} » entre parenthèses : ${web !== undefined ? 'une fonction de bibliothèque' : 'une fonction C'} dit le type de chaque valeur (x (${web !== undefined ? 'texte' : 'nombre'}))`);
        const type = typeAnnote(flux, web !== undefined ? `le type de « ${p.nom} » (texte, nombre, booleen, liste de …, ou un type déclaré)` : `le type de « ${p.nom} » (nombre, nombre entier, texte ou booleen)`);
        flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après le type de « ${p.nom} »`);
        if (web !== undefined) verifierTypeWeb(type, `« ${p.nom} »`, p.ligne);
        else verifierType(type, `« ${p.nom} »`, p.ligne);
        parametres.push({ nom: p.nom, type, ligne: p.ligne });
      } while (flux.accepter('MOT_CLE', 'et'));
    }
    let retour: TypeAnnote | undefined;
    if (estLeMot(flux.actuel(), 'rend')) {
      flux.avancer();
      retour = typeAnnote(flux, web !== undefined ? 'le type de la valeur rendue (texte, nombre, booleen, liste de …, ou un type déclaré)' : 'le type de la valeur rendue (nombre, nombre entier, texte ou booleen)');
      if (web !== undefined) verifierTypeWeb(retour, `ce que rend « ${nom} »`, ligne.ligne);
      else verifierType(retour, `ce que rend « ${nom} »`, ligne.ligne);
    }
    if (web !== undefined) {
      if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique(`écrivez « depuis » puis le nom de la fonction dans la bibliothèque : fonction ${nom} … depuis "${nom}"`, ligne.ligne);
      flux.avancer();
      const symboleWeb = flux.attendre('CHAINE', undefined, 'le nom de la fonction dans la bibliothèque, entre guillemets').valeur;
      if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(symboleWeb)) throw new ErreurSyntaxique(`« ${symboleWeb} » n'est pas un nom de fonction JavaScript (des lettres sans accent, des chiffres, « _ » et « $ »).`, ligne.ligne);
      fonctions.push({ type: 'Fonction', nom, parametres, ...(retour ? { retour } : {}), corps: [], externe: { bibliotheque: nomSource, web, symbole: symboleWeb }, ligne: ligne.ligne });
      return;
    }
    if (!estLeMot(flux.actuel(), 'depuis')) throw new ErreurSyntaxique(`écrivez « depuis » puis le nom de la fonction en C : fonction ${nom} … depuis "cbrt"`, ligne.ligne);
    flux.avancer();
    const symbole = flux.attendre('CHAINE', undefined, 'le nom de la fonction en C entre guillemets (depuis "cbrt")').valeur;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(symbole) || MOTS_C.has(symbole)) throw new ErreurSyntaxique(`« ${symbole} » n'est pas un nom de fonction C (des lettres sans accent, des chiffres et « _ »).`, ligne.ligne);
    fonctions.push({ type: 'Fonction', nom, parametres, ...(retour ? { retour } : {}), corps: [], externe: source.fichier ? { fichier: { ...source.fichier }, symbole } : { bibliotheque: nomSource, symbole }, ligne: ligne.ligne });
  });
  if (fonctions.length === 0) throw new ErreurSyntaxique(`« ${phrase} » déclare au moins une fonction, décalée en dessous : fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"`, debut.ligne);
  return fonctions;
}
