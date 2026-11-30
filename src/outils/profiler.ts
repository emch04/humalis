/**
 * « humalis profiler programme.humalis -- arguments » : le programme tourne sous le profileur de Node, puis le temps
 * et la mémoire sont rendus aux lignes Humalis.
 *
 * Trois mesures, prises pendant une seule exécution :
 * - le profil du processeur (`--cpu-prof`) : un échantillon de la pile toutes les 200 µs, avec la ligne où chaque
 *   fonction travaillait ;
 * - la couverture de V8 (`NODE_V8_COVERAGE`) : le nombre exact d'appels de chaque fonction et de passages de chaque bloc ;
 * - la mémoire au plus haut du processus (`process.resourceUsage().maxRSS`), écrite à la sortie par un petit module
 *   chargé avant le programme.
 *
 * La carte de sources du programme (`programme.mjs.map`) relie chaque ligne produite à sa ligne Humalis. Le temps passé
 * dans un outil du programme produit (mise en forme d'un nombre, d'un texte…) est rendu à la ligne Humalis qui l'appelle.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { decoderVlq } from '../cibles/lignes-humalis.js';

/** Une ligne d'un fichier Humalis. */
export interface Lieu {
  fichier: string;
  ligne: number;
}

export interface FonctionProfilee {
  nom: string;
  lieu: Lieu;
  /** Temps où la fonction était sur la pile, en millisecondes (ses appels compris). */
  total: number;
  /** Temps passé dans la fonction elle-même (et dans les outils qu'elle appelle), en millisecondes. */
  propre: number;
  /** Nombre d'appels, quand la couverture a été lue. */
  appels?: number;
}

export interface LigneProfilee {
  lieu: Lieu;
  /** Temps passé sur cette ligne, en millisecondes (sans les fonctions Humalis qu'elle appelle). */
  propre: number;
  /** Nombre de passages, quand la couverture a été lue. */
  passages?: number;
  texte: string;
}

export interface Profil {
  /** Durée échantillonnée, en millisecondes. */
  duree: number;
  /** Temps passé dans le programme Humalis (ses fonctions et leurs outils), en millisecondes. */
  programme: number;
  ramasseMiettes: number;
  /** Démarrage de Node, chargement du programme, attente (minuteries, réseau…). */
  horsProgramme: number;
  /** Mémoire au plus haut du processus, en octets. */
  memoireMax?: number;
  fonctions: FonctionProfilee[];
  lignes: LigneProfilee[];
}

/** Le profil du processeur, tel que Node l'écrit (`.cpuprofile`). */
export interface ProfilCpu {
  nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number; columnNumber: number }; children?: number[]; positionTicks?: { line: number; ticks: number }[] }[];
  startTime: number;
  endTime: number;
  samples: number[];
  timeDeltas: number[];
}

/** La couverture d'un script, telle que V8 l'écrit. */
export interface CouvertureScript {
  url: string;
  functions: { functionName: string; ranges: { startOffset: number; endOffset: number; count: number }[] }[];
}

interface Carte {
  sources: string[];
  sourcesContent?: (string | null)[];
  mappings: string;
}

/** Les lignes du code produit (à partir de 1), rendues à leur ligne Humalis. */
export function lignesDeLaCarte(carte: Carte, code: string, dossierDeLaCarte: string, base = process.cwd()): Map<number, Lieu> {
  const produites = code.split('\n');
  const sources = carte.sources.map((s) => relative(base, resolve(dossierDeLaCarte, s)).split('\\').join('/') || s);
  const resultat = new Map<number, Lieu>();
  let source = 0;
  let ligneSource = 0;
  carte.mappings.split(';').forEach((groupe, index) => {
    const texte = produites[index] ?? '';
    const retrait = texte.length - texte.trimStart().length;
    let colonne = 0;
    let choisi: Lieu | undefined;
    let premier: Lieu | undefined;
    for (const segment of groupe.split(',')) {
      if (segment === '') continue;
      const valeurs = decoderVlq(segment);
      colonne += valeurs[0] ?? 0;
      if (valeurs.length < 4) continue;
      source += valeurs[1]!;
      ligneSource += valeurs[2]!;
      const lieu = { fichier: sources[source] ?? '?', ligne: ligneSource + 1 };
      premier ??= lieu;
      // Le segment qui couvre le début du texte de la ligne (après son retrait).
      if (colonne <= retrait) choisi = lieu;
    }
    const lieu = choisi ?? premier;
    if (lieu) resultat.set(index + 1, lieu);
  });
  return resultat;
}

