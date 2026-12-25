/** Le rapport d'une application pesée : ses morceaux, ce qui est à regarder, et ce qui a changé depuis la version de référence. */
import { outilAndroid, programme, type Programme } from './binaires.js';
import { ErreurPoids, type ApplicationLue, type EntreePoids, type FormePoids } from './lire.js';

export type PlateformePoids = 'macos' | 'ios' | 'android' | 'windows' | 'web' | 'autre';
export const MORCEAUX = { code: 'Code', bibliotheques: 'Bibliothèques', extensions: 'Extensions (widgets, partage…)', images: 'Images', polices: 'Polices', medias: 'Sons et vidéos', debogage: 'Débogage', autres: 'Autres' } as const;
export type Morceau = keyof typeof MORCEAUX;
export interface AvisPoids { code: 'debogage' | 'doublon' | 'extension-lourde' | 'code-non-trie'; message: string; conseil: string; octets: number }
export interface RapportPoids {
  format: 1;
  application: string;
  version?: string;
  plateforme: PlateformePoids;
  forme: FormePoids;
  architectures: string[];
  extensions: string[];
  /** Le fichier livré, ou la somme du dossier. */
  total: number;
  /** Une fois installé. */
  installe: number;
  morceaux: Record<Morceau, number>;
  plusGros: { chemin: string; octets: number }[];
  avis: AvisPoids[];
}

const IMAGE = /\.(png|jpe?g|webp|gif|svg|heic|avif|ico|icns|car|ktx2?|astc)$/i, POLICE = /\.(ttf|otf|ttc|woff2?|eot)$/i;
const MEDIA = /\.(mp3|m4a|aac|wav|ogg|opus|flac|mp4|m4v|mov|webm|m3u8)$/i;
const DEBOGAGE = /(\.pdb|\.map|\.dSYM\/.*)$/i, CODE = /\.(dex|js|mjs|cjs|css|html?|wasm|dll|exe)$/i;
const BIBLIOTHEQUE = /(\.(so|dylib)|(^|\/)Frameworks\/.+)$/i;
/** Le nom d'une extension d'Apple, si ce fichier est dedans. */
const extensionDe = (chemin: string): string | undefined => /(?:^|\/)([^/]+)\.appex\//.exec(chemin)?.[1];
/** Seuls ces fichiers peuvent être un programme : les autres ne se lisent pas. */
const PEUT_ETRE_PROGRAMME = /(^|\/)[^./]+$|\.(so|dylib|dll|exe)$/i;

/** Un million d'octets, comme les magasins d'applications. */
export const mo = (n: number): string => (n >= 99.95e6 ? `${Math.round(n / 1e6)} Mo` : n >= 1e6 ? `${(n / 1e6).toFixed(1).replace('.', ',')} Mo` : n >= 1000 ? `${Math.round(n / 1000)} Ko` : `${n} octets`);

function plateformeDe(a: ApplicationLue, programmes: Programme[]): PlateformePoids {
  if (a.forme === 'apk' || a.forme === 'aab') return 'android';
  const apple = programmes.find((p) => p.plateforme)?.plateforme;
  if (apple) return apple === 'macos' ? 'macos' : 'ios';
  if (a.forme === 'ipa') return 'ios';
  if (a.forme === 'app') return a.entrees.some((e) => e.chemin.startsWith('Contents/')) ? 'macos' : 'ios';
  if (programmes.some((p) => p.genre === 'pe')) return 'windows';
  return a.entrees.some((e) => /(^|\/)index\.html$/i.test(e.chemin)) ? 'web' : 'autre';
}

/** La version écrite dans un Info.plist en texte ; un fichier binaire ne la donne pas. */
function versionDe(entrees: EntreePoids[]): string | undefined {
  const info = entrees.find((e) => /(^|\.app\/)(Contents\/)?Info\.plist$/.test(e.chemin) && e.taille < 1024 * 1024);
  return info && /CFBundleShortVersionString<\/key>\s*<string>([^<]{1,40})</.exec(info.lire(0, info.taille).toString('utf8'))?.[1];
}

