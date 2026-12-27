/**
 * Relier le code produit aux lignes Humalis.
 *
 * Les générateurs posent un repère au début du code de chaque action
 * (`/*@humalis-ligne 12*\/`, la ligne fusionnée du projet, voir
 * src/fichiers.ts). Le repère est un commentaire valable en JavaScript,
 * Swift, Kotlin et C# : il ne gêne personne tant qu'il n'a pas été lu.
 *
 * Une fois le projet produit, `appliquerLignesHumalis` lit les repères et
 * les remplace par ce que chaque langage sait faire :
 *
 * - JavaScript : une carte de sources (`x.js.map`, `sourceMappingURL`) qui
 *   mène aux fichiers `.humalis` ; Node l'applique aux piles d'erreurs, le
 *   navigateur et VS Code s'en servent pour les points d'arrêt ;
 * - Swift : `#sourceLocation(file:line:)`, lu par le compilateur (piles,
 *   `#line`, débogueur) ;
 * - C# : `#line N "fichier"`, lu de la même façon ;
 * - C : `#line N "fichier"` aussi, le reste des corps caché par `#line 0`
 *   (lldb, gdb : points d'arrêt et pas à pas sur les lignes Humalis) ;
 * - Kotlin : une table (fichier et ligne produits → ligne Humalis) écrite
 *   dans le projet et lue par la capture des erreurs.
 *
 * Portée d'un repère : sa ligne, puis les lignes plus indentées qui la
 * suivent (le corps d'un « si », d'une boucle), et les lignes de même
 * retrait qui ferment un bloc (`}`, `)`, `]`). Un repère plus intérieur
 * l'emporte sur son parent.
 */
import { DECALAGE, ligneLocale } from '../fichiers.js';
import { REPERE_SOURCES } from './commun/lignes-web.js';
import { TABLE_DEBOGUEUR } from './android/gradle.js';
import { chaineKotlin } from './android/noms.js';
import { JOURNAL_KOTLIN, SECRET_MASQUE } from './commun/journal.js';

const DEBUT = '/*@humalis-ligne ';
const DEBUT_NOM = '/*@humalis-nom ';
/**
 * Un repère de ligne (`/*@humalis-ligne 12*\/`) ou de nom
 * (`/*@humalis-nom commande*\/`, ou `/*@humalis-nom commande@12*\/` pour
 * une déclaration hors de toute ligne Humalis).
 */
const MOTIF = /\/\*@humalis-(?:ligne (\d+)|nom ([^*@\n]+)(?:@(\d+))?)\*\//gu;

/**
 * Les repères ne sont posés que sur demande : la commande `compile` les
 * demande, puis les remplace en écrivant le projet. Un générateur appelé
 * seul (tests, machine) rend un code sans repère.
 */
let reperesActifs = false;

export function activerReperes(oui: boolean): void {
  reperesActifs = oui;
}

/** Le code produit par `faire`, avec les repères de lignes. */
export function avecReperes<T>(faire: () => T): T {
  const avant = reperesActifs;
  reperesActifs = true;
  try {
    return faire();
  } finally {
    reperesActifs = avant;
  }
}

/** Le repère d'une ligne Humalis ; rien si la ligne est inconnue ou si les repères ne sont pas demandés. */
export function repereLigne(ligne: number | undefined): string {
  return reperesActifs && ligne !== undefined && ligne > 0 ? `${DEBUT}${ligne}*/` : '';
}

/**
 * Le repère du nom Humalis d'une variable du code produit (`f_commande` pour
 * « commande »), posé juste devant l'identifiant. La carte de sources
 * l'écrit dans `names` : le débogueur de VS Code montre alors la variable
 * sous son nom Humalis. `ligne` sert à une déclaration que rien ne couvre
 * (la fiche lue avant le corps d'une action) : elle prend cette ligne.
 * Rien si les repères ne sont pas demandés.
 */
export function repereNom(nom: string, ligne?: number): string {
  if (!reperesActifs || !/^[^*@\n]+$/.test(nom)) return '';
  return `${DEBUT_NOM}${nom}${ligne !== undefined && ligne > 0 ? `@${ligne}` : ''}*/`;
}

/** Vrai si le code porte au moins un repère de ligne. */
export const aDesReperes = (code: string): boolean => code.includes(DEBUT);

/** Retire les repères sans rien produire (pour un code où ils n'ont pas d'usage). */
export const sansReperes = (code: string): string => code.replace(MOTIF, '');

/** Un morceau de ligne produite relié à une ligne Humalis (0 : à aucune). */
export interface Segment {
  colonne: number;
  ligne: number;
  /** Vrai pour un repère écrit par le générateur (le début d'une action), faux pour une ligne de sa portée. */
  repere?: boolean;
  /** Le nom Humalis de l'identifiant qui commence à cette colonne (carte de sources : `names`). */
  nom?: string;
}

export interface CodeLu {
  /** Le code sans ses repères. */
  code: string;
  /** Pour chaque ligne produite, ses segments, dans l'ordre des colonnes ; vide : ligne sans lien. */
  segments: Segment[][];
}

const FERMANTES = /^[}\])]/;