const cle = (lieu: Lieu) => `${lieu.fichier}:${lieu.ligne}`;

/** Le nom d'une fonction d'après sa ligne de déclaration ; rien quand la ligne n'en déclare pas. */
function nomDeclare(texte: string): string | undefined {
  if (/^\s*programme\s*:/u.test(texte)) return 'programme';
  const fonction = /^\s*(?:fonction|methode|méthode)\s+([\p{L}_][\p{L}\p{N}_]*)/u.exec(texte);
  return fonction?.[1];
}

/** Échappe un nom pour une expression régulière. */
const echapper = (texte: string) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export interface DonneesProfil {
  cpu: ProfilCpu;
  /** L'adresse (file://…) du programme produit. */
  url: string;
  code: string;
  lignes: Map<number, Lieu>;
  /** Le texte d'une ligne Humalis. */
  texte: (lieu: Lieu) => string;
  couverture?: CouvertureScript;
  memoireMax?: number;
}

/** Le profil, rendu aux lignes et aux fonctions Humalis. */
export function analyserProfil(d: DonneesProfil): Profil {
  const { cpu, url, code, lignes } = d;
  const noeuds = new Map(cpu.nodes.map((n) => [n.id, n]));
  const parents = new Map<number, number>();
  for (const n of cpu.nodes) for (const enfant of n.children ?? []) parents.set(enfant, n.id);

  // Les débuts de lignes du code produit : une position (ligne, colonne) devient un décalage, et inversement.
  const debuts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') debuts.push(i + 1);
  const ligneDe = (decalage: number) => {
    let bas = 0;
    let haut = debuts.length - 1;
    while (bas < haut) {
      const milieu = (bas + haut + 1) >> 1;
      if (debuts[milieu]! <= decalage) bas = milieu;
      else haut = milieu - 1;
    }
    return bas + 1;
  };
  const textesProduits = code.split('\n');

  // La couverture : le compte de chaque bloc ; le plus petit bloc qui contient un point donne son nombre de passages.
  const blocs = (d.couverture?.functions ?? []).flatMap((f) => f.ranges.map((r, i) => ({ ...r, fonction: i === 0 })));
  const passagesEn = (decalage: number): number | undefined => {
    let meilleur: { startOffset: number; endOffset: number; count: number } | undefined;
    for (const b of blocs) {
      if (b.startOffset <= decalage && decalage < b.endOffset && (!meilleur || b.endOffset - b.startOffset < meilleur.endOffset - meilleur.startOffset)) meilleur = b;
    }
    return meilleur?.count;
  };
  // Les passages de chaque ligne Humalis : le plus grand compte de ses lignes produites (les lignes qui ne font que
  // fermer un bloc, « } », ne comptent pas).
  const passages = new Map<string, number>();
  if (d.couverture) {
    for (const [produite, lieu] of lignes) {
      const texte = textesProduits[produite - 1] ?? '';
      if (/^[\s})\];,]*$/.test(texte)) continue;
      const debut = debuts[produite - 1]!;
      let compte = passagesEn(debut + (texte.length - texte.trimStart().length));
      // Une boucle (« pour », « tant que ») : son corps commence sur la ligne, et compte ses tours.
      for (const b of blocs) if (!b.fonction && b.startOffset >= debut && b.startOffset < debut + texte.length && b.count > (compte ?? 0)) compte = b.count;
      if (compte !== undefined) passages.set(cle(lieu), Math.max(passages.get(cle(lieu)) ?? 0, compte));
    }
  }

  // Chaque nœud du profil : une fonction déclarée en Humalis, une ligne Humalis sans déclaration (une fonction passée
  // comme valeur), ou un outil (le reste du programme produit, Node, V8).
  type Genre = { genre: 'declaree'; lieu: Lieu; nom: string } | { genre: 'interne'; lieu: Lieu } | { genre: 'outil' };
  const genres = new Map<number, Genre>();
  for (const n of cpu.nodes) {
    const lieu = n.callFrame.url === url ? lignes.get(n.callFrame.lineNumber + 1) : undefined;
    if (!lieu) { genres.set(n.id, { genre: 'outil' }); continue; }
    const nom = nomDeclare(d.texte(lieu));
    genres.set(n.id, nom !== undefined ? { genre: 'declaree', lieu, nom } : { genre: 'interne', lieu });
  }

  // La durée de chaque échantillon : le temps jusqu'au suivant.
  const durees = cpu.samples.map((_, i) => (i + 1 < cpu.timeDeltas.length ? cpu.timeDeltas[i + 1]! : Math.max(0, cpu.endTime - (cpu.startTime + cpu.timeDeltas.reduce((s, x) => s + x, 0)))) / 1000);

  const fonctions = new Map<string, FonctionProfilee>();
  const propreDesNoeuds = new Map<number, number>();
  const outils = new Map<string, { noeud: number; nom: string; temps: number }>();
  let ramasseMiettes = 0;
  let horsProgramme = 0;
  let programme = 0;
  cpu.samples.forEach((feuille, i) => {
    const duree = durees[i] ?? 0;
    const nomFeuille = noeuds.get(feuille)?.callFrame.functionName;
    if (nomFeuille === '(garbage collector)') { ramasseMiettes += duree; return; }
    // La pile, de la feuille à la racine.
    const pile: number[] = [];
    for (let n: number | undefined = feuille; n !== undefined; n = parents.get(n)) pile.push(n);
    const humaine = pile.findIndex((n) => genres.get(n)!.genre !== 'outil');
    if (humaine < 0) { horsProgramme += duree; return; }
    programme += duree;
    const declaree = pile.find((n) => genres.get(n)!.genre === 'declaree');
    const vues = new Set<string>();
    for (const n of pile) {
      const g = genres.get(n)!;
      if (g.genre !== 'declaree' || vues.has(cle(g.lieu))) continue;
      vues.add(cle(g.lieu));
      const f = fonctions.get(cle(g.lieu)) ?? fonctions.set(cle(g.lieu), { nom: g.nom, lieu: g.lieu, total: 0, propre: 0 }).get(cle(g.lieu))!;
      f.total += duree;
      if (n === declaree) f.propre += duree;
    }
    const noeudHumain = pile[humaine]!;
    if (humaine === 0) propreDesNoeuds.set(noeudHumain, (propreDesNoeuds.get(noeudHumain) ?? 0) + duree);
    else {
      // Un outil appelé par une ligne Humalis : le nom de l'outil appelé directement par elle.
      const appele = noeuds.get(pile[humaine - 1]!)!.callFrame.functionName;
      const k = `${noeudHumain}|${appele}`;
      (outils.get(k) ?? outils.set(k, { noeud: noeudHumain, nom: appele, temps: 0 }).get(k)!).temps += duree;
    }
  });

  const lignesProfilees = new Map<string, LigneProfilee>();
  const ajouter = (lieu: Lieu, temps: number) => {
    const k = cle(lieu);
    const l = lignesProfilees.get(k) ?? lignesProfilees.set(k, { lieu, propre: 0, texte: d.texte(lieu).trim() }).get(k)!;
    l.propre += temps;
  };
  // Le temps propre d'un nœud Humalis : partagé entre ses lignes, selon les échantillons de chacune.
  for (const [id, temps] of propreDesNoeuds) {
    const n = noeuds.get(id)!;
    const ticks = (n.positionTicks ?? []).map((p) => ({ lieu: lignes.get(p.line), ticks: p.ticks })).filter((p): p is { lieu: Lieu; ticks: number } => p.lieu !== undefined);
    const somme = ticks.reduce((s, p) => s + p.ticks, 0);
    const g = genres.get(id)!;
    if (somme === 0) { if (g.genre !== 'outil') ajouter(g.lieu, temps); continue; }
    for (const p of ticks) ajouter(p.lieu, (temps * p.ticks) / somme);
  }

  // Le corps d'une fonction du programme produit : le plus petit bloc de couverture qui commence à sa déclaration.
  const corpsDe = (id: number): [number, number] => {
    const n = noeuds.get(id)!;
    const debut = (debuts[n.callFrame.lineNumber] ?? 0) + Math.max(0, n.callFrame.columnNumber);
    let corps: [number, number] | undefined;
    for (const f of d.couverture?.functions ?? []) {
      const r = f.ranges[0];
      if (r && r.startOffset <= debut && debut < r.endOffset && (!corps || r.endOffset - r.startOffset < corps[1] - corps[0])) corps = [r.startOffset, r.endOffset];
    }
    if (corps) return [ligneDe(corps[0]), ligneDe(corps[1] - 1)];
    // Sans couverture : jusqu'à l'accolade qui ferme au même retrait.
    const premiere = n.callFrame.lineNumber + 1;
    const retrait = (textesProduits[premiere - 1] ?? '').match(/^\s*/)![0];
    let fin = premiere;
    while (fin < textesProduits.length && !(textesProduits[fin]!.startsWith(`${retrait}}`) && textesProduits[fin]!.length > 0)) fin++;
    return [premiere, fin + 1];
  };
  // Le temps d'un outil : à la ligne Humalis qui l'appelle (selon le nom de l'outil dans le code produit) ; si
  // plusieurs lignes l'appellent, partagé selon leurs passages.
  for (const { noeud, nom, temps } of outils.values()) {
    const g = genres.get(noeud)!;
    if (g.genre === 'outil') continue;
    const motif = nom === 'consoleCall' ? /\bconsole\.(?:log|error)\(/ : nom === '' || nom.startsWith('(') ? undefined : new RegExp(`(?:^|[^\\w$])${echapper(nom)}\\(`);
    const [premiere, derniere] = corpsDe(noeud);
    const candidates = new Map<string, Lieu>();
    if (motif) {
      for (let l = premiere; l <= derniere; l++) {
        const lieu = lignes.get(l);
        if (lieu && motif.test(textesProduits[l - 1] ?? '')) candidates.set(cle(lieu), lieu);
      }
    }
    if (candidates.size === 0) { ajouter(g.lieu, temps); continue; }
    const poids = [...candidates.values()].map((lieu) => ({ lieu, poids: passages.get(cle(lieu)) ?? 1 }));
    const somme = poids.reduce((s, p) => s + p.poids, 0);
    for (const p of poids) ajouter(p.lieu, (temps * p.poids) / somme);
  }

  // Les appels : le compte du premier bloc de chaque fonction de la couverture, à sa ligne de déclaration.
  if (d.couverture) {
    for (const f of d.couverture.functions) {
      const r = f.ranges[0];
      if (!r) continue;
      const lieu = lignes.get(ligneDe(r.startOffset));
      if (!lieu) continue;
      const nom = nomDeclare(d.texte(lieu));
      if (nom === undefined) continue;
      const existante = fonctions.get(cle(lieu));
      if (existante) existante.appels = (existante.appels ?? 0) + r.count;
      else if (r.count > 0) fonctions.set(cle(lieu), { nom, lieu, total: 0, propre: 0, appels: r.count });
    }
  }
  for (const l of lignesProfilees.values()) l.passages = passages.get(cle(l.lieu));
  // Les lignes jamais échantillonnées mais beaucoup parcourues comptent aussi : elles rejoignent le tableau à 0 ms.
  for (const [k, compte] of passages) {
    if (lignesProfilees.has(k) || compte === 0) continue;
    const [fichier, ligne] = [k.slice(0, k.lastIndexOf(':')), Number(k.slice(k.lastIndexOf(':') + 1))];
    lignesProfilees.set(k, { lieu: { fichier, ligne }, propre: 0, passages: compte, texte: d.texte({ fichier, ligne }).trim() });
  }

  const duree = durees.reduce((s, x) => s + x, 0);
  return {
    duree,
    programme,
    ramasseMiettes,
    horsProgramme,
    memoireMax: d.memoireMax,
    fonctions: [...fonctions.values()].sort((a, b) => b.total - a.total || (b.appels ?? 0) - (a.appels ?? 0)),
    lignes: [...lignesProfilees.values()].sort((a, b) => b.propre - a.propre || (b.passages ?? 0) - (a.passages ?? 0)),
  };
}

