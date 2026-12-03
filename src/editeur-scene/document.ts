/**
 * L'éditeur de scène (niveau 6C des jeux) : un fichier .hscene lu comme une liste d'objets qu'on déplace, tourne,
 * met à l'échelle, ajoute, duplique ou supprime.
 *
 * Le fichier reste le texte écrit par une personne : chaque opération ne remplace que les caractères concernés (les
 * trois nombres d'une place, ceux d'une rotation, une échelle, un nom), ou ajoute ou retire une ligne entière. Les
 * commentaires, les lignes vides, l'ordre des lignes et le reste de chaque ligne (matériau, animation, modèle lointain,
 * commentaire de fin) restent à l'octet près. Chaque texte produit est relu par le vrai compilateur
 * (`convertirHscene`) : une opération qui donnerait un fichier que Humalis ne lit pas est refusée.
 *
 * Module pur, sans `node:*`.
 */
import { convertirHscene, type HsceneConverti } from '../ri/hscene.js';

export type GenreObjet = 'repere' | 'plan' | 'cube' | 'sphere' | 'modele' | 'lumiere' | 'terrain' | 'natif' | 'instance';

/** Un objet de la scène : une ligne du fichier, ou un élément de la liste d'un « modeles … selon … ». */
export interface ObjetScene {
  /** « L12 » pour la ligne 12, « L12#3 » pour le 4e élément de la liste lue par la ligne 12. */
  id: string;
  genre: GenreObjet;
  ligne: number;
  instance?: number;
  /** Le nom d'un repère. */
  nom?: string;
  /** Le fichier d'un modèle (« maison.glb ») ou d'un terrain. */
  fichier?: string;
  /** La place, calculée par le compilateur (même quand elle est écrite avec des variables). */
  place: [number, number, number];
  /** Degrés ; un repère ne tourne qu'autour de la verticale (le deuxième nombre). */
  rotation: [number, number, number];
  echelle: number;
  /** Vrai si l'éditeur peut le changer ; sinon `raison` dit pourquoi. */
  modifiable: boolean;
  raison?: string;
  /** Ce que cet objet sait faire. */
  tourne: boolean;
  echelonne: boolean;
}

export interface DocumentHscene {
  objets: ObjetScene[];
  /** Le message du compilateur quand le fichier ne se lit pas (aucun objet alors). */
  erreur?: string;
  /** La conversion du fichier (formes à dessiner), quand il se lit. */
  conversion?: HsceneConverti;
}

export type PlaceNombres = readonly [number, number, number];

export type Operation =
  | { type: 'deplacer'; id: string; place: PlaceNombres }
  | { type: 'tourner'; id: string; rotation: PlaceNombres }
  | { type: 'echelle'; id: string; echelle: number }
  | { type: 'supprimer'; id: string }
  | { type: 'dupliquer'; id: string }
  | { type: 'renommer'; id: string; nom: string }
  | { type: 'ajouter'; genre: 'modele' | 'cube' | 'sphere' | 'plan' | 'lumiere' | 'repere'; fichier?: string; place: PlaceNombres };

// ─── Les nombres ───

const NOMBRE = String.raw`-?\d+(?:,\d+)?`;
const lireNombre = (texte: string): number => Number(texte.replace(',', '.'));

/** Un nombre écrit comme Humalis l'écrit : virgule décimale, trois décimales au plus, jamais « -0 ». */
export function ecrireNombre(n: number): string {
  if (!Number.isFinite(n)) throw new Error(`« ${n} » n’est pas un nombre que l’éditeur peut écrire.`);
  const arrondi = Math.round(n * 1000) / 1000;
  if (arrondi === 0) return '0';
  return String(arrondi).replace('.', ',');
}

const egaux = (a: number, b: number) => Math.abs(a - b) < 1e-6;

// ─── Une ligne : sa partie code, ses textes masqués ───

/** La partie code d'une ligne (avant un « # » hors des guillemets). */
function finDuCode(ligne: string): number {
  let dans = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (c === '"') dans = !dans;
    else if (c === '#' && !dans) return i;
  }
  return ligne.length;
}

/** La même ligne, l'intérieur des guillemets remplacé par « _ » : les recherches ne se trompent pas sur un texte. */
function masquer(code: string): string {
  let dans = false;
  let sortie = '';
  for (const c of code) {
    if (c === '"') {
      dans = !dans;
      sortie += c;
    } else sortie += dans ? '_' : c;
  }
  return sortie;
}