/** Lit les repères d'un code, calcule leur portée, et rend le code nettoyé. */
export function lireReperes(code: string): CodeLu {
  const lignes = code.split('\n');
  const segments: Segment[][] = [];
  const pile: { retrait: number; ligne: number }[] = [];
  const sortie: string[] = [];
  for (const brute of lignes) {
    const reperes: Segment[] = [];
    const noms: { colonne: number; nom: string; ligne?: number }[] = [];
    let nette = '';
    let dernier = 0;
    for (const trouve of brute.matchAll(MOTIF)) {
      nette += brute.slice(dernier, trouve.index);
      if (trouve[1] !== undefined) reperes.push({ colonne: nette.length, ligne: Number(trouve[1]), repere: true });
      else noms.push({ colonne: nette.length, nom: trouve[2]!, ...(trouve[3] !== undefined ? { ligne: Number(trouve[3]) } : {}) });
      dernier = trouve.index! + trouve[0].length;
    }
    nette += brute.slice(dernier);
    sortie.push(nette);
    const contenu = nette.trimStart();
    if (contenu === '') {
      segments.push(pile.length > 0 ? [{ colonne: 0, ligne: pile.at(-1)!.ligne }] : []);
      continue;
    }
    const retrait = nette.length - contenu.length;
    const repereAuDebut = reperes.length > 0 && reperes[0]!.colonne === retrait;
    while (pile.length > 0) {
      const haut = pile.at(-1)!;
      if (retrait > haut.retrait) break;
      if (retrait === haut.retrait && !repereAuDebut && FERMANTES.test(contenu)) break;
      pile.pop();
    }
    const ici: Segment[] = [];
    if (repereAuDebut) {
      pile.push({ retrait, ligne: reperes[0]!.ligne });
      ici.push(...reperes);
    } else {
      if (pile.length > 0) ici.push({ colonne: retrait, ligne: pile.at(-1)!.ligne });
      // Des repères au milieu de la ligne (« { a; b } » écrit d'un trait) : chacun son morceau.
      for (const r of reperes) ici.push(r);
    }
    segments.push(ajouterNoms(ici, noms));
  }
  return { code: sortie.join('\n'), segments };
}

/**
 * Les noms d'une ligne, glissés parmi ses segments à leur colonne, avec la
 * ligne Humalis qui couvre cette colonne (à défaut, celle que le repère
 * donne). Un nom hors de toute ligne Humalis est laissé de côté.
 */
function ajouterNoms(ici: Segment[], noms: { colonne: number; nom: string; ligne?: number }[]): Segment[] {
  if (noms.length === 0) return ici;
  const tous = [...ici];
  for (const n of noms) {
    const ligne = [...ici].reverse().find((s) => s.colonne <= n.colonne && s.ligne > 0)?.ligne ?? n.ligne;
    if (ligne === undefined) continue;
    tous.push({ colonne: n.colonne, ligne, nom: n.nom });
  }
  tous.sort((a, b) => a.colonne - b.colonne);
  // Deux segments à la même colonne : le nommé seul.
  return tous.filter((s, i) => !(s.nom === undefined && tous.some((t, j) => j !== i && t.colonne === s.colonne && t.nom !== undefined)));
}

/** « pages/panier.humalis », ligne 6 : la ligne fusionnée rendue à son fichier. */
export function situerLigne(ligne: number, fichiers: readonly string[]): { fichier: string; ligne: number } | undefined {
  const fichier = fichiers[Math.floor(ligne / DECALAGE)];
  const locale = ligneLocale(ligne);
  return fichier === undefined || locale <= 0 ? undefined : { fichier, ligne: locale };
}

/** « ligne 6 de panier.humalis » : la forme montrée aux personnes. */
export function ligneEnClair(fichier: string, ligne: number): string {
  return `ligne ${ligne} de ${fichier}`;
}

// --- Cartes de sources (JavaScript) ---------------------------------------

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function vlq(valeur: number): string {
  let v = valeur < 0 ? (-valeur << 1) | 1 : valeur << 1;
  let sortie = '';
  do {
    let chiffre = v & 31;
    v >>>= 5;
    if (v > 0) chiffre |= 32;
    sortie += BASE64[chiffre];
  } while (v > 0);
  return sortie;
}

export function decoderVlq(texte: string): number[] {
  const valeurs: number[] = [];
  let valeur = 0;
  let decalage = 0;
  for (const caractere of texte) {
    const chiffre = BASE64.indexOf(caractere);
    if (chiffre < 0) continue;
    valeur += (chiffre & 31) << decalage;
    if (chiffre & 32) decalage += 5;
    else {
      valeurs.push(valeur & 1 ? -(valeur >>> 1) : valeur >>> 1);
      valeur = 0;
      decalage = 0;
    }
  }
  return valeurs;
}

export interface CarteDeSources {
  version: 3;
  file: string;
  sources: string[];
  sourcesContent?: (string | null)[];
  names: string[];
  mappings: string;
}

/**
 * Le texte d'un fichier Humalis tel qu'il part dans une carte publiée avec les pages : seuls les blocs (une ligne sans
 * retrait et ses lignes en retrait) dont une ligne est reliée au code de la carte restent ; les autres deviennent des
 * lignes vides, aux mêmes numéros. Un bloc « serveur » (rôles, règles, actions, services, variables du .env) n'est
 * jamais relié au code d'une page : il ne part pas dans le navigateur.
 */
export function blocsRelies(texte: string, reliees: ReadonlySet<number>): string {
  const lignes = texte.split('\n');
  const gardees = new Array<boolean>(lignes.length).fill(false);
  let debut = 0;
  const fermer = (fin: number) => {
    let relie = false;
    for (let l = debut; l < fin && !relie; l++) relie = reliees.has(l + 1);
    for (let l = debut; l < fin; l++) gardees[l] = relie;
  };
  for (let l = 0; l < lignes.length; l++) {
    const ligne = lignes[l]!;
    if (l > debut && ligne.trim() !== '' && !/^\s/.test(ligne)) {
      fermer(l);
      debut = l;
    }
  }
  fermer(lignes.length);
  return lignes.map((ligne, l) => (gardees[l] ? ligne : '')).join('\n');
}

/**
 * La carte d'un fichier produit. `chemins` donne, pour chaque fichier
 * Humalis du projet, le chemin écrit dans la carte (relatif à la carte) ;
 * `contenus` son texte, pour que l'outil n'ait pas à le chercher.
 */
