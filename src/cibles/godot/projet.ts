/**
 * La cible Godot (plan 2026-12-06-cibles-moteurs) : un projet Godot 4.6 natif, écrit en texte comme Godot l'écrit
 * lui-même (project.godot, une scène .tscn, des scripts GDScript), qui s'ouvre dans l'éditeur de Godot, s'y retouche
 * et s'y lance. Le compilateur ne dépend pas de Godot : il écrit des fichiers.
 *
 * La scène principale (`principale.tscn`) a une racine `Node2D` ou `Node3D` qui porte le script racine `jeu.gd` ; le
 * projet règle 60 pas par seconde (« a chaque image ») et fixe le moteur physique à Jolt, le même que celui du moteur de
 * Humalis (étape G1). Les jeux 2D (G3, jeux2d.ts) et 3D (G4, jeux3d.ts) y sont traduits ; ce qui vient aux étapes
 * suivantes est signalé avec sa ligne, jamais perdu en silence.
 *
 * La cible est réservée aux jeux : un fichier sans scène est refusé, et renvoyé vers les cibles des applications.
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application, Ecran } from '../../ri/types.js';
import { scenesDe, type SceneRI } from '../../ri/jeux.js';
import { mediasLocaux, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import { EXTENSION_RESSOURCE_ACTIVE, estExtensionAudioMedia, estExtensionImageMedia } from '../../ri/chemins-ressources.js';
import { contenuBinaire } from '../binaire.js';
import { EXECUTION_GD } from './execution.js';
import { JEUX2D_GD } from './jeux2d-execution.js';
import { JEUX3D_GD } from './jeux3d-execution.js';
import { PHYSIQUE_GD } from './physique.js';
import { TERRAIN_GD } from './terrain.js';
import { CHEMINS_GD } from './chemins.js';
import { SON3D_GD } from './son3d.js';
import { SEQUENCE_GD } from './sequence.js';
import { APERCU_GD, modelesDesMorceaux } from './decors.js';
import { lireHscene } from '../../ri/hscene.js';
import { genererJeu2d, type Jeu2dGodot } from './jeux2d.js';
import { INTERFACE_GD } from './interface-execution.js';
import { salonsGd, SERVEUR_PAR_DEFAUT } from './salons.js';
import { nomDeFichierExporte, presetsExport, scriptPublierGodot, scriptPublierGodotWindows } from './exporter.js';
import { fichiersJointsGodot } from './natifs.js';
import { iconesDuLogo, logoUtilisable, type IconesGodot } from './icones.js';
import { copieGltf, genererJeu3d, type Jeu3dGodot } from './jeux3d.js';
import { fichiersDuGltf, placementsDesTextures } from '../../ri/modeles.js';
import { BROUILLARD_GDSHADER, CIEL_GDSHADER, EAU_GDSHADER, ECLAIRAGE_GDSHADER, ECLAIRAGE_MELANGE_GDSHADER, eclairageInclus, sectionGlobales, type GlobalesShader } from './eclairage.js';

/** Le fichier qui dit qu'un dossier a été produit par Humalis pour Godot (une nouvelle compilation peut l'écraser). */
export const MARQUE_GODOT = '.humalis-godot';

import { chaineGd, commentaireGd } from './gdscript.js';
import { VERSION_GODOT } from './version.js';
import { refusAgentsAppareil } from '../commun/agents-appareil.js';
import { refusVisionPourGodot } from '../../analyse/vision.js';

export { VERSION_GODOT };

export interface OptionsGodot {
  /** Le nom du projet (celui du fichier Humalis, sans « .humalis »). */
  nom: string;
  /** Le fichier Humalis, tel qu'on le cite dans les fichiers produits. */
  source: string;
  /** Les images et les sons lus par la commande (leur contenu en base 64) : recopiés dans le projet. */
  medias?: Map<string, InfoMedia>;
  /**
   * Les modèles glTF et les ciels panoramiques, tels qu'ils sont écrits (en base 64) : Godot les importe lui-même. Les
   * fichiers qu'un .gltf nomme y sont aussi, par leur chemin depuis le dossier du jeu.
   */
  fichiers3d?: Map<string, string>;
  /** Le serveur des salons du multijoueur (--serveur), http://localhost:3000 sans lui. */
  serveur?: string;
  /** « --identifiant » : l'identifiant inversé du jeu pour les exportations (org.exemple.jeu). */
  identifiant?: string;
  /** « --equipe » : l'équipe Apple Developer, que l'exportation iOS demande. */
  equipe?: string;
  /**
   * Les voisins des fichiers joints pour Godot (« sur godot "./ocean.tscn" » qui nomme « res://natif/ocean.gd ») : leur
   * place dans le projet (natif/…) → leur contenu en base 64, lus par la commande à côté du fichier joint.
   */
  fichiersNatifs?: Map<string, string>;
  /** Le logo et l'image de partage du bloc « site », lus par la commande (base 64) : l'icône du jeu vient du logo. */
  images?: Map<string, string>;
}

