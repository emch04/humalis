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
export function analyserBibliotheque(flux: FluxTokens, typeAnnote: (flux: FluxTokens, description: string) => TypeAnnote): DefinitionFonction[] {
  const debut = flux.avancer();
  const code = estLeMot(flux.avancer(), 'code');
  if (code) flux.avancer(); // c
  const phrase = code ? 'utiliser code c' : 'utiliser bibliotheque';
  const nomSource = flux.attendre('CHAINE', undefined, code ? 'le chemin du fichier C entre guillemets' : 'le nom de la bibliothèque C entre guillemets').valeur;
  if (code && !cheminNatifValide(nomSource, 'c')) {
    throw new ErreurSyntaxique(`« ${nomSource} » n'est pas un chemin relatif de fichier C : écrivez par exemple « ./natif/mesure.c », sans dossier « .. ».`, debut.ligne);
  }
  if (!code && !/^[A-Za-z0-9_][A-Za-z0-9_.+-]*$/.test(nomSource)) throw new ErreurSyntaxique(`« ${nomSource} » n'est pas un nom de bibliothèque C : écrivez son nom seul, comme « m » pour la bibliothèque mathématique (-lm).`, debut.ligne);
  flux.attendre('PONCTUATION', ':', 'deux-points après le chemin ou le nom, puis les fonctions en dessous, décalées');
  const source = code ? { fichier: { chemin: nomSource, ligne: debut.ligne } } : { bibliotheque: nomSource };
  const fonctions: DefinitionFonction[] = [];
  chaqueLigne(flux, () => {
    const ligne = flux.actuel();
    if (!estLeMot(ligne, 'fonction')) throw new ErreurSyntaxique(`dans « ${phrase} », chaque ligne déclare une fonction C : fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"`, ligne.ligne);
    flux.avancer();
    const { nom } = flux.attendreNom('le nom Humalis de la fonction');
    const parametres: DefinitionFonction['parametres'] = [];
    if (flux.accepter('MOT_CLE', 'avec')) {
      do {
        const p = flux.attendreNom('le nom d\'une valeur que reçoit la fonction');
        flux.attendre('PONCTUATION', '(', `le type de « ${p.nom} » entre parenthèses : une fonction C dit le type de chaque valeur (x (nombre))`);
        const type = typeAnnote(flux, `le type de « ${p.nom} » (nombre, nombre entier, texte ou booleen)`);
        flux.attendre('PONCTUATION', ')', `une parenthèse fermante ) après le type de « ${p.nom} »`);
        verifierType(type, `« ${p.nom} »`, p.ligne);
        parametres.push({ nom: p.nom, type, ligne: p.ligne });
      } while (flux.accepter('MOT_CLE', 'et'));
    }
    let retour: TypeAnnote | undefined;
    if (estLeMot(flux.actuel(), 'rend')) {
      flux.avancer();
      retour = typeAnnote(flux, 'le type de la valeur rendue (nombre, nombre entier, texte ou booleen)');
      verifierType(retour, `ce que rend « ${nom} »`, ligne.ligne);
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