export function peser(a: ApplicationLue): RapportPoids {
  const morceaux = Object.fromEntries(Object.keys(MORCEAUX).map((m) => [m, 0])) as Record<Morceau, number>;
  const avis: AvisPoids[] = [];
  const programmes = new Map<EntreePoids, Programme>();
  for (const e of a.entrees) if (PEUT_ETRE_PROGRAMME.test(e.chemin)) { const p = programme(e); if (p) programmes.set(e, p); }
  const archive = a.forme !== 'app' && a.forme !== 'dossier';

  let fichiersDeDebogage = 0;
  for (const e of a.entrees) {
    // Une archive se compte comme elle se télécharge, un dossier comme il s'installe.
    const poids = archive ? e.serre : e.taille;
    const morceau: Morceau = DEBOGAGE.test(e.chemin) ? 'debogage' : extensionDe(e.chemin) ? 'extensions' : BIBLIOTHEQUE.test(e.chemin) ? 'bibliotheques' : programmes.has(e) || CODE.test(e.chemin) ? 'code' : POLICE.test(e.chemin) ? 'polices' : IMAGE.test(e.chemin) ? 'images' : MEDIA.test(e.chemin) ? 'medias' : 'autres';
    morceaux[morceau] += poids;
    if (morceau === 'debogage') fichiersDeDebogage += e.taille;
  }

  // Ce qui ne sert qu'au débogage : des fichiers, ou des tables dans les programmes (au-delà d'une part normale).
  let tables = 0;
  for (const [e, p] of programmes) if (p.debogage > 1e6 && p.debogage > e.taille * 0.05) tables += p.debogage;
  if (fichiersDeDebogage > 100_000 || tables) avis.push({
    code: 'debogage', octets: fichiersDeDebogage + tables,
    message: `${mo(fichiersDeDebogage + tables)} ne servent qu'au débogage${tables ? ' (les noms des fonctions, dans le programme)' : ''}.`,
    conseil: 'Retirez-les de la version publiée, et gardez-les à part : ils servent à lire les erreurs.',
  });

  // Le même contenu deux fois : seulement entre fichiers de même taille, pour ne pas tout relire.
  const parTaille = new Map<number, EntreePoids[]>();
  for (const e of a.entrees) if (e.taille > 100_000) parTaille.set(e.taille, [...(parTaille.get(e.taille) ?? []), e]);
  for (const meme of parTaille.values()) {
    if (meme.length < 2) continue;
    const parContenu = new Map<string, EntreePoids[]>();
    for (const e of meme) { const k = e.empreinte(); parContenu.set(k, [...(parContenu.get(k) ?? []), e]); }
    for (const l of parContenu.values()) if (l.length > 1) avis.push({
      code: 'doublon', octets: l[0]!.taille * (l.length - 1),
      message: `Le même fichier est là ${l.length} fois (${mo(l[0]!.taille)}) : ${l.slice(0, 3).map((e) => `« ${e.chemin} »`).join(', ')}${l.length > 3 ? '…' : ''}.`,
      conseil: 'Gardez un seul exemplaire, sauf si chaque partie doit avoir le sien (une extension ne lit pas les fichiers de son application).',
    });
  }

  // Une extension presque aussi grosse que l'application porte sans doute une copie de son code.
  const poidsDuCode = (dans: (chemin: string) => boolean) => [...programmes.keys()].filter((e) => dans(e.chemin)).reduce((n, e) => n + e.taille, 0);
  const principal = poidsDuCode((c) => !extensionDe(c) && !BIBLIOTHEQUE.test(c));
  const extensions = [...new Set(a.entrees.map((e) => extensionDe(e.chemin)).filter((x): x is string => x !== undefined))].sort();
  for (const nom of extensions) {
    const sien = poidsDuCode((c) => extensionDe(c) === nom);
    if (sien > 2e6 && sien > principal / 4) avis.push({ code: 'extension-lourde', octets: sien, message: `L'extension « ${nom} » pèse ${mo(sien)} de code, pour ${mo(principal)} dans l'application.`, conseil: 'Elle a sans doute reçu une copie du code de l\'application : ne lui donnez que ce qu\'elle emploie.' });
  }

  const plateforme = plateformeDe(a, [...programmes.values()]);
  if (plateforme === 'android') {
    // La marque n'est que dans certains fichiers de code : R8 dans l'un d'eux suffit.
    const dex = a.entrees.filter((e) => /\.dex$/.test(e.chemin));
    const outils = dex.map((e) => outilAndroid(e));
    if (outils.includes('d8') && !outils.includes('r8')) { const octets = dex.reduce((n, e) => n + e.serre, 0); avis.push({ code: 'code-non-trie', octets, message: `Le code inutile n'a pas été retiré (${mo(octets)} de code).`, conseil: 'Construisez la version publiée avec R8 (« isMinifyEnabled = true »), puis réessayez toute l\'application.' }); }
  }
  const architectures = plateforme === 'android' ? [...new Set(a.entrees.map((e) => /(?:^|\/)lib\/([^/]+)\//.exec(e.chemin)?.[1]).filter((x): x is string => x !== undefined))].sort()
    : [...new Set([...programmes].filter(([e]) => !extensionDe(e.chemin)).flatMap(([, p]) => p.architectures))].sort();
  return {
    format: 1, application: a.nom, version: versionDe(a.entrees), plateforme, forme: a.forme, architectures, extensions, total: a.total,
    installe: a.entrees.reduce((n, e) => n + e.taille, 0), morceaux,
    plusGros: [...a.entrees].sort((x, y) => y.taille - x.taille).slice(0, 5).map((e) => ({ chemin: e.chemin, octets: e.taille })),
    avis: avis.sort((x, y) => y.octets - x.octets),
  };
}

// ─── Comparer ───

export interface ReglagePlateforme { avertir?: number; bloquer?: number; maximum?: number }
export interface Comparaison { avant: RapportPoids; ecart: number; pourcent: number; morceaux: { morceau: Morceau; ecart: number }[] }

/** Ce qui empêche de comparer deux rapports, en clair ; rien s'ils se comparent. */
export function pourquoiPasComparable(avant: RapportPoids, apres: RapportPoids): string | undefined {
  if (avant.plateforme !== apres.plateforme) return `la référence est pour ${avant.plateforme}, celle-ci pour ${apres.plateforme}`;
  if (avant.forme !== apres.forme) return `la référence est un .${avant.forme}, celle-ci un .${apres.forme}`;
  if (avant.architectures.join() !== apres.architectures.join()) return `les processeurs visés ne sont pas les mêmes (${avant.architectures.join(', ') || 'aucun'} ; ${apres.architectures.join(', ') || 'aucun'})`;
  if (avant.extensions.join() !== apres.extensions.join()) return `les extensions ne sont pas les mêmes (${avant.extensions.join(', ') || 'aucune'} ; ${apres.extensions.join(', ') || 'aucune'})`;
  return undefined;
}

export function comparer(avant: RapportPoids, apres: RapportPoids): Comparaison {
  const ecart = apres.total - avant.total;
  return { avant, ecart, pourcent: avant.total ? (ecart / avant.total) * 100 : 0, morceaux: (Object.keys(MORCEAUX) as Morceau[]).map((morceau) => ({ morceau, ecart: apres.morceaux[morceau] - avant.morceaux[morceau] })).filter((x) => Math.abs(x.ecart) >= 100_000).sort((x, y) => Math.abs(y.ecart) - Math.abs(x.ecart)) };
}

/** « 80 Mo », « 80Mo », « 1,5 Go », « 900 Ko » : en octets. */
export function lireTaille(texte: string): number | undefined {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(Ko|Mo|Go)\s*$/i.exec(texte);
  return m ? Math.round(Number(m[1]!.replace(',', '.')) * { ko: 1e3, mo: 1e6, go: 1e9 }[m[2]!.toLowerCase() as 'ko' | 'mo' | 'go']) : undefined;
}

const PLATEFORMES: readonly PlateformePoids[] = ['macos', 'ios', 'android', 'windows', 'web'];
/** Le budget du projet : `{ "android": { "avertir": 10, "bloquer": 25, "maximum": "30 Mo" } }`. */
export function lireBudget(texte: string): Partial<Record<PlateformePoids, ReglagePlateforme>> {
  let lu: unknown;
  try { lu = JSON.parse(texte); } catch { throw new ErreurPoids('Le budget n\'est pas du JSON valide.'); }
  if (typeof lu !== 'object' || lu === null || Array.isArray(lu)) throw new ErreurPoids('Le budget est une fiche : une ligne par plateforme.');
  const budget: Partial<Record<PlateformePoids, ReglagePlateforme>> = {};
  for (const [nom, v] of Object.entries(lu)) {
    if (!PLATEFORMES.includes(nom as PlateformePoids)) throw new ErreurPoids(`Le budget parle de « ${nom} » : les plateformes sont ${PLATEFORMES.join(', ')}.`);
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new ErreurPoids(`Le budget de « ${nom} » est une fiche : avertir, bloquer, maximum.`);
    const r: ReglagePlateforme = {};
    for (const [cle, valeur] of Object.entries(v)) {
      if (cle === 'maximum') { const n = typeof valeur === 'string' ? lireTaille(valeur) : undefined; if (!n) throw new ErreurPoids(`« maximum » de « ${nom} » s'écrit "80 Mo".`); r.maximum = n; }
      else if (cle === 'avertir' || cle === 'bloquer') { if (typeof valeur !== 'number' || !Number.isFinite(valeur) || valeur <= 0) throw new ErreurPoids(`« ${cle} » de « ${nom} » est un pourcentage : 10 veut dire + 10 %.`); r[cle] = valeur; }
      else throw new ErreurPoids(`Le budget de « ${nom} » ne connaît pas « ${cle} » : avertir, bloquer, maximum.`);
    }
    if (r.avertir !== undefined && r.bloquer !== undefined && r.bloquer < r.avertir) throw new ErreurPoids(`Le budget de « ${nom} » bloque avant d'avertir.`);
    budget[nom as PlateformePoids] = r;
  }
  return budget;
}

export interface Verdict { bloque: string[]; avertit: string[]; note?: string; comparaison?: Comparaison }
/** Sans réglage : avertir à + 10 % et + 1 Mo, ne jamais bloquer. */
export function juger(rapport: RapportPoids, avant: RapportPoids | undefined, reglage: ReglagePlateforme = {}): Verdict {
  const v: Verdict = { bloque: [], avertit: [] };
  if (reglage.maximum !== undefined && rapport.total > reglage.maximum) v.bloque.push(`L'application pèse ${mo(rapport.total)}, pour ${mo(reglage.maximum)} au plus.`);
  if (!avant) return v;
  const raison = pourquoiPasComparable(avant, rapport);
  if (raison) { v.note = `Pas de comparaison : ${raison}.`; return v; }
  v.comparaison = comparer(avant, rapport);
  const { ecart, pourcent } = v.comparaison;
  if (ecart < 1e6) return v;
  const dit = `L'application a pris ${mo(ecart)} (+ ${pourcent.toFixed(1).replace('.', ',')} %) depuis la référence.`;
  if (reglage.bloquer !== undefined && pourcent >= reglage.bloquer) v.bloque.push(dit);
  else if (pourcent >= (reglage.avertir ?? 10)) v.avertit.push(dit);
  return v;
}

/** Un rapport écrit par cette commande, ou une erreur claire. */
export function lireRapport(texte: string): RapportPoids {
  let r: Partial<RapportPoids>;
  try { r = JSON.parse(texte) as Partial<RapportPoids>; } catch { throw new ErreurPoids('La référence n\'est pas du JSON valide.'); }
  const bon = r && r.format === 1 && typeof r.total === 'number' && typeof r.plateforme === 'string' && typeof r.forme === 'string' && Array.isArray(r.architectures) && Array.isArray(r.extensions) && typeof r.morceaux === 'object' && r.morceaux !== null && Object.keys(MORCEAUX).every((m) => typeof (r.morceaux as Record<string, unknown>)[m] === 'number');
  if (!bon) throw new ErreurPoids('La référence n\'est pas un rapport de « humalis peser » (écrit avec --json).');
  return r as RapportPoids;
}

export function enTexte(r: RapportPoids, v: Verdict): string {
  const l: string[] = [];
  const archive = r.forme !== 'app' && r.forme !== 'dossier';
  l.push(`${r.application}${r.version ? ` ${r.version}` : ''} (${r.plateforme}${r.architectures.length ? `, ${r.architectures.join(' et ')}` : ''}) : ${mo(r.total)}${archive && r.forme !== 'exe' ? `, ${mo(r.installe)} une fois installée` : ''}`, '');
  for (const m of (Object.keys(MORCEAUX) as Morceau[]).filter((x) => r.morceaux[x] > 0).sort((x, y) => r.morceaux[y] - r.morceaux[x])) {
    const part = r.total ? (r.morceaux[m] / r.total) * 100 : 0;
    l.push(`  ${MORCEAUX[m].padEnd(32)} ${mo(r.morceaux[m]).padStart(11)}  ${part < 1 ? '< 1' : Math.round(part)} %`);
  }
  if (v.comparaison) {
    const { ecart, pourcent, morceaux } = v.comparaison;
    const signe = (n: number) => `${n < 0 ? '−' : '+'} ${mo(Math.abs(n))}`;
    l.push('', Math.abs(ecart) < 1000 ? 'Même poids que la référence.' : `Depuis la référence : ${signe(ecart)} (${ecart < 0 ? '−' : '+'} ${Math.abs(pourcent).toFixed(1).replace('.', ',')} %)`);
    for (const x of morceaux.slice(0, 4)) l.push(`  ${MORCEAUX[x.morceau]} : ${signe(x.ecart)}`);
  }
  if (v.note) l.push('', v.note);
  for (const a of r.avis) l.push('', `À regarder : ${a.message}`, `  ${a.conseil}`);
  for (const a of v.avertit) l.push('', `Attention : ${a}`);
  for (const b of v.bloque) l.push('', `Bloqué : ${b}`);
  return l.join('\n');
}