export function carteDeSources(nom: string, segments: Segment[][], fichiers: readonly string[], chemins: (fichier: string) => string, contenus?: (fichier: string) => string | undefined, seulementLesBlocsRelies = false): CarteDeSources {
  const index = new Map<string, number>();
  const reliees = new Map<number, Set<number>>();
  const sources: string[] = [];
  const textes: (string | null)[] = [];
  const names: string[] = [];
  let nomPrecedent = 0;
  let precedent = { source: 0, ligne: 0 };
  const lignes: string[] = [];
  let avaitLien = false;
  for (const morceaux of segments) {
    let colonnePrecedente = 0;
    const codes: string[] = [];
    for (const s of morceaux) {
      const situe = s.ligne > 0 ? situerLigne(s.ligne, fichiers) : undefined;
      if (!situe) {
        codes.push(vlq(s.colonne - colonnePrecedente));
        colonnePrecedente = s.colonne;
        continue;
      }
      let i = index.get(situe.fichier);
      if (i === undefined) {
        i = sources.length;
        index.set(situe.fichier, i);
        sources.push(chemins(situe.fichier));
        textes.push(contenus?.(situe.fichier) ?? null);
      }
      let code = vlq(s.colonne - colonnePrecedente) + vlq(i - precedent.source) + vlq(situe.ligne - 1 - precedent.ligne) + vlq(0);
      if (s.nom !== undefined) {
        let n = names.indexOf(s.nom);
        if (n < 0) n = names.push(s.nom) - 1;
        code += vlq(n - nomPrecedent);
        nomPrecedent = n;
      }
      codes.push(code);
      colonnePrecedente = s.colonne;
      precedent = { source: i, ligne: situe.ligne - 1 };
      (reliees.get(i) ?? reliees.set(i, new Set()).get(i)!).add(situe.ligne);
    }
    // Une ligne sans lien après une ligne reliée : un segment vide, pour que rien ne déborde.
    if (codes.length === 0 && avaitLien) codes.push(vlq(0));
    avaitLien = morceaux.length > 0;
    lignes.push(codes.join(','));
  }
  const ecrits = seulementLesBlocsRelies ? textes.map((t, i) => (t === null ? null : blocsRelies(t, reliees.get(i) ?? new Set()))) : textes;
  return {
    version: 3,
    file: nom,
    sources,
    ...(ecrits.some((t) => t !== null) ? { sourcesContent: ecrits } : {}),
    names,
    mappings: lignes.join(';'),
  };
}

/** Une entrée de table : ligne et colonne produites (à partir de 1), fichier Humalis (index), ligne Humalis ; 0 : sans lien. */
export type EntreeTable = [number, number, number, number];

/**
 * La table compacte d'une carte : ce que la capture des erreurs lit pour
 * rendre une pile à ses lignes Humalis. `estHumalis` choisit les sources
 * gardées (celles qui finissent par .humalis).
 */
export function tableDepuisCarte(carte: { sources: string[]; mappings: string }, fichiers: string[], nomSource: (source: string) => string | undefined): EntreeTable[] {
  const table: EntreeTable[] = [];
  let source = 0;
  let ligneSource = 0;
  carte.mappings.split(';').forEach((ligne, numero) => {
    let colonne = 0;
    for (const morceau of ligne.split(',')) {
      if (morceau === '') continue;
      const v = decoderVlq(morceau);
      colonne += v[0] ?? 0;
      if (v.length < 4) {
        table.push([numero + 1, colonne + 1, -1, 0]);
        continue;
      }
      source += v[1]!;
      ligneSource += v[2]!;
      const nom = nomSource(carte.sources[source] ?? '');
      if (nom === undefined) {
        table.push([numero + 1, colonne + 1, -1, 0]);
        continue;
      }
      let i = fichiers.indexOf(nom);
      if (i < 0) {
        i = fichiers.length;
        fichiers.push(nom);
      }
      const precedente = table.at(-1);
      // Deux entrées de suite pour la même ligne Humalis : la première suffit.
      if (precedente && precedente[2] === i && precedente[3] === ligneSource + 1) continue;
      table.push([numero + 1, colonne + 1, i, ligneSource + 1]);
    }
  });
  return table;
}

// --- Swift, C#, Kotlin ------------------------------------------------------

/** Le chemin écrit dans le code natif : le fichier Humalis tel que l'auteur le nomme. */
const guillemets = (texte: string) => JSON.stringify(texte);

/** Pour chaque ligne produite, la ligne Humalis qui la couvre (0 : aucune). */
function lignesCouvertes(segments: Segment[][]): number[] {
  return segments.map((s) => s.find((m) => m.ligne > 0)?.ligne ?? 0);
}

/**
 * Swift : `#sourceLocation` devant chaque instruction reliée. La directive
 * n'est permise qu'entre deux instructions : elle n'est posée que devant une
 * ligne qui en commence une (celle d'un repère, ou une ligne de sa portée
 * qui ne prolonge pas l'expression d'avant).
 */