interface Portee {
  debut: number;
  fin: number;
}

interface LigneLue {
  /** Le début de la place (« a ») et les trois nombres, s'ils sont écrits en chiffres. */
  place?: Portee[];
  /** Les nombres de la rotation (trois, ou un pour un repère). */
  rotation?: Portee[];
  echelle?: Portee;
  /** Le nom d'un repère, sans les guillemets. */
  nom?: Portee;
  /** Où insérer une option qui manque, et si la ligne a déjà « avec ». */
  insertion: number;
  aDesOptions: boolean;
}

const MOT_FORME = String.raw`(?:mod[eè]le\s+"[^"]*"|terrain\s+"[^"]*"|rep[eè]re\s+"([^"]*)"|cube|sph[eè]re|plan|lumi[eè]re|[A-Z][\wÀ-ÿ]*)`;
const RE_FORME = new RegExp(String.raw`^(\s*)${MOT_FORME}\s+(?:a|à)\s+`);
const RE_PLACE = new RegExp(String.raw`^(${NOMBRE}),(\s+)(${NOMBRE}),(\s+)(${NOMBRE})(?=\s|$)`);
const RE_ROTATION3 = new RegExp(String.raw`\b(?:avec|et)\s+rotation\s+(${NOMBRE}),\s+(${NOMBRE}),\s+(${NOMBRE})(?:\s+degr[eé]s?)?`);
const RE_ROTATION1 = new RegExp(String.raw`\b(?:avec|et)\s+rotation\s+(${NOMBRE})(?:\s+degr[eé]s?)?`);
const RE_ECHELLE = new RegExp(String.raw`\b(?:avec|et)\s+[eé]chelle\s+(${NOMBRE})(?=\s|$)`);

/** Les portées des nombres d'une correspondance (groupes `groupes`), en positions dans la ligne. */
function porteesDe(m: RegExpExecArray, decalage: number, groupes: number[]): Portee[] {
  const portees: Portee[] = [];
  let reste = 0;
  for (const g of groupes) {
    const valeur = m[g]!;
    const ici = m[0].indexOf(valeur, reste);
    const debut = decalage + m.index + ici;
    portees.push({ debut, fin: debut + valeur.length });
    reste = ici + valeur.length;
  }
  return portees;
}

function lireLigne(ligne: string, repere: boolean): LigneLue {
  const code = ligne.slice(0, finDuCode(ligne));
  const masque = masquer(code);
  const fin = masque.trimEnd().length;
  const sansOmbre = /\s+sans\s+ombre$/.exec(masque.slice(0, fin));
  const lue: LigneLue = { insertion: sansOmbre ? sansOmbre.index : fin, aDesOptions: /\savec\s/.test(` ${masque} `) };
  const forme = RE_FORME.exec(masque);
  if (!forme) return lue;
  if (repere) {
    const ouvre = code.indexOf('"');
    const ferme = code.indexOf('"', ouvre + 1);
    lue.nom = { debut: ouvre + 1, fin: ferme };
  }
  const debutPlace = forme[0].length;
  const place = RE_PLACE.exec(masque.slice(debutPlace));
  if (place) lue.place = porteesDe(place, debutPlace, [1, 3, 5]);
  const apres = place ? debutPlace + place[0].length : debutPlace;
  const queue = masque.slice(apres);
  const rotation = (repere ? RE_ROTATION1 : RE_ROTATION3).exec(queue);
  if (rotation) lue.rotation = porteesDe(rotation, apres, repere ? [1] : [1, 2, 3]);
  const echelle = RE_ECHELLE.exec(queue);
  if (echelle) lue.echelle = porteesDe(echelle, apres, [1])[0];
  return lue;
}

// ─── Les listes de fiches (« variable arbres = [fiche avec x … et z …, …] ») ───

interface FicheLue {
  debut: number;
  fin: number;
  champs: Map<string, Portee | 'calcule'>;
}