/** Toutes les scènes du fichier, dans l'ordre des pages. */
function scenesDuFichier(application: Application): SceneRI[] {
  return application.ecrans.flatMap((ecran) => scenesDe(ecran.vue));
}

/** Ce qui empêche de produire un projet Godot : ici, l'absence de scène (la cible est réservée aux jeux). */
export function verifierPourGodot(application: Application): Diagnostic[] {
  const refusIa: Diagnostic[] = [...(application.iasAppareil ?? []).map((ia): Diagnostic => ({
    gravite: 'erreur',
    ligne: ia.ligne,
    message: `la cible godot ne prend pas encore en charge « ia "${ia.nom}" sur l'appareil ».`,
  })), ...refusAgentsAppareil(application, 'dans un jeu Godot'), ...refusVisionPourGodot(application)];
  if (scenesDuFichier(application).length > 0) return refusIa;
  const autres = 'Pour une application, compilez avec --cible web, --cible apple, --cible android ou --cible windows.';
  if (application.ecrans.length === 0 && application.programme) {
    return [...refusIa, { gravite: 'erreur', ligne: application.programme.ligne, message: `la cible godot produit un jeu pour Godot ${VERSION_GODOT}, et ce fichier n'a qu'un bloc « programme : », sans scène. Pour un programme en ligne de commande, compilez avec --cible programme ou --cible programme --natif. ${autres}` }];
  }
  const ligne = application.ecrans[0]?.ligne ?? 1;
  return [...refusIa, { gravite: 'erreur', ligne, message: `la cible godot produit un jeu pour Godot ${VERSION_GODOT}, et ce fichier n'a aucune scène (« scene "…" de 800 par 600 avec description "…" : » dans une page). ${autres}` }];
}

/**
 * L'icône du jeu (icon.svg) : un carré arrondi de la couleur du fond de la scène, une manette blanche dessus. Godot en
 * tire les icônes de chaque plateforme à l'exportation.
 */
