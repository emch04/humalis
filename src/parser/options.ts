/**
 * Les options de la ligne de commande (groupe A, validé le 1er décembre 2026) : au début d'un « programme : »,
 * « option sortie (texte) = "resultat.txt" : "le fichier écrit" ».
 *
 * Elles sont dépliées ici en code Humalis ordinaire, lu par le parser lui-même : une boucle qui parcourt `arguments`,
 * range chaque option dans sa variable, affiche l'aide (« --aide ») et refuse une option inconnue ou une valeur fausse
 * (code de sortie 2). Ce qui n'est pas une option reste dans `arguments` ; « -- » arrête les options. Toutes les cibles
 * d'un programme (Node et C) le traduisent sans code nouveau.
 */
import type { Instruction, OptionProgramme } from './ast.js';
import { ErreurSyntaxique } from './erreurs.js';

/** Le texte d'une option sur la ligne de commande : « --sortie », « --nom-long » pour « nom_long ». */
export const optionEcrite = (nom: string) => `--${nom.replace(/_/g, '-')}`;

const TYPE_ECRIT = { texte: 'texte', nombre: 'nombre', entier: 'nombre entier', booleen: 'booleen' } as const;

/** Un texte entre guillemets Humalis (les guillemets et les accolades restent du texte). */
const chaine = (texte: string) => `"${texte.replace(/"/g, '“').replace(/[{}]/g, (c) => (c === '{' ? '(' : ')'))}"`;

/** Le genre d'une option, d'après son type écrit ; refuse un type qui ne se lit pas sur la ligne de commande. */
function genreDe(option: OptionProgramme): keyof typeof TYPE_ECRIT {
  const t = option.typeAnnote;
  if (t.genre === 'texte') return 'texte';
  if (t.genre === 'booleen') return 'booleen';
  if (t.genre === 'nombre') return t.entier ? 'entier' : 'nombre';
  throw new ErreurSyntaxique(`« ${option.nom} » : une option est un texte, un nombre, un nombre entier ou un booléen (option ${option.nom} (texte) = "…" : "…").`, option.ligne);
}

/** La valeur par défaut, écrite en Humalis ; vérifiée contre le type. */
function defautEcrit(option: OptionProgramme, genre: keyof typeof TYPE_ECRIT): string | undefined {
  const d = option.defaut;
  if (d === undefined) return genre === 'booleen' ? 'faux' : undefined;
  const refus = () => new ErreurSyntaxique(`la valeur par défaut de « ${option.nom} » est ${typeof d === 'string' ? 'un texte' : typeof d === 'boolean' ? 'un booléen' : 'un nombre'} ; l'option est ${TYPE_ECRIT[genre]}.`, option.ligne);
  if (genre === 'texte') {
    if (typeof d !== 'string') throw refus();
    return chaine(d);
  }
  if (genre === 'booleen') {
    if (typeof d !== 'boolean') throw refus();
    return d ? 'vrai' : 'faux';
  }
  if (typeof d !== 'number' || (genre === 'entier' && !Number.isInteger(d))) throw refus();
  return String(d).replace('.', ',');
}

/**
 * Remplace les lignes « option … » du début du programme par le code qui lit la ligne de commande. Une option écrite
 * après une autre instruction est refusée.
 */
