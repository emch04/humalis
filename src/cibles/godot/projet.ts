/**
 * La cible Godot (plan 2026-12-06-cibles-moteurs) : un projet Godot 4.6 natif, écrit en texte comme Godot l'écrit
 * lui-même (project.godot, une scène .tscn, des scripts GDScript), qui s'ouvre dans l'éditeur de Godot, s'y retouche
 * et s'y lance. Le compilateur ne dépend pas de Godot : il écrit des fichiers.
 *
 * Étape G1 : le squelette. La scène principale (`principale.tscn`) a une racine `Node2D` ou `Node3D` qui porte le
 * script racine `jeu.gd` ; le projet règle 60 pas par seconde (« a chaque image ») et fixe le moteur physique à Jolt,
 * le même que celui du moteur de Humalis. Les formes, les caméras et « a chaque image » viennent aux étapes suivantes
 * (G3, G4…) : en attendant, chacune est signalée avec sa ligne, jamais perdue en silence.
 *
 * La cible est réservée aux jeux : un fichier sans scène est refusé, et renvoyé vers les cibles des applications.
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application, Ecran, NoeudVue } from '../../ri/types.js';
import { scenesDe, type SceneRI } from '../../ri/jeux.js';
import { mediasLocaux, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import { contenuBinaire } from '../binaire.js';
import { EXECUTION_GD } from './execution.js';
import { JEUX2D_GD } from './jeux2d-execution.js';
import { genererJeu2d, type Jeu2dGodot } from './jeux2d.js';

/** Le fichier qui dit qu'un dossier a été produit par Humalis pour Godot (une nouvelle compilation peut l'écraser). */
export const MARQUE_GODOT = '.humalis-godot';

import { VERSION_GODOT } from './version.js';

export { VERSION_GODOT };

export interface OptionsGodot {
  /** Le nom du projet (celui du fichier Humalis, sans « .humalis »). */
  nom: string;
  /** Le fichier Humalis, tel qu'on le cite dans les fichiers produits. */
  source: string;
  /** Les images et les sons lus par la commande (leur contenu en base 64) : recopiés dans le projet. */
  medias?: Map<string, InfoMedia>;
}

/** Toutes les scènes du fichier, dans l'ordre des pages. */
function scenesDuFichier(application: Application): SceneRI[] {
  return application.ecrans.flatMap((ecran) => scenesDe(ecran.vue));
}

/** Ce qui empêche de produire un projet Godot : ici, l'absence de scène (la cible est réservée aux jeux). */
export function verifierPourGodot(application: Application): Diagnostic[] {
  if (scenesDuFichier(application).length > 0) return [];
  const autres = 'Pour une application, compilez avec --cible web, --cible apple, --cible android ou --cible windows.';
  if (application.ecrans.length === 0 && application.programme) {
    return [{ gravite: 'erreur', ligne: application.programme.ligne, message: `la cible godot produit un jeu pour Godot ${VERSION_GODOT}, et ce fichier n'a qu'un bloc « programme : », sans scène. Pour un programme en ligne de commande, compilez avec --cible programme ou --cible programme --natif. ${autres}` }];
  }
  const ligne = application.ecrans[0]?.ligne ?? 1;
  return [{ gravite: 'erreur', ligne, message: `la cible godot produit un jeu pour Godot ${VERSION_GODOT}, et ce fichier n'a aucune scène (« scene "…" de 800 par 600 avec description "…" : » dans une page). ${autres}` }];
}