const RE_VARIABLE_LISTE = /^\s*variable\s+([\p{L}_][\p{L}\p{N}_]*)\s*=\s*\[/u;

/** Les fiches d'une liste écrite sur une ligne ; undefined si la liste n'est pas une suite de « fiche avec … ». */
function lireListe(ligne: string): { nom: string; fiches: FicheLue[] } | undefined {
  const code = ligne.slice(0, finDuCode(ligne));
  const masque = masquer(code);
  const v = RE_VARIABLE_LISTE.exec(masque);
  if (!v) return undefined;
  const ouvre = v[0].length;
  const ferme = masque.lastIndexOf(']');
  if (ferme < ouvre) return undefined;
  const interieur = masque.slice(ouvre, ferme);
  if (interieur.trim() === '') return { nom: v[1]!, fiches: [] };
  const debuts: number[] = [];
  const re = /fiche\s+avec\s+/g;
  for (let m = re.exec(interieur); m; m = re.exec(interieur)) debuts.push(ouvre + m.index);
  if (debuts.length === 0 || masque.slice(ouvre, debuts[0]).trim() !== '') return undefined;
  const fiches: FicheLue[] = [];
  for (let k = 0; k < debuts.length; k++) {
    const debut = debuts[k]!;
    let fin = k + 1 < debuts.length ? debuts[k + 1]! : ferme;
    const brut = masque.slice(debut, fin);
    // La fin de la fiche : avant la virgule qui la sépare de la suivante.
    const separateur = k + 1 < debuts.length ? /,\s*$/.exec(brut) : null;
    if (k + 1 < debuts.length && !separateur) return undefined;
    fin = separateur ? debut + separateur.index : debut + brut.trimEnd().length;
    const texte = masque.slice(debut, fin);
    if (/[[\]]|\bfiche\b.*\bfiche\b/.test(texte)) return undefined;
    const champs = new Map<string, Portee | 'calcule'>();
    const corps = texte.replace(/^fiche\s+avec\s+/, '');
    const decalage = debut + texte.length - corps.length;
    let position = 0;
    for (const morceau of corps.split(/(\s+et\s+)/)) {
      if (/^\s+et\s+$/.test(morceau)) {
        position += morceau.length;
        continue;
      }
      const m = new RegExp(String.raw`^([\p{L}_][\p{L}\p{N}_]*)\s+(.*)$`, 'u').exec(morceau);
      if (m) {
        const valeur = m[2]!.trim();
        const debutValeur = decalage + position + morceau.indexOf(m[2]!);
        champs.set(m[1]!, new RegExp(`^${NOMBRE}$`).test(valeur) ? { debut: debutValeur, fin: debutValeur + valeur.length } : 'calcule');
      }
      position += morceau.length;
    }
    fiches.push({ debut, fin, champs });
  }
  return { nom: v[1]!, fiches };
}

// ─── Lire le document ───

const GENRES: Record<string, GenreObjet> = { plan: 'plan', cube: 'cube', sphere: 'sphere', mod: 'modele', lum: 'lumiere', terrain: 'terrain', natif: 'natif' };
const TOURNENT = new Set<GenreObjet>(['plan', 'cube', 'sphere', 'modele', 'instance', 'repere']);
const ECHELONNENT = new Set<GenreObjet>(['plan', 'cube', 'sphere', 'modele', 'instance']);
const RE_MODELES = /^\s*mod[eè]les\s+"([^"]*)"\s+selon\s+([\p{L}_][\p{L}\p{N}_]*)/u;
const PLACE_CALCULEE = 'sa place est calculée (elle s’écrit avec des variables ou un calcul) : changez-la à la main dans le fichier.';