export function deplierOptions(corps: Instruction[], lire: (source: string) => Instruction[]): Instruction[] {
  const premiere = corps.findIndex((i) => i.type !== 'OptionProgramme');
  const options = (premiere === -1 ? corps : corps.slice(0, premiere)) as OptionProgramme[];
  const tardive = corps.slice(premiere === -1 ? corps.length : premiere).find((i) => i.type === 'OptionProgramme') as OptionProgramme | undefined;
  if (tardive) throw new ErreurSyntaxique(`une option s’écrit au début du programme, avant ses autres lignes : remontez « option ${tardive.nom} ».`, tardive.ligne);
  if (options.length === 0) return corps;
  const vus = new Set<string>();
  for (const o of options) {
    if (vus.has(o.nom)) throw new ErreurSyntaxique(`l’option « ${o.nom} » est déjà écrite plus haut.`, o.ligne);
    vus.add(o.nom);
    if (o.nom === 'aide') throw new ErreurSyntaxique('« --aide » est déjà l’option qui affiche l’aide : donnez un autre nom.', o.ligne);
  }

  const p = 'humalis_options';
  const lignes: string[] = [];
  const ecrire = (niveau: number, texte: string) => lignes.push(`${'    '.repeat(niveau + 1)}${texte}`);
  const decrits = options.map((o) => {
    const genre = genreDe(o);
    const defaut = defautEcrit(o, genre);
    return { o, genre, defaut, ecrite: optionEcrite(o.nom), obligatoire: defaut === undefined };
  });

  // Les variables, avec leur valeur par défaut ; une option obligatoire retient si elle a été donnée.
  for (const d of decrits) {
    const type = TYPE_ECRIT[d.genre];
    ecrire(0, `variable ${d.o.nom} (${type}) = ${d.defaut ?? (d.genre === 'texte' ? '""' : '0')}`);
    if (d.obligatoire) ecrire(0, `variable ${p}_vu_${d.o.nom} = faux`);
  }
  ecrire(0, `variable ${p}_reste = []`);
  ecrire(0, `variable ${p}_i = 1`);
  ecrire(0, `variable ${p}_fin = faux`);
  ecrire(0, `tant que ${p}_i est inferieur ou egal a nombre de arguments :`);
  ecrire(1, `variable ${p}_mot = element ${p}_i de arguments`);
  ecrire(1, `changer ${p}_i par ${p}_i + 1`);
  ecrire(1, `si ${p}_fin :`);
  ecrire(2, `ajouter ${p}_mot a ${p}_reste`);
  ecrire(1, 'sinon :');
  ecrire(2, `si non (${p}_mot commence par "--") :`);
  ecrire(3, `ajouter ${p}_mot a ${p}_reste`);
  ecrire(2, 'sinon :');
  ecrire(3, `si ${p}_mot est egal a "--" :`);
  ecrire(4, `changer ${p}_fin par vrai`);
  ecrire(3, 'sinon :');
  ecrire(4, `si ${p}_mot est egal a "--aide" :`);
  // L'aide : une ligne par option, alignée.
  const gauches = decrits.map((d) => `${d.ecrite}${d.genre === 'booleen' ? '' : ` <${TYPE_ECRIT[d.genre]}>`}`);
  const largeur = Math.max(...gauches.map((g) => g.length), '--aide'.length) + 3;
  ecrire(5, 'afficher "Options :"');
  decrits.forEach((d, i) => {
    const suite = d.genre === 'booleen' ? '' : d.obligatoire ? ' (obligatoire)' : ` (par défaut : ${typeof d.o.defaut === 'number' ? String(d.o.defaut).replace('.', ',') : String(d.o.defaut)})`;
    ecrire(5, `afficher ${chaine(`  ${gauches[i]!.padEnd(largeur)}${d.o.aide}${suite}`)}`);
  });
  ecrire(5, `afficher ${chaine(`  ${'--aide'.padEnd(largeur)}affiche cette aide`)}`);
  ecrire(5, 'quitter avec le code 0');
  ecrire(4, 'sinon :');
  // « --sortie=valeur » ou « --sortie valeur ».
  ecrire(5, `variable ${p}_nom = ${p}_mot`);
  ecrire(5, `variable ${p}_valeur = ""`);
  ecrire(5, `variable ${p}_donnee = faux`);
  ecrire(5, `si ${p}_mot contient "=" :`);
  ecrire(6, `variable ${p}_egal = place de "=" dans ${p}_mot`);
  ecrire(6, `changer ${p}_nom par caracteres 1 a (${p}_egal - 1) de ${p}_mot`);
  ecrire(6, `si ${p}_egal est inferieur a longueur de ${p}_mot :`);
  ecrire(7, `changer ${p}_valeur par caracteres (${p}_egal + 1) a (longueur de ${p}_mot) de ${p}_mot`);
  ecrire(6, `changer ${p}_donnee par vrai`);
  const liste = [...decrits.map((d) => d.ecrite), '--aide'].join(', ');
  let niveau = 5;
  for (const d of decrits) {
    ecrire(niveau, `si ${p}_nom est egal a ${chaine(d.ecrite)} :`);
    const n = niveau + 1;
    if (d.genre === 'booleen') {
      ecrire(n, `si ${p}_donnee et (${p}_valeur est egal a "non" ou ${p}_valeur est egal a "faux") :`);
      ecrire(n + 1, `changer ${d.o.nom} par faux`);
      ecrire(n, 'sinon :');
      ecrire(n + 1, `changer ${d.o.nom} par vrai`);
    } else {
      ecrire(n, `si non ${p}_donnee :`);
      ecrire(n + 1, `si ${p}_i est superieur a nombre de arguments :`);
      ecrire(n + 2, `afficher erreur ${chaine(`« ${d.ecrite} » attend une valeur (${d.ecrite} <${TYPE_ECRIT[d.genre]}>).`)}`);
      ecrire(n + 2, 'quitter avec le code 2');
      ecrire(n + 1, `changer ${p}_valeur par element ${p}_i de arguments`);
      ecrire(n + 1, `changer ${p}_i par ${p}_i + 1`);
      if (d.genre === 'texte') ecrire(n, `changer ${d.o.nom} par ${p}_valeur`);
      else {
        const attendu = d.genre === 'entier' ? 'un nombre entier' : 'un nombre';
        const refus = (m: number) => {
          ecrire(m, `afficher erreur "« ${d.ecrite} » attend ${attendu} ; « {${p}_valeur} » n’en est pas un."`);
          ecrire(m, 'quitter avec le code 2');
        };
        ecrire(n, `variable ${p}_lu = 0`);
        ecrire(n, 'essayer :');
        ecrire(n + 1, `changer ${p}_lu par en nombre de ${p}_valeur`);
        ecrire(n, 'si erreur :');
        refus(n + 1);
        if (d.genre === 'entier') {
          ecrire(n, `variable ${p}_bas = arrondi inferieur de ${p}_lu`);
          ecrire(n, `si ${p}_bas est different de ${p}_lu :`);
          refus(n + 1);
        }
        ecrire(n, `changer ${d.o.nom} par ${p}_lu`);
      }
    }
    if (d.obligatoire) ecrire(n, `changer ${p}_vu_${d.o.nom} par vrai`);
    ecrire(niveau, 'sinon :');
    niveau++;
  }
  ecrire(niveau, `afficher erreur "option inconnue « {${p}_nom} » : les options sont ${liste} (--aide affiche l’aide)."`);
  ecrire(niveau, 'quitter avec le code 2');
  ecrire(0, `changer arguments par ${p}_reste`);
  for (const d of decrits.filter((x) => x.obligatoire)) {
    ecrire(0, `si non ${p}_vu_${d.o.nom} :`);
    ecrire(1, `afficher erreur ${chaine(`l’option « ${d.ecrite} » est obligatoire (${d.ecrite} <${TYPE_ECRIT[d.genre]}>) ; --aide affiche l’aide.`)}`);
    ecrire(1, 'quitter avec le code 2');
  }
  const ligne = options[0]!.ligne;
  const lues = lire(`programme :\n${lignes.join('\n')}\n`);
  // Le code déplié porte la ligne de la première option : une erreur y renvoie.
  const placer = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(placer);
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    if (typeof o.ligne === 'number') o.ligne = ligne;
    for (const x of Object.values(o)) if (typeof x === 'object') placer(x);
  };
  placer(lues);
  return [...lues, ...corps.slice(options.length)];
}