/** Le nom d'un nœud Godot : sans les caractères qu'il refuse (. : @ / " %), avec une majuscule. */
function nomDeNoeud(nom: string): string {
  const propre = nom.replace(/[.:@/"%\s]+/g, ' ').trim().replace(/ (\p{L})/gu, (_, l: string) => l.toUpperCase()).replace(/ /g, '');
  return propre === '' ? 'Scene' : propre[0]!.toUpperCase() + propre.slice(1);
}

/** Une chaîne entre guillemets, comme Godot l'écrit dans ses fichiers de texte. */
function chaineGodot(texte: string): string {
  return '"' + texte.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
}

/** Un nombre de couleur comme Godot l'écrit (six chiffres significatifs au plus). */
function composante(valeur: number): string {
  return String(Number((valeur / 255).toPrecision(6)));
}

/** « fond "#101820" » écrit en toutes lettres : la couleur d'effacement de Godot ; rien pour un fond calculé. */
function couleurDeFond(scene: SceneRI): string | undefined {
  const fond = scene.fond;
  if (fond?.type !== 'texte' || fond.parties.length !== 1 || !('texte' in fond.parties[0]!)) return undefined;
  const texte = (fond.parties[0] as { texte: string }).texte.trim();
  const court = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(texte);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(texte);
  const hexa = long ? [long[1]!, long[2]!, long[3]!] : court ? [court[1]! + court[1]!, court[2]! + court[2]!, court[3]! + court[3]!] : undefined;
  if (!hexa) return undefined;
  return `Color(${hexa.map((h) => composante(parseInt(h, 16))).join(', ')}, 1)`;
}

/** Le texte d'une description écrite en toutes lettres (sinon le nom de la scène). */
function texteSimple(scene: SceneRI): string {
  const d = scene.description;
  if (d.type === 'texte' && d.parties.every((p) => 'texte' in p)) return d.parties.map((p) => (p as { texte: string }).texte).join('');
  return scene.nom;
}

/** Le nom qu'on lit dans un message pour une forme de la scène. */
function nomDeForme(noeud: NoeudVue): string {
  if (noeud.type === 'forme') {
    const genre = (noeud as { genre: string }).genre;
    return genre === 'vue' ? 'camera' : genre;
  }
  if (noeud.type === 'repetition') return 'pour chaque';
  if (noeud.type === 'condition') return 'si';
  return noeud.type;
}

function projetGodot(application: Application, options: OptionsGodot, scene: SceneRI, titre?: string): string {
  const lignes = [
    `; Produit par Humalis depuis « ${options.source} » : un projet Godot ${VERSION_GODOT} (voir LISEZMOI.md).`,
    '; Ce fichier se règle aussi dans l\'éditeur de Godot (Projet > Paramètres du projet).',
    '',
    'config_version=5',
    '',
    '[application]',
    '',
    `config/name=${chaineGodot(application.site?.nom ?? titre ?? options.nom)}`,
    `config/description=${chaineGodot(texteSimple(scene))}`,
    'run/main_scene="res://principale.tscn"',
    `config/features=PackedStringArray("${VERSION_GODOT}", "Forward Plus")`,
    '',
    '[display]',
    '',
    `window/size/viewport_width=${Math.round(scene.largeur)}`,
    `window/size/viewport_height=${Math.round(scene.hauteur)}`,
    ...(scene.troisD ? [] : ['window/stretch/mode="canvas_items"']),
    '',
    '[physics]',
    '',
    '; « a chaque image » passe 60 fois par seconde, comme dans le moteur de Humalis.',
    'common/physics_ticks_per_second=60',
    '; Écrit explicitement, pour ne pas dépendre de la valeur par défaut : la même physique que le moteur de Humalis.',
    '3d/physics_engine="Jolt Physics"',
    ...(scene.troisD ? [] : [
      '',
      '[input_devices]',
      '',
      '; Le doigt et la souris sont lus chacun pour soi (un doigt posé ne compte pas deux fois).',
      'pointing/emulate_mouse_from_touch=false',
    ]),
  ];
  const fond = couleurDeFond(scene);
  if (fond) lignes.push('', '[rendering]', '', `environment/defaults/default_clear_color=${fond}`);
  return lignes.join('\n') + '\n';
}

function sceneTscn(scene: SceneRI, noeuds: string[] = []): string {
  return [
    '[gd_scene load_steps=2 format=3]',
    '',
    '[ext_resource type="Script" path="res://jeu.gd" id="1_jeu"]',
    '',
    `[node name="${nomDeNoeud(scene.nom)}" type="${scene.troisD ? 'Node3D' : 'Node2D'}"]`,
    'script = ExtResource("1_jeu")',
    ...(scene.troisD ? [] : ['', '[node name="Formes" type="Node2D" parent="."]']),
    ...noeuds.flatMap((n) => ['', n]),
    '',
  ].join('\n');
}

function scriptRacine(options: OptionsGodot, scene: SceneRI): string {
  return [
    `extends ${scene.troisD ? 'Node3D' : 'Node2D'}`,
    `## Produit par Humalis depuis « ${options.source} » : le script racine de la scène « ${scene.nom} ».`,
    '## Il garde l\'état du jeu et joue « a chaque image » 60 fois par seconde dans _physics_process.',
    '',
    '',
    'func _ready() -> void:',
    '\tEngine.physics_ticks_per_second = 60',
    '',
  ].join('\n');
}

function lisezmoi(options: OptionsGodot, scene: SceneRI, jeu2d?: Jeu2dGodot): string {
  return `# ${options.nom} — projet Godot

Produit par Humalis depuis \`${options.source}\` (\`humalis compile ${options.source} --cible godot --sortie …\`).

## Ouvrir et lancer

Il faut **Godot ${VERSION_GODOT}** ou plus récent (gratuit, licence MIT : godotengine.org).

- Dans l'éditeur : « Importer », puis choisir \`project.godot\`. La scène principale est \`principale.tscn\`.
- En ligne de commande, depuis ce dossier : \`godot --path .\` (ou \`godot --headless --path . --quit-after 60\` pour
  vérifier qu'il s'ouvre sans erreur, sans fenêtre).

## Ce qu'il contient

- \`project.godot\` : le réglage du projet. La physique est réglée explicitement sur **Jolt**, le même moteur physique
  que celui de Humalis, et « a chaque image » passe 60 fois par seconde.
- \`principale.tscn\` : la scène « ${scene.nom} » (${scene.troisD ? 'en 3D' : 'en 2D'}, ${Math.round(scene.largeur)} par ${Math.round(scene.hauteur)}), en texte.
- \`jeu.gd\` : le script racine, en GDScript ; il garde l'état du jeu.${jeu2d ? `
  Les variables de la page sont ses variables ; « a chaque image » passe dans \`_physics_process\`, puis la scène est
  redessinée : \`_formes\` rend ses formes, et le nœud \`Formes\` est accordé avec elles (une forme, un nœud de Godot :
  rectangle et cercle en \`Polygon2D\`, ligne en \`Line2D\`, texte en \`Label\`, image et animation en \`Sprite2D\`,
  caméra en \`Camera2D\`, tuiles en \`TileMapLayer\`, particules en \`GPUParticles2D\`). Les formes écrites en toutes
  lettres sont déjà dans \`principale.tscn\` : elles se déplacent dans l'éditeur, et le jeu les laisse où elles sont.
- \`humalis.gd\` et \`humalis_jeux.gd\` : le moteur de Humalis en GDScript (les valeurs, le texte, les collisions, le
  clavier, les manettes, le doigt, les sons). Ils suivent les mêmes règles que les autres cibles.
- \`images/\` et \`sons/\` : les fichiers du jeu, importés par Godot à la première ouverture. Sans l'éditeur,
  \`godot --headless --path . --import\` les importe.` : ''}

Ces fichiers se modifient dans l'éditeur de Godot. Une nouvelle compilation les remplace : gardez vos retouches dans
d'autres scènes et d'autres scripts, ou ne recompilez plus.

## Ce qui n'est pas encore traduit

La cible Godot avance par étapes : ${jeu2d ? 'les jeux 2D sont traduits ; la 3D, la physique, l\'interface par-dessus la scène, le multijoueur et les exportations viennent ensuite' : 'les formes, les caméras, « a chaque image », les touches, la physique, le son et le rendu réaliste viennent ensuite'}. La compilation dit, avec leur ligne, les lignes du jeu qui ne sont pas encore
traduites.
`;
}

/** Les formes et les gestionnaires que le squelette ne traduit pas encore : un avertissement chacun, avec sa ligne. */
function pasEncoreTraduit(application: Application, scenes: SceneRI[]): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const [premiere, ...autres] = scenes;
  for (const noeud of premiere!.corps) {
    const ligne = (noeud as { ligne?: number }).ligne ?? premiere!.ligne;
    diagnostics.push({ gravite: 'avertissement', ligne, message: `« ${nomDeForme(noeud)} » n'est pas encore traduit pour Godot (les formes, les caméras et « a chaque image » viennent aux étapes suivantes de la cible) : le projet s'ouvre sans cette ligne.` });
  }
  for (const scene of autres) {
    diagnostics.push({ gravite: 'avertissement', ligne: scene.ligne, message: `la scène « ${scene.nom} » n'est pas encore traduite pour Godot : le projet ne contient que la première scène du fichier (« ${premiere!.nom} »).` });
  }
  for (const ecran of application.ecrans) {
    for (const g of ecran.gestionnaires) {
      diagnostics.push({ gravite: 'avertissement', ligne: g.ligne, message: `« ${g.declencheur === 'image' ? 'a chaque image' : 'quand …'} » n'est pas encore traduit pour Godot : le projet s'ouvre sans ce bloc.` });
    }
  }
  return diagnostics;
}