/** Lit un .hscene : ses objets, ou l'erreur du compilateur. */
export function lireDocument(fichier: string, texte: string): DocumentHscene {
  let conversion: HsceneConverti;
  try {
    conversion = convertirHscene(fichier, texte);
  } catch (err) {
    return { objets: [], erreur: (err as Error).message };
  }
  const lignes = texte.split('\n').map((l) => l.replace(/\r$/, ''));
  const objets: ObjetScene[] = [];
  const listes = new Map<string, { ligne: number; fiches: FicheLue[] }>();
  lignes.forEach((l, i) => {
    const liste = lireListe(l);
    if (liste) listes.set(liste.nom, { ligne: i + 1, fiches: liste.fiches });
  });

  for (const r of conversion.reperes) {
    const lue = lireLigne(lignes[r.ligne - 1]!, true);
    const ecrite = lue.place?.map((p) => lireNombre(lignes[r.ligne - 1]!.slice(p.debut, p.fin)));
    const modifiable = ecrite !== undefined && egaux(ecrite[0]!, r.x) && egaux(ecrite[1]!, r.y) && egaux(ecrite[2]!, r.z);
    objets.push({
      id: `L${r.ligne}`, genre: 'repere', ligne: r.ligne, nom: r.nom, place: [r.x, r.y, r.z], rotation: [0, r.rotation, 0], echelle: 1,
      modifiable, ...(modifiable ? {} : { raison: PLACE_CALCULEE }), tourne: true, echelonne: false,
    });
  }

  conversion.contenu.formes.forEach((f, i) => {
    const ligne = conversion.lignes[i]!;
    const texteLigne = lignes[ligne - 1]!;
    if (f.g === 'mods') {
      const m = RE_MODELES.exec(texteLigne);
      const liste = m ? listes.get(m[2]!) : undefined;
      const fichierModele = m?.[1];
      (f.src ?? []).forEach((s, k) => {
        const fiche = liste?.fiches[k];
        const ecrites = fiche && liste!.fiches.length === (f.src ?? []).length;
        const lu = (nom: string) => {
          const p = fiche?.champs.get(nom);
          return p === undefined ? undefined : p === 'calcule' ? Number.NaN : lireNombre(texteDe(lignes[liste!.ligne - 1]!, p));
        };
        const ry = fiche?.champs.has('ry') ? lu('ry') : lu('rotation');
        const attendus: [string, number | undefined, number][] = [['x', lu('x'), s[0]], ['y', lu('y'), s[1]], ['z', lu('z'), s[2]], ['rx', lu('rx'), s[3]], ['ry', ry, s[4]], ['rz', lu('rz'), s[5]], ['echelle', lu('echelle'), s[6]]];
        const fidele = ecrites && attendus.every(([nom, ecrit, vrai]) => (ecrit === undefined ? egaux(vrai, nom === 'echelle' ? 1 : 0) : egaux(ecrit, vrai)));
        objets.push({
          id: `L${ligne}#${k}`, genre: 'instance', ligne, instance: k, ...(fichierModele ? { fichier: fichierModele } : {}),
          place: [s[0], s[1], s[2]], rotation: [s[3], s[4], s[5]], echelle: s[6],
          modifiable: Boolean(fidele), ...(fidele ? {} : { raison: liste ? PLACE_CALCULEE : 'cette liste n’est pas écrite dans le fichier, fiche par fiche : changez-la à la main.' }),
          tourne: true, echelonne: true,
        });
      });
      return;
    }
    const genre = GENRES[f.g];
    if (!genre) return;
    const lue = lireLigne(texteLigne, false);
    const place: [number, number, number] = [f.x ?? 0, f.y ?? 0, f.z ?? 0];
    const ecrite = lue.place?.map((p) => lireNombre(texteDe(texteLigne, p)));
    const rotation: [number, number, number] = [f.rx ?? 0, f.ry ?? 0, f.rz ?? 0];
    const rotationFidele = !lue.rotation || lue.rotation.every((p, j) => egaux(lireNombre(texteDe(texteLigne, p)), rotation[j]!));
    const echelleFidele = !lue.echelle || egaux(lireNombre(texteDe(texteLigne, lue.echelle)), f.e ?? 1);
    const modifiable = ecrite !== undefined && ecrite.every((n, j) => egaux(n, place[j]!)) && rotationFidele && echelleFidele;
    objets.push({
      id: `L${ligne}`, genre, ligne, ...(f.m !== undefined && f.g === 'mod' ? { fichier: modeleDeLaLigne(texteLigne) ?? f.m } : {}),
      ...(f.g === 'terrain' && f.hf ? { fichier: f.hf } : {}),
      place, rotation, echelle: f.e ?? 1,
      modifiable, ...(modifiable ? {} : { raison: PLACE_CALCULEE }),
      tourne: TOURNENT.has(genre), echelonne: ECHELONNENT.has(genre),
    });
  });

  objets.sort((a, b) => a.ligne - b.ligne || (a.instance ?? -1) - (b.instance ?? -1));
  return { objets, conversion };
}

const texteDe = (ligne: string, p: Portee) => ligne.slice(p.debut, p.fin);
const modeleDeLaLigne = (ligne: string) => /^\s*mod[eè]le\s+"([^"]*)"/.exec(ligne)?.[1];