const nombre = (n: number) => n.toLocaleString('fr-FR').replace(/\u202f/g, ' ');

/** « 12,4 ms », « 1,35 s ». */
export function temps(ms: number): string {
  if (ms >= 1000) return `${(ms / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} s`;
  return `${ms.toLocaleString('fr-FR', { maximumFractionDigits: ms < 10 ? 1 : 0 })} ms`;
}

/** « 48,2 Mo ». */
export function octets(n: number): string {
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} Go`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
  return `${Math.round(n / 1024).toLocaleString('fr-FR')} ko`;
}

const pourcent = (part: number, tout: number) => (tout > 0 ? `${Math.round((part * 100) / tout)} %` : '0 %');
const colonne = (texte: string, largeur: number) => texte + ' '.repeat(Math.max(1, largeur - texte.length));

/** Le profil en français, pour le terminal. */
export function rapportDuProfil(p: Profil, nom: string, combien = 10): string {
  const sortie: string[] = [];
  sortie.push(`Profil de ${nom} : ${temps(p.duree)} mesurées${p.memoireMax !== undefined ? `, mémoire au plus haut ${octets(p.memoireMax)}` : ''}.`);
  sortie.push(`  Le programme Humalis : ${temps(p.programme)} (${pourcent(p.programme, p.duree)}) ; le ramasse-miettes : ${temps(p.ramasseMiettes)} ; Node (démarrage, attente) : ${temps(p.horsProgramme)}.`);
  const fonctions = p.fonctions.slice(0, combien);
  if (fonctions.length > 0) {
    sortie.push('', 'Les fonctions, de la plus coûteuse à la moins coûteuse :');
    const lieux = fonctions.map((f) => `${f.nom} (${f.lieu.fichier}:${f.lieu.ligne})`);
    const largeur = Math.max(...lieux.map((l) => l.length)) + 2;
    fonctions.forEach((f, i) => {
      const appels = f.appels === undefined ? '' : `, ${nombre(f.appels)} appel${f.appels > 1 ? 's' : ''}`;
      sortie.push(`  ${colonne(lieux[i]!, largeur)}${temps(f.total)} en tout (${pourcent(f.total, p.programme)}), ${temps(f.propre)} en propre${appels}`);
    });
  }
  const lignes = p.lignes.filter((l) => l.propre > 0 || (l.passages ?? 0) > 0).slice(0, combien);
  if (lignes.length > 0) {
    sortie.push('', 'Les lignes les plus coûteuses (sans les fonctions Humalis qu\'elles appellent) :');
    const lieux = lignes.map((l) => `${l.lieu.fichier}:${l.lieu.ligne}`);
    const largeur = Math.max(...lieux.map((l) => l.length)) + 2;
    const mesures = lignes.map((l) => `${temps(l.propre)} (${pourcent(l.propre, p.programme)})${l.passages === undefined ? '' : `, ${nombre(l.passages)} passage${l.passages > 1 ? 's' : ''}`}`);
    const largeurMesure = Math.max(...mesures.map((m) => m.length)) + 2;
    lignes.forEach((l, i) => sortie.push(`  ${colonne(lieux[i]!, largeur)}${colonne(mesures[i]!, largeurMesure)}${l.texte}`));
  }
  if (p.programme === 0) sortie.push('', 'Le programme a été trop court pour être mesuré : rien n\'a été échantillonné dans ses lignes.');
  return sortie.join('\n');
}

/** Le module chargé avant le programme : la mémoire au plus haut à la sortie ; Ctrl+C arrête proprement (les mesures s'écrivent). */
const MESURE_JS = `import { writeFileSync } from 'node:fs';
const sortie = process.env.HUMALIS_PROFIL_MESURES;
delete process.env.HUMALIS_PROFIL_MESURES;
process.on('exit', () => {
  try { writeFileSync(sortie, JSON.stringify({ memoireMax: process.resourceUsage().maxRSS * 1024 })); } catch {}
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(130));
`;

export interface ResultatProfil {
  code: number;
  profil?: Profil;
  rapport: string;
}

/**
 * Lance le programme produit (programme.mjs et sa carte, dont les chemins partent de `sources`) sous le profileur, avec ses arguments, dans le dossier
 * courant ; rend son code de sortie et le profil. Les sorties du programme passent telles quelles.
 */
export async function profilerProgramme(fichiers: Map<string, string>, args: string[], options: { nom: string; sources: string; base?: string; stdio?: 'inherit' | 'pipe'; sortie?: (texte: string) => void }): Promise<ResultatProfil> {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-profil-'));
  try {
    for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
    writeFileSync(join(dossier, 'mesure.mjs'), MESURE_JS);
    const programme = join(dossier, 'programme.mjs');
    const mesures = join(dossier, 'mesures.json');
    const env = { ...process.env, NODE_V8_COVERAGE: join(dossier, 'couverture'), HUMALIS_PROFIL_MESURES: mesures };
    const enfant = spawn(process.execPath, ['--cpu-prof', '--cpu-prof-dir', join(dossier, 'cpu'), '--cpu-prof-interval', '200', '--import', pathToFileURL(join(dossier, 'mesure.mjs')).href, programme, ...args], { stdio: options.stdio ?? 'inherit', env });
    if (options.stdio === 'pipe') {
      enfant.stdout?.on('data', (morceau: Buffer) => options.sortie?.(morceau.toString('utf8')));
      enfant.stderr?.on('data', (morceau: Buffer) => options.sortie?.(morceau.toString('utf8')));
    }
    // Ctrl+C arrête le programme, pas le profileur : le profil s'écrit quand même.
    const ignorer = () => {};
    process.on('SIGINT', ignorer);
    const code = await new Promise<number>((fini) => {
      enfant.on('close', (c, signal) => fini(c ?? (signal ? 130 : 1)));
      enfant.on('error', () => fini(1));
    }).finally(() => process.off('SIGINT', ignorer));
    const cpus = (() => { try { return readdirSync(join(dossier, 'cpu')).filter((f) => f.endsWith('.cpuprofile')); } catch { return []; } })();
    if (cpus.length === 0) return { code, rapport: 'Le profil n\'a pas pu être écrit : le programme s\'est arrêté avant la fin de Node (signal ou arrêt forcé).' };
    const cpu = JSON.parse(readFileSync(join(dossier, 'cpu', cpus[0]!), 'utf8')) as ProfilCpu;
    const url = pathToFileURL(programme).href;
    let couverture: CouvertureScript | undefined;
    try {
      for (const f of readdirSync(join(dossier, 'couverture'))) {
        const lu = JSON.parse(readFileSync(join(dossier, 'couverture', f), 'utf8')) as { result: CouvertureScript[] };
        couverture ??= lu.result.find((s) => s.url === url);
      }
    } catch { /* Sans couverture : pas de nombres d'appels. */ }
    let memoireMax: number | undefined;
    try { memoireMax = JSON.parse(readFileSync(mesures, 'utf8')).memoireMax; } catch { /* Pas de mesure de mémoire. */ }
    const code_ = fichiers.get('programme.mjs')!;
    const carte = JSON.parse(fichiers.get('programme.mjs.map') ?? '{"sources":[],"mappings":""}') as Carte;
    const base = options.base ?? process.cwd();
    const lignes = lignesDeLaCarte(carte, code_, options.sources, base);
    // Le texte des lignes : celui de la carte, sinon le fichier lui-même.
    const textes = new Map<string, string[]>();
    carte.sources.forEach((s, i) => {
      const nom = relative(base, resolve(options.sources, s)).split('\\').join('/') || s;
      const contenu = carte.sourcesContent?.[i] ?? (() => { try { return readFileSync(resolve(options.sources, s), 'utf8'); } catch { return ''; } })();
      textes.set(nom, contenu.split('\n'));
    });
    const profil = analyserProfil({ cpu, url, code: code_, lignes, couverture, memoireMax, texte: (lieu) => textes.get(lieu.fichier)?.[lieu.ligne - 1] ?? '' });
    return { code, profil, rapport: rapportDuProfil(profil, options.nom) };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}