/** Le projet Godot complet : ses fichiers (chemin → contenu) et ce que la compilation doit dire. */
export function genererProjetGodot(application: Application, options: OptionsGodot): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const refus = verifierPourGodot(application);
  if (refus.length > 0) return { fichiers: new Map(), diagnostics: refus };
  const scenes = scenesDuFichier(application);
  const scene = scenes[0]!;
  const fichiers = new Map<string, string>([
    [MARQUE_GODOT, `Ce dossier a été produit par Humalis (cible godot) depuis « ${options.source} » : une nouvelle compilation le remplace.\n`],
    ['.gitignore', '# Le cache de Godot, recréé à chaque ouverture.\n.godot/\n'],
  ]);
  if (scene.troisD) {
    fichiers.set('project.godot', projetGodot(application, options, scene));
    fichiers.set('principale.tscn', sceneTscn(scene));
    fichiers.set('jeu.gd', scriptRacine(options, scene));
    fichiers.set('LISEZMOI.md', lisezmoi(options, scene));
    return { fichiers, diagnostics: pasEncoreTraduit(application, scenes) };
  }
  // Étape G3 : les jeux 2D.
  const ecran = application.ecrans.find((e) => scenesDe(e.vue).includes(scene)) as Ecran;
  const jeu = genererJeu2d(application, ecran, scene, options.source);
  fichiers.set('project.godot', projetGodot(application, options, scene, jeu.titre));
  fichiers.set('principale.tscn', sceneTscn(scene, jeu.noeuds));
  fichiers.set('jeu.gd', jeu.jeu);
  fichiers.set('humalis.gd', EXECUTION_GD);
  fichiers.set('humalis_jeux.gd', JEUX2D_GD);
  if (jeu.cartes) fichiers.set('cartes.gd', jeu.cartes);
  fichiers.set('LISEZMOI.md', lisezmoi(options, scene, jeu));
  const diagnostics = [...jeu.diagnostics];
  for (const media of mediasLocaux(application)) {
    if (media.genre !== 'image' && media.genre !== 'audio') continue;
    const dossier = media.genre === 'image' ? 'images' : 'sons';
    const contenu = options.medias?.get(media.chemin)?.contenu;
    if (contenu !== undefined) fichiers.set(`${dossier}/${nomDeLaCopie(media.chemin)}`, contenuBinaire(contenu));
  }
  return { fichiers, diagnostics };
}