// ─── Les opérations ───

/** Remplace des portées d'une ligne (de la fin vers le début, pour garder les positions). */
function remplacer(ligne: string, changements: { portee: Portee; texte: string }[]): string {
  let sortie = ligne;
  for (const c of [...changements].sort((a, b) => b.portee.debut - a.portee.debut)) {
    sortie = sortie.slice(0, c.portee.debut) + c.texte + sortie.slice(c.portee.fin);
  }
  return sortie;
}

const inserer = (ligne: string, position: number, texte: string) => ligne.slice(0, position) + texte + ligne.slice(position);

function trouver(doc: DocumentHscene, id: string): ObjetScene {
  const objet = doc.objets.find((o) => o.id === id);
  if (!objet) throw new Error(`cet objet n’existe plus dans le fichier (${id}) : le fichier a peut-être changé à côté. Rechargez-le.`);
  return objet;
}

function exigerModifiable(o: ObjetScene): void {
  if (!o.modifiable) throw new Error(o.raison ?? PLACE_CALCULEE);
}

function verifierNombres(nombres: readonly number[]): void {
  for (const n of nombres) if (!Number.isFinite(n)) throw new Error(`« ${n} » n’est pas un nombre.`);
}

const NOM_REPERE = /^[\p{L}\p{N}_ -]+$/u;