/** Vrai si la ligne commence une instruction Swift (et ne prolonge pas l'expression de la ligne d'avant). */
function commenceUneInstruction(contenu: string, precedente: string): boolean {
  if (contenu === '') return false;
  if (/^[.)\]},:?&|+*/%=<>!-]/.test(contenu) || /^(else\b|catch\b|case |default:|@|#)/.test(contenu)) return false;
  if (precedente.endsWith('{') || /\bin$/.test(precedente)) return /^\S/.test(contenu);
  return !/[,(\[=+\-*/&|?:.]$|\breturn$/.test(precedente);
}

export function versSwift(lu: CodeLu, fichiers: readonly string[], chemin: (fichier: string) => string, suivre = false): string {
  const lignes = lu.code.split('\n');
  const couvertes = lignesCouvertes(lu.segments);
  // Swift tire le #fileID du seul nom du fichier : deux fichiers de même nom (le « paquet.humalis » de deux paquets)
  // donneraient deux fois le même, et un avertissement par repère. Seul le premier garde ses repères ; les suivants
  // reviennent au fichier produit (la capture des erreurs garde leur ligne Humalis par HumalisLignes.ici).
  const premiers = new Map<string, string>();
  for (const f of fichiers) {
    const nom = f.split('/').pop()!;
    if (!premiers.has(nom)) premiers.set(nom, f);
  }
  const repere = (f: string) => premiers.get(f.split('/').pop()!) === f;
  const sortie: string[] = [];
  let active = 0;
  let precedente = '';
  let dansChaine = false;
  for (let i = 0; i < lignes.length; i++) {
    const texte = lignes[i]!;
    const contenu = texte.trim();
    const voulue = couvertes[i]!;
    const debutInstruction = !dansChaine && commenceUneInstruction(contenu, precedente);
    // Chaque instruction reliée redit sa ligne (sinon Swift compte +1 par ligne produite) ; hors de toute portée, on revient au fichier produit.
    if (debutInstruction && (voulue > 0 || active > 0)) {
      const situe = voulue > 0 ? situerLigne(voulue, fichiers) : undefined;
      const retrait = texte.slice(0, texte.length - texte.trimStart().length);
      if (situe && !repere(situe.fichier)) {
        // Un second fichier du même nom : pas de repère ; la capture des erreurs suit quand même sa ligne Humalis.
        if (active > 0) sortie.push(`${retrait}#sourceLocation()`);
        active = 0;
        if (suivre && lu.segments[i]![0]?.repere && lu.segments[i]![0]!.colonne === retrait.length) sortie.push(`${retrait}HumalisLignes.ici = ${voulue}`);
      } else if (situe) {
        sortie.push(`${retrait}#sourceLocation(file: ${guillemets(chemin(situe.fichier))}, line: ${situe.ligne})`);
        active = voulue;
        // La capture des erreurs fatales lit la dernière ligne Humalis commencée (un signal ne peut rien lire d'autre).
        if (suivre && lu.segments[i]![0]?.repere && lu.segments[i]![0]!.colonne === retrait.length) sortie.push(`${retrait}HumalisLignes.ici = ${voulue}`);
      } else {
        sortie.push(`${retrait}#sourceLocation()`);
        active = 0;
      }
    }
    sortie.push(texte);
    if ((texte.match(/"""/g)?.length ?? 0) % 2 === 1) dansChaine = !dansChaine;
    if (contenu !== '' && !dansChaine) precedente = contenu.replace(/\/\/.*$/, '').trimEnd();
  }
  if (active > 0) sortie.push('#sourceLocation()');
  return sortie.join('\n');
}

/**
 * C# : `#line N "fichier"` devant chaque ligne reliée, et tout le reste
 * caché au débogueur (`#line hidden`) : le pas à pas va d'une ligne Humalis
 * à la suivante, entre dans une fonction sur sa première ligne Humalis et
 * en ressort sans jamais montrer le C# produit. Une pile d'erreur n'a de
 * position que pour les lignes Humalis.
 */
export function versCSharp(lu: CodeLu, fichiers: readonly string[], chemin: (fichier: string) => string): string {
  const lignes = lu.code.split('\n');
  const couvertes = lignesCouvertes(lu.segments);
  const sortie: string[] = ['#line hidden'];
  let relie = false;
  let dansChaine = false;
  for (let i = 0; i < lignes.length; i++) {
    const texte = lignes[i]!;
    const voulue = couvertes[i]!;
    const situe = voulue > 0 ? situerLigne(voulue, fichiers) : undefined;
    // Dans une chaîne brute ou verbatim sur plusieurs lignes, on n'y glisse rien.
    if (!dansChaine) {
      if (situe) {
        // Chaque ligne reliée redit sa ligne : sinon C# compterait +1 à chaque ligne produite.
        sortie.push(`#line ${situe.ligne} ${guillemets(chemin(situe.fichier))}`);
        relie = true;
      } else if (relie && texte.trim() !== '') {
        sortie.push('#line hidden');
        relie = false;
      }
    }
    sortie.push(texte);
    if ((texte.match(/"""/g)?.length ?? 0) % 2 === 1) dansChaine = !dansChaine;
  }
  sortie.push('#line default');
  return sortie.join('\n');
}

/**
 * C : `#line N "fichier"` devant chaque ligne reliée (chaque ligne redit la
 * sienne), comme en C#. C n'a pas de « #line hidden » : une ligne d'un corps
 * de fonction sans lien (déclarations du début, fermeture) reçoit `#line 0`
 * (la ligne 0 de DWARF, « sans source », acceptée par clang et gcc sans
 * avertissement avec -Wall -Wextra), qui ne vaut que pour elle ; une ligne
 * du premier niveau (prototype, en-tête de fonction, commentaire) revient à
 * sa vraie ligne du fichier C écrit. lldb et gdb posent alors un point
 * d'arrêt sur `calcul.humalis:7`, le pas à pas va d'une ligne Humalis à la
 * suivante, entre dans une fonction sur sa première ligne Humalis et en
 * ressort sans montrer le C produit. Rien n'est glissé après une ligne
 * continuée par « \ ».
 */
export function versC(lu: CodeLu, fichiers: readonly string[], chemin: (fichier: string) => string, nomFichierC: string): string {
  const lignes = lu.code.split('\n');
  const couvertes = lignesCouvertes(lu.segments);
  const sortie: string[] = [];
  // Ce que dit la dernière directive : rien encore, une ligne Humalis ou cachée, ou la vraie ligne du fichier C.
  let etat: 'aucune' | 'decalee' | 'reelle' = 'aucune';
  let continuee = false;
  for (let i = 0; i < lignes.length; i++) {
    const texte = lignes[i]!;
    const situe = couvertes[i]! > 0 ? situerLigne(couvertes[i]!, fichiers) : undefined;
    if (!continuee && texte.trim() !== '') {
      if (situe) {
        sortie.push(`#line ${situe.ligne} ${guillemets(chemin(situe.fichier))}`);
        etat = 'decalee';
      } else if (/^\s|^\}/.test(texte)) {
        sortie.push(`#line 0 ${guillemets(nomFichierC)}`);
        etat = 'decalee';
      } else if (etat === 'decalee') {
        // La ligne suivante est la (longueur + 2)-ième du fichier écrit : celle de la directive, plus un.
        sortie.push(`#line ${sortie.length + 2} ${guillemets(nomFichierC)}`);
        etat = 'reelle';
      }
    }
    sortie.push(texte);
    continuee = texte.endsWith('\\');
  }
  return sortie.join('\n');
}

/**
 * Kotlin : rien dans le code (pas de directive de ligne), une table à part.
 * Rend, pour le fichier, les plages [ligne produite de début, ligne de fin,
 * index du fichier Humalis, ligne Humalis].
 */
export function plagesKotlin(lu: CodeLu, fichiers: readonly string[], index: (fichier: string) => number): [number, number, number, number][] {
  const couvertes = lignesCouvertes(lu.segments);
  const plages: [number, number, number, number][] = [];
  couvertes.forEach((ligne, i) => {
    if (ligne <= 0) return;
    const situe = situerLigne(ligne, fichiers);
    if (!situe) return;
    const k = index(situe.fichier);
    const derniere = plages.at(-1);
    if (derniere && derniere[1] === i && derniere[2] === k && derniere[3] === situe.ligne) derniere[1] = i + 1;
    else plages.push([i + 1, i + 1, k, situe.ligne]);
  });
  return plages;
}

// --- Le projet entier -------------------------------------------------------

export type LangageProduit = 'js' | 'ts' | 'swift' | 'csharp' | 'kotlin' | 'c';

export function langageDe(chemin: string): LangageProduit | undefined {
  if (/\.(m|c)?js$/.test(chemin)) return 'js';
  if (/\.(m|c)?tsx?$/.test(chemin) && !chemin.endsWith('.d.ts')) return 'ts';
  if (chemin.endsWith('.swift')) return 'swift';
  if (chemin.endsWith('.cs')) return 'csharp';
  if (chemin.endsWith('.kt')) return 'kotlin';
  if (chemin.endsWith('.c')) return 'c';
  return undefined;
}

export interface OptionsLignes {
  /** Les fichiers Humalis du projet, le principal en premier (chemins relatifs au principal). */
  fichiers: readonly string[];
  /**
   * Le chemin du dossier du fichier principal vu depuis la racine du projet
   * produit (« ../.. ») ; les cartes de sources s'en servent.
   */
  versLesSources: string;
  /** Le texte d'un fichier Humalis, pour l'écrire dans la carte ; undefined : non écrit. */
  lire?: (fichier: string) => string | undefined;
  /** Faux : les cartes ne portent pas le texte des fichiers Humalis (un site publié tel quel). */
  contenus?: boolean;
  /** Le chemin absolu du dossier des fichiers Humalis (n'est plus écrit dans les fichiers produits). */
  dossierAbsolu?: string;
}

const dossierDe = (chemin: string) => (chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/')) : '');
const nomDe = (chemin: string) => chemin.slice(chemin.lastIndexOf('/') + 1);

/** « a/b/c.js » + « ../x.humalis » vu de la racine → le même fichier vu de « a/b ». */
function depuis(dossier: string, cheminRacine: string): string {
  const profondeur = dossier === '' ? 0 : dossier.split('/').length;
  const relatif = '../'.repeat(profondeur) + cheminRacine;
  // « a/../b » : simplifié.
  const parties: string[] = [];
  for (const p of relatif.split('/')) {
    if (p === '..' && parties.length > 0 && parties.at(-1) !== '..') parties.pop();
    else if (p !== '.' && p !== '') parties.push(p);
  }
  return parties.join('/');
}

/**
 * Remplace les repères de tous les fichiers produits. Les fichiers JS
 * reçoivent leur carte (`.map`) ; Kotlin reçoit sa table ; les autres
 * fichiers sont rendus sans repère.
 */
export function appliquerLignesHumalis(fichiers: Map<string, string>, options: OptionsLignes): Map<string, string> {
  const resultat = new Map<string, string>();
  const racine = options.versLesSources.replace(/\/+$/, '');
  const versSource = (fichier: string) => (racine === '' || racine === '.' ? fichier : `${racine}/${fichier}`);
  const tablesKotlin: { fichier: string; chemin: string; plages: [number, number, number, number][] }[] = [];
  // Une application Apple qui capture ses erreurs suit la dernière ligne Humalis commencée.
  const captureSwift = [...fichiers.keys()].find((c) => c.endsWith('.swift') && fichiers.get(c)!.includes('enum HumalisLignes'));
  // Une extension (les widgets) est un programme à part, sans cette capture : ses fichiers n'ont que leurs lignes.
  const suivreSwift = (chemin: string) => captureSwift !== undefined && chemin.split('/')[0] === captureSwift.split('/')[0];
  const indexKotlin = new Map<string, number>();
  for (const [chemin, brut] of fichiers) {
    // Le module Vite des lignes apprend ici où sont les fichiers Humalis ; « noter » apprend son lieu.
    const avecSources = brut.includes(REPERE_SOURCES) ? brut.replaceAll(JSON.stringify(REPERE_SOURCES), JSON.stringify(depuis('', racine === '' ? '.' : racine) || '.')) : brut;
    const contenu = avecSources.includes('@humalis-lieu:') ? avecSources.replace(/@humalis-lieu:(\d+)/g, (_tout, n: string) => {
      const situe = situerLigne(Number(n), options.fichiers);
      return situe ? `${situe.fichier}:${situe.ligne}` : '';
    }) : avecSources;
    if (!aDesReperes(contenu)) {
      resultat.set(chemin, contenu.includes(DEBUT_NOM) ? sansReperes(contenu) : contenu);
      continue;
    }
    const langage = langageDe(chemin);
    if (langage === undefined) {
      resultat.set(chemin, sansReperes(contenu));
      continue;
    }
    const lu = lireReperes(contenu);
    if (langage === 'js') {
      const nom = nomDe(chemin);
      const dossier = dossierDe(chemin);
      // Une carte JavaScript part avec les pages : elle ne porte que les blocs reliés à leur code.
      const carte = carteDeSources(nom, lu.segments, options.fichiers, (f) => depuis(dossier, versSource(f)), options.contenus === false ? undefined : options.lire, true);
      resultat.set(chemin, `${lu.code.replace(/\n?$/, '\n')}//# sourceMappingURL=${nom}.map\n`);
      resultat.set(`${chemin}.map`, JSON.stringify(carte));
    } else if (langage === 'ts') {
      // TypeScript : la carte va à côté, sans commentaire ; après tsc, humalis-cartes.mjs la compose avec celle de tsc.
      const nom = nomDe(chemin);
      const dossier = dossierDe(chemin);
      resultat.set(chemin, lu.code);
      resultat.set(`${chemin}.map`, JSON.stringify(carteDeSources(nom, lu.segments, options.fichiers, (f) => depuis(dossier, versSource(f)), options.contenus === false ? undefined : options.lire)));
    } else if (langage === 'swift') {
      // Un chemin relatif au dossier du projet Xcode (là où Xcode compile) : le chemin du disque de l'auteur (son nom,
      // ses dossiers) ne part plus dans les fichiers Swift, ni donc dans un dépôt public (revue).
      const relatif = (f: string) => depuis('', versSource(f));
      resultat.set(chemin, versSwift(lu, options.fichiers, relatif, suivreSwift(chemin)));
    } else if (langage === 'c') {
      // Le programme C à la racine du dossier produit, compilé de là (Makefile) : un chemin relatif à ce dossier.
      // Le micrologiciel (main/programme.c) est compilé ailleurs par ESP-IDF : il reste sans directive.
      const dossier = dossierDe(chemin);
      resultat.set(chemin, dossier === '' ? versC(lu, options.fichiers, (f) => depuis('', versSource(f)), nomDe(chemin)) : lu.code);
    } else if (langage === 'csharp') {
      // Un chemin relatif au fichier C# : le compilateur le résout, et le projet peut être construit ailleurs. Avec des « / »,
      // que Windows accepte aussi : depuis un Mac, un chemin en « \\ » n'était pas trouvé.
      const dossier = dossierDe(chemin);
      resultat.set(chemin, versCSharp(lu, options.fichiers, (f) => depuis(dossier, versSource(f))));
    } else {
      resultat.set(chemin, lu.code);
      const plages = plagesKotlin(lu, options.fichiers, (f) => {
        let i = indexKotlin.get(f);
        if (i === undefined) {
          i = indexKotlin.size;
          indexKotlin.set(f, i);
        }
        return i;
      });
      if (plages.length > 0) tablesKotlin.push({ fichier: nomDe(chemin), chemin, plages });
    }
  }
  // Windows : la liste des fichiers Humalis de HumalisLignes.cs.
  for (const [chemin, contenu] of resultat) {
    if (chemin.endsWith('.cs') && contenu.includes('/*@humalis-fichiers*/')) resultat.set(chemin, contenu.replace('/*@humalis-fichiers*/', options.fichiers.map(guillemets).join(', ')));
  }
  if (captureSwift) {
    // La table des fichiers Humalis de la capture Apple : connue seulement ici.
    resultat.set(captureSwift, resultat.get(captureSwift)!.replace('[/*@humalis-fichiers*/]', `[${options.fichiers.map(guillemets).join(', ')}]`));
  }
  // Android : la table écrite avec le projet (vide) est remplie ici, une fois tous les fichiers Kotlin lus.
  for (const [chemin, contenu] of resultat) {
    if (!chemin.endsWith('/HumalisLignes.kt') || !contenu.includes('object HumalisLignes')) continue;
    const paquet = /^package\s+([\w.]+)/m.exec(contenu)?.[1] ?? 'humalis';
    resultat.set(chemin, tableKotlin(paquet, [...indexKotlin.keys()], tablesKotlin));
    // La table du débogueur, lue par la construction (strate « Humalis » des classes) et par Android Studio.
    const module = /^(.*?)src\/main\/(?:java|kotlin)\//.exec(chemin)?.[1] ?? '';
    resultat.set(`${module}${TABLE_DEBOGUEUR}`, tableDebogueurKotlin([...indexKotlin.keys()].map((f) => versSource(f)), tablesKotlin, module));
  }
  return resultat;
}

/**
 * La table Kotlin : chaque fichier produit, ses plages, encodées dans un
 * texte (une ligne par plage) pour garder le fichier petit et la méthode
 * sous la limite de la JVM.
 */
export function tableKotlin(paquet: string, fichiersHumalis: string[], tables: { fichier: string; plages: [number, number, number, number][] }[]): string {
  const donnees = tables.map((t) => `${t.fichier}\n${t.plages.map((p) => p.join(' ')).join('\n')}`).join('\n\n');
  // Une chaîne de la JVM ne dépasse pas 65 535 octets : la table est découpée en morceaux.
  const morceaux: string[] = [];
  for (let i = 0; i < donnees.length; i += 30_000) morceaux.push(donnees.slice(i, i + 30_000));
  return `// Produit par Humalis : les lignes Humalis du code produit, pour les piles d'erreurs.
package ${paquet}

import android.content.Context
import android.content.pm.ApplicationInfo
import android.util.Log

/** « noter … » : Logcat (étiquette Humalis), seulement si l'application est débogable. */
object HumalisNotes {
    @Volatile var actif = false

    inline fun noter(lieu: String, valeurs: () -> List<Triple<String, Any?, Boolean>>) {
        if (!actif) return
        val texte = valeurs().joinToString(" ; ") { (libelle, valeur, titre) -> if (titre) apercu(valeur, false) else "\$libelle = \${apercu(valeur)}" }
        Log.d("Humalis", if (lieu.isEmpty()) texte else "[\$lieu] \$texte")
    }

    fun apercu(valeur: Any?, guillemets: Boolean = true, estSecret: ((String) -> Boolean)? = null, profondeur: Int = 0): String = when (valeur) {
        null -> "rien"
        is String -> if (guillemets) "\\"\$valeur\\"" else valeur
        is Boolean -> if (valeur) "vrai" else "faux"
        is Double -> if (valeur % 1.0 == 0.0 && kotlin.math.abs(valeur) < 1e15) valeur.toLong().toString() else valeur.toString().replace('.', ',')
        is Number -> valeur.toString()
        is List<*> -> if (estSecret != null && profondeur > 4) "[…]" else "[" + valeur.take(5).joinToString(", ") { apercu(it, estSecret = estSecret, profondeur = profondeur + 1) } + (if (valeur.size > 5) ", … (\${valeur.size} éléments)" else "") + "]"
        is Map<*, *> -> if (estSecret != null && profondeur > 4) "{…}" else {
            "{ " + valeur.entries.take(8).joinToString(", ") {
                val nom = it.key.toString()
                val contenu = if (estSecret?.invoke(nom) == true) ${chaineKotlin(SECRET_MASQUE)} else apercu(it.value, estSecret = estSecret, profondeur = profondeur + 1)
                "\$nom: \$contenu"
            } + " }"
        }
        else -> valeur.toString()
    }
}
${JOURNAL_KOTLIN}
object HumalisLignes {
    private val fichiers = arrayOf<String>(${fichiersHumalis.map(guillemets).join(', ')})
    private val donnees = arrayOf<String>(${morceaux.map(guillemets).join(', ')})
    private val plages: Map<String, List<IntArray>> by lazy {
        val resultat = HashMap<String, MutableList<IntArray>>()
        var courant: MutableList<IntArray>? = null
        for (ligne in donnees.joinToString("").lineSequence()) {
            if (ligne.isEmpty()) { courant = null; continue }
            val parties = ligne.split(' ')
            if (parties.size == 1) { courant = resultat.getOrPut(parties[0]) { mutableListOf() }; continue }
            courant?.add(IntArray(4) { parties[it].toInt() })
        }
        resultat
    }

    /** Le fichier Humalis et la ligne d'une ligne produite, ou null si elle n'en vient pas. */
    fun situer(fichier: String?, ligne: Int): Pair<String, Int>? {
        val liste = plages[fichier ?: return null] ?: return null
        var bas = 0
        var haut = liste.size - 1
        while (bas <= haut) {
            val milieu = (bas + haut) ushr 1
            val p = liste[milieu]
            when {
                ligne < p[0] -> haut = milieu - 1
                ligne > p[1] -> bas = milieu + 1
                else -> return fichiers[p[2]] to p[3]
            }
        }
        return null
    }

    /** « boutique.humalis:12 » : la première ligne Humalis de la pile, ou "" si aucune. */
    fun ligne(erreur: Throwable): String {
        for (cadre in erreur.stackTrace) situer(cadre.fileName, cadre.lineNumber)?.let { return "\${it.first}:\${it.second}" }
        return erreur.cause?.let { ligne(it) } ?: ""
    }

    /** La pile, chaque ligne produite rendue à sa ligne Humalis quand elle en vient. */
    fun pile(erreur: Throwable): String = buildString {
        append(erreur.toString())
        // Une ligne répétée (une fonction qui s'appelle sans fin) n'est écrite qu'une fois, avec son nombre.
        var precedente = ""
        var fois = 0
        fun fermer() { if (fois > 1) append(" (\${fois} fois)") }
        for (cadre in erreur.stackTrace) {
            val situe = situer(cadre.fileName, cadre.lineNumber)
            val texte = "\\n    at " + cadre.className + "." + cadre.methodName + " (" + (if (situe != null) "ligne \${situe.second} de \${situe.first}" else "\${cadre.fileName ?: "?"}:\${cadre.lineNumber}") + ")"
            if (texte == precedente) { fois++; continue }
            fermer()
            append(texte)
            precedente = texte
            fois = 1
        }
        fermer()
        erreur.cause?.let { append("\\nCaused by: ").append(pile(it)) }
    }

    private var installe = false

    /** Une erreur non rattrapée est écrite dans Logcat avec sa ligne Humalis, puis suit son chemin habituel. */
    fun installer(contexte: Context) {
        if (installe) return
        installe = true
        HumalisNotes.actif = (contexte.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        val ancien = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { fil, erreur ->
            try {
                val ici = ligne(erreur)
                if (ici.isNotEmpty()) {
                    val i = ici.lastIndexOf(':')
                    Log.e("Humalis", "Erreur, ligne \${ici.substring(i + 1)} de \${ici.substring(0, i)} : \${erreur.message ?: erreur}\\n" + pile(erreur).lineSequence().filter { it.contains(".humalis") }.joinToString("\\n"))
                }
            } catch (_: Throwable) { }
            ancien?.uncaughtException(fil, erreur)
        }
    }
}
`;
}

/**
 * Le script écrit dans un projet TypeScript (serveur, bureau) : après tsc,
 * il compose chaque carte `dist/…/x.js.map` (JavaScript → TypeScript) avec
 * la carte `src/…/x.ts.map` écrite par Humalis (TypeScript → Humalis). Node,
 * lancé avec --enable-source-maps, montre alors les lignes Humalis dans les
 * piles d'erreurs, et le débogueur pose ses points d'arrêt dans les
 * fichiers `.humalis`.
 */
export const COMPOSER_CARTES_JS = `// Produit par Humalis : relie le JavaScript construit aux lignes Humalis.
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decoder(texte) {
  const valeurs = [];
  let valeur = 0;
  let decalage = 0;
  for (const caractere of texte) {
    const chiffre = BASE64.indexOf(caractere);
    if (chiffre < 0) continue;
    valeur += (chiffre & 31) << decalage;
    if (chiffre & 32) decalage += 5;
    else {
      valeurs.push(valeur & 1 ? -(valeur >>> 1) : valeur >>> 1);
      valeur = 0;
      decalage = 0;
    }
  }
  return valeurs;
}
function coder(valeur) {
  let v = valeur < 0 ? (-valeur << 1) | 1 : valeur << 1;
  let sortie = '';
  do {
    let chiffre = v & 31;
    v >>>= 5;
    if (v > 0) chiffre |= 32;
    sortie += BASE64[chiffre];
  } while (v > 0);
  return sortie;
}

/** Une carte décodée : par ligne, des segments [colonne, source, ligne, colonne source, nom] (source -1 : sans lien ; nom -1 : aucun). */
function lire(carte) {
  const lignes = [];
  let source = 0, ligne = 0, colonneSource = 0, nom = 0;
  for (const texte of carte.mappings.split(';')) {
    const segments = [];
    let colonne = 0;
    for (const morceau of texte.split(',')) {
      if (!morceau) continue;
      const v = decoder(morceau);
      colonne += v[0] ?? 0;
      if (v.length >= 4) {
        source += v[1]; ligne += v[2]; colonneSource += v[3];
        if (v.length >= 5) nom += v[4];
        segments.push([colonne, source, ligne, colonneSource, v.length >= 5 ? nom : -1]);
      } else segments.push([colonne, -1, 0, 0, -1]);
    }
    lignes.push(segments);
  }
  return lignes;
}

function ecrireMappings(lignes) {
  let source = 0, ligne = 0, colonneSource = 0, nomPrecedent = 0;
  return lignes.map((segments) => {
    let colonne = 0;
    return segments.map(([c, s, l, cs, n]) => {
      let code = coder(c - colonne);
      colonne = c;
      if (s >= 0) {
        code += coder(s - source) + coder(l - ligne) + coder(cs - colonneSource);
        source = s; ligne = l; colonneSource = cs;
        if (n >= 0) { code += coder(n - nomPrecedent); nomPrecedent = n; }
      }
      return code;
    }).join(',');
  }).join(';');
}

/** Le segment d'une ligne qui couvre la colonne (le premier si la colonne est avant). */
function couvrant(segments, colonne) {
  if (!segments || segments.length === 0) return undefined;
  let trouve = segments[0];
  for (const s of segments) if (s[0] <= colonne) trouve = s; else break;
  return trouve;
}

function fichiers(dossier) {
  if (!existsSync(dossier)) return [];
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    return statSync(chemin).isDirectory() ? fichiers(chemin) : chemin.endsWith('.js.map') ? [chemin] : [];
  });
}

let composees = 0;
for (const cheminCarte of fichiers(resolve(process.argv[2] ?? 'dist'))) {
  const exterieure = JSON.parse(readFileSync(cheminCarte, 'utf8'));
  const ici = dirname(cheminCarte);
  const interieures = exterieure.sources.map((s) => {
    const ts = resolve(ici, exterieure.sourceRoot ?? '', s);
    if (!existsSync(ts + '.map')) return undefined;
    const carte = JSON.parse(readFileSync(ts + '.map', 'utf8'));
    return { carte, lignes: lire(carte), dossier: dirname(ts) };
  });
  if (interieures.every((i) => i === undefined)) continue;
  const sources = [];
  const contenus = [];
  const noms = [];
  const indexDe = (chemin, contenu) => {
    let i = sources.indexOf(chemin);
    if (i < 0) { i = sources.push(chemin) - 1; contenus.push(contenu ?? null); }
    return i;
  };
  const nomDe = (nom) => {
    let i = noms.indexOf(nom);
    if (i < 0) i = noms.push(nom) - 1;
    return i;
  };
  const lignes = lire(exterieure).map((segments) => segments.map(([c, s, l, cs]) => {
    if (s < 0) return [c, -1, 0, 0, -1];
    const interieure = interieures[s];
    const cheminTs = resolve(ici, exterieure.sourceRoot ?? '', exterieure.sources[s]);
    if (interieure) {
      const segment = couvrant(interieure.lignes[l], cs);
      if (segment && segment[1] >= 0) {
        const humalis = resolve(interieure.dossier, interieure.carte.sources[segment[1]]);
        // Le nom Humalis d'une variable : seulement si le segment commence au même identifiant.
        const nom = segment[4] >= 0 && segment[0] === cs ? nomDe(interieure.carte.names[segment[4]]) : -1;
        return [c, indexDe(relative(ici, humalis).split(sep).join('/'), interieure.carte.sourcesContent?.[segment[1]]), segment[2], 0, nom];
      }
    }
    return [c, indexDe(relative(ici, cheminTs).split(sep).join('/'), exterieure.sourcesContent?.[s]), l, cs, -1];
  }));
  const composee = { version: 3, file: exterieure.file, sources, names: noms, mappings: ecrireMappings(lignes) };
  if (contenus.some((c) => c !== null)) composee.sourcesContent = contenus;
  writeFileSync(cheminCarte, JSON.stringify(composee));
  composees++;
}
if (composees > 0) console.error('Lignes Humalis : ' + composees + ' carte(s) composée(s).');
`;

/**
 * La table du débogueur Android (humalis-lignes.txt, dans le dossier du
 * module) : les fichiers Humalis, avec leur chemin depuis la racine du
 * projet produit, puis chaque fichier Kotlin (chemin depuis la racine des
 * sources : paquet et nom) et ses plages [début, fin, fichier, ligne
 * Humalis]. La construction en tire la strate « Humalis » des classes
 * (SourceDebugExtension, JSR-45) ; l'extension Humalis d'Android Studio y
 * trouve les paquets à surveiller et les fichiers .humalis.
 */
export function tableDebogueurKotlin(fichiersHumalis: string[], tables: { chemin: string; plages: [number, number, number, number][] }[], module = ''): string {
  const sources = (chemin: string) => chemin.slice(module.length).replace(/^src\/main\/(?:java|kotlin)\//, '');
  const lignes = [
    '# Produit par Humalis : les lignes Humalis du code Kotlin, pour le débogueur (strate « Humalis », JSR-45).',
    '# racine : la racine du projet, depuis cette table ; fichier : un fichier Humalis, depuis la racine ; kotlin : un fichier produit, puis ses plages (début, fin, fichier, ligne Humalis).',
    `racine\t${module.split('/').filter(Boolean).map(() => '..').join('/') || '.'}`,
    ...fichiersHumalis.map((f) => `fichier\t${f}`),
  ];
  for (const t of tables) lignes.push(`kotlin\t${sources(t.chemin)}`, ...t.plages.map((p) => p.join(' ')));
  return `${lignes.join('\n')}\n`;
}