function iconeDuJeu(scene: SceneRI): string {
  const fond = couleurDeFond(scene);
  const rvb = fond ? /Color\(([^,]+), ([^,]+), ([^,]+),/.exec(fond)!.slice(1, 4).map((c) => Math.round(Number(c) * 255)) : [29, 53, 87];
  const couleur = `#${rvb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect x="4" y="4" width="120" height="120" rx="26" fill="${couleur}" stroke="#ffffff" stroke-opacity="0.25" stroke-width="4"/>
  <rect x="24" y="46" width="80" height="40" rx="20" fill="#ffffff"/>
  <rect x="38" y="62" width="20" height="8" rx="2" fill="${couleur}"/>
  <rect x="44" y="56" width="8" height="20" rx="2" fill="${couleur}"/>
  <circle cx="80" cy="60" r="5" fill="${couleur}"/>
  <circle cx="90" cy="72" r="5" fill="${couleur}"/>
</svg>
`;
}

/**
 * Les icônes du jeu tirées du logo du bloc « site » : un PNG carré, lu par la commande. Un logo en ligne, ou qui n'est
 * pas un PNG carré, est dit en avertissement (avec la ligne du bloc), et le jeu garde l'icône neutre.
 */
function iconesDuJeu(application: Application, options: OptionsGodot, scene: SceneRI): { icones?: IconesGodot; diagnostics: Diagnostic[] } {
  const site = application.site;
  const logo = site?.logo;
  if (!site || !logo) return { diagnostics: [] };
  const avertir = (message: string) => ({ diagnostics: [{ gravite: 'avertissement' as const, ligne: site.ligne, message }] });
  if (/^[a-z][a-z0-9+.-]*:/i.test(logo)) return avertir(`le logo « ${logo} » n’est pas un fichier posé à côté du jeu : le jeu exporté garde l’icône neutre (une manette).`);
  const contenu = options.images?.get(logo);
  // Sans ses octets (un appel qui ne les donne pas), l'icône neutre ; la commande les donne toujours.
  if (contenu === undefined) return { diagnostics: [] };
  const image = /\.png$/i.test(logo) ? logoUtilisable(Buffer.from(contenu, 'base64')) : undefined;
  if (!image) return avertir(`le logo « ${logo} » ne peut pas servir d’icône au jeu, qui demande un PNG carré (1024 × 1024 de préférence) : le jeu exporté garde l’icône neutre (une manette).`);
  const fond = couleurDeFond(scene);
  const rvb = fond ? (/Color\(([^,]+), ([^,]+), ([^,]+),/.exec(fond)!.slice(1, 4).map((c) => Math.round(Number(c) * 255)) as [number, number, number]) : ([29, 53, 87] as [number, number, number]);
  return { icones: iconesDuLogo(image, rvb), diagnostics: [] };
}

/** Le nom d'un nœud Godot : sans les caractères qu'il refuse (. : @ / " % [ ] \ et contrôles), avec une majuscule. */
function nomDeNoeud(nom: string): string {
  const propre = nom.replace(/[.:@/"%[\]\\\x00-\x1f\x7f\u0085\u2028\u2029\s]+/g, ' ').trim().replace(/ (\p{L})/gu, (_, l: string) => l.toUpperCase()).replace(/ /g, '');
  return propre === '' ? 'Scene' : propre[0]!.toUpperCase() + propre.slice(1);
}

/** Une chaîne entre guillemets, comme Godot l'écrit dans ses fichiers de texte. */
function chaineGodot(texte: string): string {
  return chaineGd(texte);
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

function projetGodot(application: Application, options: OptionsGodot, scene: SceneRI, titre?: string, globales?: GlobalesShader, icone = 'res://icon.svg'): string {
  const lignes = [
    `; Produit par Humalis depuis « ${commentaireGd(options.source)} » : un projet Godot ${VERSION_GODOT} (voir LISEZMOI.md).`,
    '; Ce fichier se règle aussi dans l\'éditeur de Godot (Projet > Paramètres du projet).',
    '',
    'config_version=5',
    '',
    '[application]',
    '',
    `config/name=${chaineGodot(application.site?.nom ?? titre ?? options.nom)}`,
    `config/description=${chaineGodot(texteSimple(scene))}`,
    'run/main_scene="res://principale.tscn"',
    '; L\'icône du jeu (application Mac, Android, iOS, page web) : à remplacer par la vôtre, en gardant ce nom.',
    `config/icon=${chaineGodot(icone)}`,
    `config/features=PackedStringArray("${VERSION_GODOT}", "Forward Plus")`,
    '',
    '[display]',
    '',
    `window/size/viewport_width=${Math.round(scene.largeur)}`,
    `window/size/viewport_height=${Math.round(scene.hauteur)}`,
    '; La scène garde ses proportions quand la fenêtre change de taille ; les places du doigt restent celles de la scène.',
    'window/stretch/mode="canvas_items"',
    '',
    '[physics]',
    '',
    '; « a chaque image » passe 60 fois par seconde, comme dans le moteur de Humalis.',
    'common/physics_ticks_per_second=60',
    '; Écrit explicitement, pour ne pas dépendre de la valeur par défaut : la même physique que le moteur de Humalis.',
    '3d/physics_engine="Jolt Physics"',
    ...(scene.troisD && scene.physique ? [
      '; La gravité de la scène (le jeu la relit à chaque pas).',
      `3d/default_gravity=${'9.81'}`,
      '; L\'arrondi des formes de Jolt, comme dans le moteur de Humalis : un quart du plus petit côté d\'une boîte, au plus sa',
      '; marge (5 cm, 2 cm pour un plan).',
      'jolt_physics_3d/collisions/collision_margin_fraction=0.25',
    ] : []),
    ...(scene.troisD ? [] : [
      '',
      '[input_devices]',
      '',
      '; Le doigt et la souris sont lus chacun pour soi (un doigt posé ne compte pas deux fois).',
      'pointing/emulate_mouse_from_touch=false',
    ]),
  ];
  const fond = couleurDeFond(scene);
  const rendu: string[] = [];
  if (fond) rendu.push(`environment/defaults/default_clear_color=${fond}`);
  // Le rendu réaliste : le lissage temporel, comme le moteur de Humalis.
  if (scene.troisD && scene.realiste) rendu.push('anti_aliasing/quality/use_taa=true');
  // Les textures aussi au format des téléphones (ETC2, ASTC) : l'exportation Android, iOS et web mobile les demande.
  rendu.push('textures/vram_compression/import_etc2_astc=true');
  // Les ombres du soleil : 1 024 points par tranche, comme le moteur de Humalis (quatre tranches dans 2 048).
  if (scene.troisD) rendu.push('lights_and_shadows/directional_shadow/size=2048');
  if (rendu.length) lignes.push('', '[rendering]', '', ...rendu);
  // Les variables globales des nuanceurs de l'éclairage (étape G7).
  if (globales) lignes.push('', sectionGlobales(globales));
  return lignes.join('\n') + '\n';
}

function sceneTscn(scene: SceneRI, noeuds: string[] = [], ressources: string[] = [], externes: string[] = []): string {
  return [
    `[gd_scene load_steps=${2 + externes.length + ressources.length} format=3]`,
    '',
    '[ext_resource type="Script" path="res://jeu.gd" id="1_jeu"]',
    ...externes.flatMap((r) => ['', r]),
    ...ressources.flatMap((r) => ['', r]),
    '',
    `[node name="${nomDeNoeud(scene.nom)}" type="${scene.troisD ? 'Node3D' : 'Node2D'}"]`,
    'script = ExtResource("1_jeu")',
    '',
    `[node name="Formes" type="${scene.troisD ? 'Node3D' : 'Node2D'}" parent="."]`,
    ...noeuds.flatMap((n) => ['', n]),
    '',
  ].join('\n');
}

function lisezmoi(options: OptionsGodot, scene: SceneRI, jeu2d?: Jeu2dGodot, iconeDuLogo = false): string {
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
  ${scene.troisD
    ? `cube, sphère et plan en \`MeshInstance3D\` (de taille 1, agrandis par leur transformation) avec leur
  matière sur le nuanceur de l'éclairage du moteur, modèle glTF en scène du \`.glb\` importé (son \`AnimationPlayer\` joue l'animation demandée),
  modèles placés en nombre en \`MultiMeshInstance3D\`, lumière en \`OmniLight3D\` ; la caméra est la \`Camera3D\`
  « Camera », le soleil la \`DirectionalLight3D\` « Soleil », le fond, la lumière ambiante et le brouillard le
  \`WorldEnvironment\` « Environnement »). Ce qui est écrit en toutes lettres est déjà dans \`principale.tscn\` : on le
  voit et on le déplace dans l'éditeur, et le jeu le laisse où il est.`
    : `rectangle et cercle en \`Polygon2D\`, ligne en \`Line2D\`, texte en \`Label\`, image et animation en \`Sprite2D\`,
  caméra en \`Camera2D\`, tuiles en \`TileMapLayer\`, particules en \`GPUParticles2D\`). Les formes écrites en toutes
  lettres sont déjà dans \`principale.tscn\` : elles se déplacent dans l'éditeur, et le jeu les laisse où elles sont.`}
- \`humalis.gd\`${scene.troisD ? ', \`humalis_jeux.gd\` et \`humalis_jeux3d.gd\`' : ' et \`humalis_jeux.gd\`'} : le moteur de Humalis en GDScript (les valeurs, le texte, les collisions, le
  clavier, les manettes, le doigt, les sons${scene.troisD ? ', la caméra, les lumières' : ''}). Ils suivent les mêmes règles que les autres cibles.
${scene.troisD && scene.physique ? `- \`humalis_physique.gd\` : la physique de la scène, sur Jolt (le moteur physique de Godot et du moteur de Humalis) :
  les corps sont des nœuds du nœud « Physique » (\`RigidBody3D\`, \`StaticBody3D\`, \`VehicleBody3D\` et ses roues,
  \`CharacterBody3D\`) ; le véhicule reçoit le moteur, l'embrayage, la boîte et les pneus du véhicule de Jolt.
` : ''}${scene.troisD ? `- \`decors/\` : les décors et les morceaux (\`decor "village.hscene"\`, \`morceau "…"\`), une scène Godot par fichier
  .hscene posé ; elles s'ouvrent dans l'éditeur. Le jeu charge un décor au départ, un morceau quand la caméra entre dans
  son rayon (en arrière-plan), et le retire au-delà de 115 % de ce rayon. Le nœud « ApercuDecors » de \`principale.tscn\`
  (\`humalis_apercu.gd\`) les montre aussi dans l'éditeur, pour voir tout le niveau ; il se retire pendant le jeu.
- \`humalis_terrain.gd\`, \`terrains/\` : les terrains, faits des images d'altitudes converties à la compilation (\`.hterr\`) ;
  un terrain écrit dans la scène se construit aussi dans l'éditeur. \`humalis_chemins.gd\`, \`navigation/\` : les chemins, sur
  la carte navigable construite à la compilation (\`.hnav\`), montrée dans l'éditeur par la région « CarteNavigable » (le jeu la
  retire au départ : la navigation de Godot ne s'en sert pas). \`humalis_son3d.gd\` : le son 3d (la caméra écoute ; la baisse,
  le Doppler, l'étouffement derrière un mur et l'acoustique sont calculés par Humalis). Ces fichiers ne sont là que si
  le jeu en a besoin ; les préréglages d'exportation incluent les \`.hterr\` et les \`.hnav\`.
` : ''}${scene.troisD ? `- \`humalis_eclairage.gdshader\` (et son cœur \`humalis_eclairage.gdshaderinc\`, \`humalis_eclairage_melange.gdshader\` pour
  les matières transparentes) : l'éclairage du moteur de Humalis, la même lumière que sur le web (la lumière ambiante sur
  les métaux comprise) ; le soleil est la \`DirectionalLight3D\`, les lampes sont lues dans les variables globales des
  nuanceurs (Projet > Paramètres du projet > Variables globales des nuanceurs), réglées par le jeu. \`humalis_ciel.gdshader\` :
  le ciel physique et ses nuages ; \`humalis_brouillard.gdshader\` : le brouillard du moteur, posé après la scène.
` : ''}${jeu2d?.interface ? `- \`humalis_interface.gd\` : l'interface du jeu, dans le \`CanvasLayer\` « Interface » de \`principale.tscn\` (une case
  \`VBoxContainer\` par place de l'écran, et la page en haut à gauche, sur un fond clair translucide) : les éléments de la page autour de la scène et de
  « par-dessus la scene » y sont des nœuds \`Control\` (\`Label\`, \`Button\`, \`LineEdit\`, \`ProgressBar\`, la vue de dessus
  en \`SubViewport\`), accordés après chaque événement comme les formes. Un bouton appelle \`_clic\` de \`jeu.gd\` ; le survol de la souris
  \`_survol\`, une frappe dans un champ \`_saisie\` (et Entrée \`_fin_saisie\`).
` : ''}${jeu2d?.salons ? `- \`humalis_salons.gd\` : le multijoueur, branché sur les salons de votre serveur Humalis (\`--cible serveur\`) par
  \`WebSocketPeer\` ; l'adresse du serveur est en tête du fichier (\`--serveur\` à la compilation), et la variable
  d'environnement \`HUMALIS_SERVEUR\` la remplace dans une construction de débogage.
` : ''}- Les parties et les succès (\`sauvegarder … dans la partie\`, \`debloquer le succes\`) sont gardés dans \`user://sauvegardes\`,
  le dossier que Godot donne au projet. Un événement qui attend (une durée, un canal, la réponse du serveur) part en
  tâche (\`humalis.gd\`) : le jeu continue pendant ce temps.
- \`images/\`${scene.troisD ? ', \`modeles/\`' : ''} et \`sons/\` : les fichiers du jeu, importés par Godot à la première ouverture. Sans l'éditeur,
  \`godot --headless --path . --import\` les importe.` : ''}

Ces fichiers se modifient dans l'éditeur de Godot. Une nouvelle compilation les remplace : gardez vos retouches dans
d'autres scènes et d'autres scripts, ou ne recompilez plus.

## Exporter et publier

\`export_presets.cfg\` prépare un préréglage par plateforme (Projet > Exporter dans l'éditeur) : macOS (universel),
Windows, Linux, le web, Android et iOS. Il faut les **modèles d'exportation** de Godot ${VERSION_GODOT} ou plus récent
(Éditeur > Gérer les modèles d'exportation > Télécharger). En ligne de commande :

\`\`\`sh
sh publier.sh macos     # exports/macos/${nomDeFichierExporte(options.nom)}.zip
sh publier.sh web       # exports/web/index.html, à déposer chez un hébergeur
sh publier.sh play      # exports/play/${nomDeFichierExporte(options.nom)}.aab, l'AAB du Play Store (la construction Gradle)
sh publier.sh tout      # toutes les plateformes que cette machine sait faire (sans l'AAB)
\`\`\`

Sous Windows : \`.\\publier.ps1 windows\`. \`GODOT\` donne le chemin de Godot s'il n'est pas dans le PATH.

- **Le web** s'exporte sans fils d'exécution : le jeu se sert chez n'importe quel hébergeur, sans en-tête particulier
  (il faut seulement le servir, pas l'ouvrir comme un fichier).
- **macOS** : l'application est signée ad hoc ; \`HUMALIS_SIGNATURE="Developer ID Application: …"\` la signe avec votre
  certificat, et la clé d'App Store Connect (\`HUMALIS_ASC_CLE\`, \`HUMALIS_ASC_CLE_ID\`, \`HUMALIS_ASC_EMETTEUR\`) la
  notarise.
- **Android** : il faut le SDK Android et un JDK (Éditeur > Paramètres de l'éditeur > Exporter > Android). La version
  publiée est signée avec \`GODOT_ANDROID_KEYSTORE_RELEASE_PATH\`, \`…_USER\` et \`…_PASSWORD\` ; sans elles, l'APK de
  débogage est produit. **Le Play Store** demande un AAB : \`sh publier.sh play\` installe une fois le modèle de
  construction de Godot (\`android/build\`, ignoré par Git) et construit l'AAB avec Gradle, signé par votre clé d'envoi
  (les mêmes variables, refusé sans elles ; \`HUMALIS_DEBOGAGE=1\` pour un AAB de débogage). Aucune clé n'est écrite
  dans le projet.
- **L'icône** : ${iconeDuLogo ? 'tirée du logo du bloc « site » (\`icones/\`), dans les tailles de chaque plateforme' : 'icon.svg (une manette sur le fond de la scène) ; un bloc « site » avec un logo PNG carré la remplace, dans les tailles de chaque plateforme'}.
- **iOS** : sur un Mac avec Xcode, et le projet compilé avec \`--equipe\` (l'équipe Apple Developer).
- \`HUMALIS_VERSION=1.2.0\` donne la version du jeu, \`HUMALIS_NUMERO=12\` son numéro (Android).

## Ce qui n'est pas encore traduit

La cible Godot avance par étapes : ${jeu2d ? 'les jeux 2D et 3D, la physique, le son 3d, les terrains, les chemins, les décors, les zones, le rendu des scènes 3d (l\'éclairage du moteur de Humalis, le rendu réaliste, l\'eau, le vent), l\'interface, les parties, les succès et le multijoueur sont traduits, et le projet s\'exporte pour chaque plateforme de Godot' : 'les formes, les caméras, « a chaque image », les touches, la physique, le son et le rendu réaliste viennent ensuite'}. La compilation dit, avec leur ligne, les lignes du jeu qui ne sont pas encore
traduites.
`;
}

/**
 * Les fichiers 3d que la commande lit tels quels pour Godot (Godot les importe lui-même) : les modèles glTF des
 * formes, et les ciels panoramiques ; avec la ligne qui les nomme.
 */
export function fichiers3dDuJeu(application: Application): { fichier: string; ligne: number }[] {
  const trouves = new Map<string, number>();
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'forme' && ['modele', 'vehicule', 'modeles', 'ciel'].includes(o.genre as string) && typeof o.fichier === 'string' && !trouves.has(o.fichier)) trouves.set(o.fichier, ici);
    // Le modèle lointain d'un modèle (étape G7).
    if (o.type === 'forme' && typeof o.modeleLointain === 'string' && !trouves.has(o.modeleLointain)) trouves.set(o.modeleLointain, ici);
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const scene of scenesDuFichier(application).slice(0, 1)) voir(scene.corps, scene.ligne);
  return [...trouves].map(([fichier, ligne]) => ({ fichier, ligne }));
}

/**
 * Les modèles glTF que posent les décors et les morceaux (leurs .hscene convertis par la commande, dans les médias) :
 * la commande les lit tels qu'ils sont écrits, comme ceux des formes.
 */
export function fichiers3dDesMorceaux(medias: Map<string, InfoMedia> | undefined): string[] {
  const contenus = [];
  for (const [chemin, info] of medias ?? []) {
    if (info.genre !== 'morceau' || info.contenu === undefined) continue;
    try {
      contenus.push(lireHscene(Uint8Array.from(Buffer.from(info.contenu, 'base64')), chemin));
    } catch {
      // Un morceau illisible : la commande l'a déjà dit.
    }
  }
  return modelesDesMorceaux(contenus);
}

/** Les fichiers qu'un .gltf nomme (chemins depuis le dossier du jeu) ; aucun s'il ne se lit pas (la commande l'a dit). */
export function dependancesGltf(fichier: string, base64: string): string[] {
  try {
    return fichiersDuGltf(fichier, Uint8Array.from(Buffer.from(base64, 'base64')));
  } catch {
    return [];
  }
}

function estServeurClairDistant(adresse: string): boolean {
  try {
    const u = new URL(adresse);
    if (u.protocol !== 'http:') return false;
    const h = u.hostname.toLowerCase();
    return h !== 'localhost' && h !== '127.0.0.1' && h !== '[::1]' && h !== '::1';
  } catch {
    return /^http:\/\//i.test(adresse) && !/^http:\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(adresse);
  }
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
  // Étape G3 : les jeux 2D ; étape G4 : les jeux 3D, qui prolongent leur moteur.
  const ecran = application.ecrans.find((e) => scenesDe(e.vue).includes(scene)) as Ecran;
  const jeu: Jeu2dGodot & Partial<Omit<Jeu3dGodot, keyof Jeu2dGodot>> = scene.troisD ? genererJeu3d(application, ecran, scene, options.source, options.medias) : genererJeu2d(application, ecran, scene, options.source);
  // L'icône : tirée du logo du bloc « site » (un PNG carré), sinon l'icône neutre (icon.svg).
  const icone = iconesDuJeu(application, options, scene);
  fichiers.set('project.godot', projetGodot(application, options, scene, jeu.titre, jeu.globales, icone.icones?.projet));
  fichiers.set('principale.tscn', sceneTscn(scene, jeu.noeuds, jeu.ressources ?? [], jeu.externes ?? []));
  fichiers.set('jeu.gd', jeu.jeu);
  fichiers.set('humalis.gd', EXECUTION_GD);
  fichiers.set('humalis_jeux.gd', JEUX2D_GD);
  // Étape G8 : l'interface (la page et « par-dessus la scene ») et les salons du multijoueur.
  if (jeu.interface) fichiers.set('humalis_interface.gd', INTERFACE_GD);
  if (jeu.salons) fichiers.set('humalis_salons.gd', salonsGd(options.serveur ?? SERVEUR_PAR_DEFAUT));
  if (scene.troisD) {
    fichiers.set('humalis_jeux3d.gd', JEUX3D_GD);
    // Étape G7 : l'éclairage du moteur de Humalis (matières, ciel physique, brouillard).
    fichiers.set('humalis_eclairage.gdshaderinc', eclairageInclus(Boolean(jeu.gi)));
    fichiers.set('humalis_eclairage.gdshader', ECLAIRAGE_GDSHADER);
    fichiers.set('humalis_eclairage_melange.gdshader', ECLAIRAGE_MELANGE_GDSHADER);
    fichiers.set('humalis_ciel.gdshader', CIEL_GDSHADER);
    fichiers.set('humalis_brouillard.gdshader', BROUILLARD_GDSHADER);
  }
  if (scene.troisD && scene.physique) fichiers.set('humalis_physique.gd', PHYSIQUE_GD);
  // Étape G6 : les terrains, les chemins et le son 3d, seulement quand le jeu en a.
  const modules = new Set(jeu.modules ?? []);
  if (modules.has('terrain')) fichiers.set('humalis_terrain.gd', TERRAIN_GD);
  if (modules.has('chemins')) fichiers.set('humalis_chemins.gd', CHEMINS_GD);
  if (modules.has('son3d')) fichiers.set('humalis_son3d.gd', SON3D_GD);
  if (modules.has('apercu')) fichiers.set('humalis_apercu.gd', APERCU_GD);
  if (modules.has('eau')) fichiers.set('humalis_eau.gdshader', EAU_GDSHADER);
  if (modules.has('sequence')) fichiers.set('humalis_sequence.gd', SEQUENCE_GD);
  for (const { chemin, contenu } of jeu.fichiers ?? []) fichiers.set(chemin, contenu);
  // Les décors et les morceaux : une scène Godot par .hscene posé.
  for (const { chemin, texte } of jeu.scenes ?? []) fichiers.set(chemin, texte);
  // Les terrains (.hterr) et les cartes navigables (.hnav), convertis à la compilation : recopiés tels quels.
  for (const { media, vers } of jeu.copiesMedias ?? []) {
    const contenu = options.medias?.get(media)?.contenu;
    if (contenu !== undefined) fichiers.set(vers, contenuBinaire(contenu));
  }
  if (jeu.cartes) fichiers.set('cartes.gd', jeu.cartes);
  // Étape G9 : les préréglages d'exportation (bureau, web, Android, iOS) et les scripts qui publient.
  const titreDuJeu = application.site?.nom ?? jeu.titre ?? options.nom;
  fichiers.set('export_presets.cfg', presetsExport({ nom: options.nom, titre: titreDuJeu, ...(options.identifiant ? { identifiant: options.identifiant } : {}), ...(options.equipe ? { equipe: options.equipe } : {}), internet: Boolean(jeu.salons), ...(icone.icones ? { icones: icone.icones.presets } : {}) }));
  fichiers.set('publier.sh', scriptPublierGodot(options.nom));
  if (icone.icones) for (const [chemin, contenu] of icone.icones.fichiers) fichiers.set(chemin, contenuBinaire(contenu));
  else fichiers.set('icon.svg', iconeDuJeu(scene));
  fichiers.set('publier.ps1', scriptPublierGodotWindows(options.nom));
  fichiers.set('.gitignore', '# Le cache de Godot, recréé à chaque ouverture, les jeux exportés, le modèle de construction Android\n# (installé par « sh publier.sh play »), et les clés ou variables locales.\n.godot/\nexports/\nandroid/\noverride.cfg\n.env\n.env.*\n*.env\n*.pem\n*.key\n*.p8\n*.p12\n*.pfx\n*.keystore\n*.jks\n');
  fichiers.set('LISEZMOI.md', lisezmoi(options, scene, jeu, Boolean(icone.icones)));
  const diagnostics = [...jeu.diagnostics, ...icone.diagnostics];
  const adresseSalons = options.serveur ?? SERVEUR_PAR_DEFAUT;
  if (jeu.salons && estServeurClairDistant(adresseSalons)) {
    diagnostics.push({
      gravite: 'avertissement',
      ligne: scene.ligne,
      message: `la connexion au serveur « ${adresseSalons} » n'est pas chiffrée (http:// / ws://) : utilisez https:// pour publier le jeu.`,
    });
  }
  for (const autre of scenes.slice(1)) {
    if (!diagnostics.some((d) => d.ligne === autre.ligne && d.message.includes(autre.nom))) diagnostics.push({ gravite: 'avertissement', ligne: autre.ligne, message: `la scène « ${autre.nom} » n'est pas encore traduite pour Godot : le projet ne contient que la première scène du fichier (« ${scene.nom} »).` });
  }
  // Les modèles et les ciels, tels qu'ils sont écrits : Godot les importe à la première ouverture.
  const placements: Record<string, unknown> = {};
  for (const { fichier, vers } of jeu.copies ?? []) {
    if (EXTENSION_RESSOURCE_ACTIVE.test(fichier) || !/\.(glb|gltf|hdr|png|jpe?g)$/i.test(fichier)) {
      diagnostics.push({ gravite: 'erreur', ligne: scene.ligne, message: `le fichier 3D « ${fichier} » n'est ni un modèle glTF (.glb, .gltf) ni une image de ciel (.hdr, .png, .jpg).` });
      continue;
    }
    const contenu = options.fichiers3d?.get(fichier);
    if (contenu === undefined) continue;
    fichiers.set(vers, contenuBinaire(contenu));
    // Les textures placées des modèles (rotation, échelle, second jeu d'UV), que l'importation de Godot ne garde pas :
    // le moteur les relit pour donner à chaque matière le placement du moteur de Humalis (étape G7).
    if (/\.(glb|gltf)$/i.test(fichier)) {
      try {
        const lus = placementsDesTextures(fichier, Uint8Array.from(Buffer.from(contenu, 'base64')), (c) => {
          const autre = options.fichiers3d?.get(c);
          return autre === undefined ? undefined : Uint8Array.from(Buffer.from(autre, 'base64'));
        });
        if (Object.keys(lus).length) placements[`res://${vers}`] = lus;
      } catch {
        // Un modèle mal formé : Godot dira lui-même ce qui ne va pas à l'importation.
      }
    }
    // Un .gltf : ses tampons et ses images, à la même place relative (la commande les a lus et vérifiés).
    if (/\.gltf$/i.test(fichier)) {
      for (const dependance of dependancesGltf(fichier, contenu)) {
        if (EXTENSION_RESSOURCE_ACTIVE.test(dependance) || !/\.(bin|png|jpe?g|webp|ktx2)$/i.test(dependance)) {
          diagnostics.push({ gravite: 'erreur', ligne: scene.ligne, message: `le fichier « ${dependance} » nommé par « ${fichier} » n'est ni un tampon .bin ni une image supportée.` });
          continue;
        }
        const lu = options.fichiers3d?.get(dependance);
        const place = copieGltf(dependance);
        if (lu !== undefined && place !== undefined) fichiers.set(place, contenuBinaire(lu));
      }
    }
  }
  if (Object.keys(placements).length) fichiers.set('modeles/placements.json', `${JSON.stringify(placements, null, 1)}\n`);
  for (const media of mediasLocaux(application)) {
    if (media.genre !== 'image' && media.genre !== 'audio') continue;
    const valide = media.genre === 'image' ? estExtensionImageMedia(media.chemin) : estExtensionAudioMedia(media.chemin);
    if (EXTENSION_RESSOURCE_ACTIVE.test(media.chemin) || !valide) {
      const attendu = media.genre === 'image' ? 'une image (PNG, JPEG, WebP, SVG…)' : 'un son (WAV, MP3, Ogg…)';
      diagnostics.push({ gravite: 'erreur', ligne: media.ligne || scene.ligne, message: `« ${media.chemin} » n'est pas ${attendu} : une ressource ou un script Godot ne peut être joint qu'avec « sur godot "…" ».` });
      continue;
    }
    const dossier = media.genre === 'image' ? 'images' : 'sons';
    const contenu = options.medias?.get(media.chemin)?.contenu;
    if (contenu !== undefined) fichiers.set(`${dossier}/${nomDeLaCopie(media.chemin)}`, contenuBinaire(contenu));
  }
  // La porte de sortie : les scripts et les scènes Godot écrits à la main, joints dans natif/ avec leurs voisins.
  const joints = fichiersJointsGodot(application, options.fichiersNatifs, (c) => fichiers.has(c));
  for (const [chemin, { texte, base64 }] of joints.fichiers) fichiers.set(chemin, texte ?? contenuBinaire(base64!));
  for (const e of joints.erreurs) diagnostics.push({ gravite: 'erreur', ligne: e.ligne, message: e.message });
  return { fichiers, diagnostics };
}