/** Le premier nom libre après « nom » : « depart » → « depart-2 », « depart-2 » → « depart-3 »… */
function nomSuivant(nom: string, pris: ReadonlySet<string>): string {
  const m = /^(.*)-(\d+)$/.exec(nom);
  const base = m ? m[1]! : nom;
  for (let i = m ? Number(m[2]) + 1 : 2; ; i++) if (!pris.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** Le premier « repere-N » libre, à partir de 1. */
function repereLibre(pris: ReadonlySet<string>): string {
  for (let i = 1; ; i++) if (!pris.has(`repere-${i}`)) return `repere-${i}`;
}

/** Le texte d'une ligne (ou d'une fiche) avec sa place, sa rotation, son échelle changées. */
function changerLigne(ligne: string, o: ObjetScene, change: { place?: PlaceNombres; rotation?: PlaceNombres; echelle?: number }): string {
  const lue = lireLigne(ligne, o.genre === 'repere');
  const changements: { portee: Portee; texte: string }[] = [];
  if (change.place) {
    if (!lue.place) throw new Error(PLACE_CALCULEE);
    lue.place.forEach((p, j) => changements.push({ portee: p, texte: ecrireNombre(change.place![j]!) }));
  }
  let ajout = '';
  if (change.rotation) {
    const nombres = o.genre === 'repere' ? [change.rotation[1]] : [...change.rotation];
    if (lue.rotation) lue.rotation.forEach((p, j) => changements.push({ portee: p, texte: ecrireNombre(nombres[j]!) }));
    else ajout += `${lue.aDesOptions || ajout ? ' et' : ' avec'} rotation ${nombres.map(ecrireNombre).join(', ')} degres`;
  }
  if (change.echelle !== undefined) {
    if (lue.echelle) changements.push({ portee: lue.echelle, texte: ecrireNombre(change.echelle) });
    else ajout += `${lue.aDesOptions || ajout ? ' et' : ' avec'} echelle ${ecrireNombre(change.echelle)}`;
  }
  const remplacee = remplacer(ligne, changements);
  return ajout ? inserer(remplacee, positionApres(lue.insertion, changements), ajout) : remplacee;
}

/** La position d'insertion après des remplacements faits avant elle. */
function positionApres(position: number, changements: { portee: Portee; texte: string }[]): number {
  let p = position;
  for (const c of changements) if (c.portee.fin <= position) p += c.texte.length - (c.portee.fin - c.portee.debut);
  return p;
}

/** Une fiche d'une liste avec ses champs changés (ou ajoutés en fin de fiche). */
function changerFiche(ligne: string, fiche: FicheLue, valeurs: Record<string, number>): string {
  const changements: { portee: Portee; texte: string }[] = [];
  let ajout = '';
  for (const [nom, valeur] of Object.entries(valeurs)) {
    const p = fiche.champs.get(nom);
    if (p === 'calcule') throw new Error(PLACE_CALCULEE);
    if (p) changements.push({ portee: p, texte: ecrireNombre(valeur) });
    else ajout += ` et ${nom} ${ecrireNombre(valeur)}`;
  }
  const avecAjout = inserer(ligne, fiche.fin, ajout);
  return remplacer(avecAjout, changements);
}

function ficheDe(lignes: string[], o: ObjetScene): { ligne: number; liste: { nom: string; fiches: FicheLue[] }; fiche: FicheLue } {
  const texteLigne = lignes[o.ligne - 1]!;
  const nom = RE_MODELES.exec(texteLigne)?.[2];
  const indexListe = lignes.findIndex((l) => lireListe(l)?.nom === nom);
  if (!nom || indexListe < 0) throw new Error(o.raison ?? PLACE_CALCULEE);
  const liste = lireListe(lignes[indexListe]!)!;
  return { ligne: indexListe + 1, liste, fiche: liste.fiches[o.instance!]! };
}

/** Le texte d'une ligne neuve pour « ajouter ». */
function ligneNeuve(op: Extract<Operation, { type: 'ajouter' }>, pris: ReadonlySet<string>): string {
  const place = op.place.map(ecrireNombre).join(', ');
  switch (op.genre) {
    case 'modele':
      if (!op.fichier || !/\.(glb|gltf)$/i.test(op.fichier) || op.fichier.includes('"')) throw new Error('un modèle se pose depuis un fichier .glb ou .gltf du dossier du jeu.');
      return `modele "${op.fichier}" a ${place}`;
    case 'cube':
      return `cube a ${place} de 1 par 1 par 1`;
    case 'sphere':
      return `sphere a ${place} de rayon 0,5`;
    case 'plan':
      return `plan a ${place} de 10 par 10`;
    case 'lumiere':
      return `lumiere a ${place} avec portee 10`;
    case 'repere':
      return `repere "${repereLibre(pris)}" a ${place}`;
  }
}

/** Applique une opération ; rend le texte neuf et l'objet à choisir ensuite. */
export function operer(fichier: string, texte: string, op: Operation): { texte: string; selection?: string } {
  const doc = lireDocument(fichier, texte);
  if (doc.erreur) throw new Error(doc.erreur);
  const finLigne = texte.includes('\r\n') ? '\r\n' : '\n';
  const lignes = texte.split('\n');
  const cr = (i: number) => (lignes[i]!.endsWith('\r') ? '\r' : '');
  const sans = (i: number) => lignes[i]!.replace(/\r$/, '');
  const noms = new Set(doc.objets.filter((o) => o.genre === 'repere').map((o) => o.nom!));

  if (op.type === 'ajouter') {
    verifierNombres(op.place);
    const premiere = lignes.find((l) => l.trim() !== '' && !l.trim().startsWith('#')) ?? '';
    const retrait = /^\s*/.exec(premiere)![0];
    const nouvelle = retrait + ligneNeuve(op, noms);
    const finit = texte.endsWith('\n');
    const resultat = finit ? `${texte}${nouvelle}${finLigne}` : texte === '' ? nouvelle : `${texte}${finLigne}${nouvelle}`;
    const numero = finit ? lignes.length : lignes.length + (texte === '' ? 0 : 1);
    return verifier(fichier, resultat, `L${numero}`);
  }

  const o = trouver(doc, op.id);
  const i = o.ligne - 1;

  if (op.type === 'renommer') {
    if (o.genre !== 'repere') throw new Error('seul un repère a un nom à changer.');
    const nom = op.nom.trim();
    if (!NOM_REPERE.test(nom)) throw new Error('le nom d’un repère s’écrit avec des lettres, des chiffres, des espaces, « - » et « _ ».');
    if (nom !== o.nom && noms.has(nom)) throw new Error(`il y a déjà un repère « ${nom} » dans ce fichier.`);
    const lue = lireLigne(sans(i), true);
    lignes[i] = remplacer(sans(i), [{ portee: lue.nom!, texte: nom }]) + cr(i);
    return verifier(fichier, lignes.join('\n'), o.id);
  }

  if (op.type === 'supprimer') {
    if (o.genre === 'instance') {
      const { ligne, liste, fiche } = ficheDe(lignes, o);
      const k = o.instance!;
      const l = lignes[ligne - 1]!;
      let debut = fiche.debut, fin = fiche.fin;
      if (k + 1 < liste.fiches.length) fin = liste.fiches[k + 1]!.debut;
      else if (k > 0) debut = liste.fiches[k - 1]!.fin;
      lignes[ligne - 1] = l.slice(0, debut) + l.slice(fin);
    } else {
      lignes.splice(i, 1);
    }
    return verifier(fichier, lignes.join('\n'));
  }

  exigerModifiable(o);

  if (op.type === 'dupliquer') {
    const place: PlaceNombres = [o.place[0] + 1, o.place[1], o.place[2] + 1];
    if (o.genre === 'instance') {
      const { ligne, fiche } = ficheDe(lignes, o);
      const l = lignes[ligne - 1]!;
      const seule = l.slice(fiche.debut, fiche.fin);
      const decale = changerFiche(seule, { ...fiche, debut: 0, fin: seule.length, champs: decaler(fiche.champs, -fiche.debut) }, { x: place[0], y: place[1], z: place[2] });
      lignes[ligne - 1] = inserer(l, fiche.fin, `, ${decale}`);
      return verifier(fichier, lignes.join('\n'), `L${o.ligne}#${o.instance! + 1}`);
    }
    let copie = changerLigne(sans(i), o, { place });
    if (o.genre === 'repere') {
      const lue = lireLigne(copie, true);
      copie = remplacer(copie, [{ portee: lue.nom!, texte: nomSuivant(o.nom!, noms) }]);
    }
    lignes.splice(i + 1, 0, copie + cr(i));
    return verifier(fichier, lignes.join('\n'), `L${o.ligne + 1}`);
  }

  if (op.type === 'echelle') {
    if (!o.echelonne) throw new Error(o.genre === 'repere' ? 'un repère n’a pas d’échelle.' : 'une lumière, un terrain ou un dessin écrit à la main n’a pas d’échelle ici.');
    verifierNombres([op.echelle]);
    if (op.echelle <= 0) throw new Error('l’échelle est plus grande que 0.');
  }
  if (op.type === 'tourner') {
    if (!o.tourne) throw new Error('une lumière, un terrain ou un dessin écrit à la main ne tourne pas ici.');
    verifierNombres(op.rotation);
  }
  if (op.type === 'deplacer') verifierNombres(op.place);

  if (o.genre === 'instance') {
    const { ligne, fiche } = ficheDe(lignes, o);
    const valeurs: Record<string, number> = {};
    if (op.type === 'deplacer') Object.assign(valeurs, { x: op.place[0], y: op.place[1], z: op.place[2] });
    if (op.type === 'tourner') {
      valeurs[fiche.champs.has('ry') ? 'ry' : 'rotation'] = op.rotation[1];
      if (op.rotation[0] !== 0 || fiche.champs.has('rx')) valeurs.rx = op.rotation[0];
      if (op.rotation[2] !== 0 || fiche.champs.has('rz')) valeurs.rz = op.rotation[2];
    }
    if (op.type === 'echelle') valeurs.echelle = op.echelle;
    lignes[ligne - 1] = changerFiche(lignes[ligne - 1]!, fiche, valeurs);
    return verifier(fichier, lignes.join('\n'), o.id);
  }

  const change = op.type === 'deplacer' ? { place: op.place } : op.type === 'tourner' ? { rotation: op.rotation } : { echelle: op.echelle };
  lignes[i] = changerLigne(sans(i), o, change) + cr(i);
  return verifier(fichier, lignes.join('\n'), o.id);
}

function decaler(champs: Map<string, Portee | 'calcule'>, d: number): Map<string, Portee | 'calcule'> {
  return new Map([...champs].map(([k, p]) => [k, p === 'calcule' ? p : { debut: p.debut + d, fin: p.fin + d }]));
}

/** Relit le texte produit : une opération qui le rendrait illisible est refusée. */
function verifier(fichier: string, texte: string, selection?: string): { texte: string; selection?: string } {
  try {
    convertirHscene(fichier, texte);
  } catch (err) {
    throw new Error(`l’éditeur refuse ce changement, le fichier ne se lirait plus : ${(err as Error).message}`);
  }
  return { texte, ...(selection ? { selection } : {}) };
}

/** Applique une opération et rend le texte neuf. */
export function appliquer(fichier: string, texte: string, op: Operation): string {
  return operer(fichier, texte, op).texte;
}
