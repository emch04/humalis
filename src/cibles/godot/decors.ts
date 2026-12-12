/**
 * Les décors et les morceaux des scènes 3d dans Godot (cible Godot, étape G6) : « decor "village.hscene" a 60, 0, -30 »
 * et « morceau "foret-nord.hscene" autour de 0, 0, -400 de rayon 240 metres ».
 *
 * Chaque fichier `.hscene` posé devient une scène Godot `decors/<nom>.tscn`, faite du morceau converti à la compilation
 * (src/ri/hscene.ts : les mêmes formes, à la même place, décalage du décor compris, que reçoit le moteur de Humalis) :
 * cube, sphère et plan → MeshInstance3D ; modèle → la scène du .glb ; lumière → OmniLight3D ; terrain → le terrain de
 * humalis_terrain.gd ; modèles placés en nombre → un nœud que le jeu remplit (ses instances). Elle s'ouvre dans
 * l'éditeur de Godot. Le jeu la charge à la demande : un décor dès le départ, un morceau quand la caméra (ou la fiche
 * suivie) entre dans son rayon, en arrière-plan.
 *
 * Chaque nœud porte la forme du moteur de Humalis (`metadata/humalis`) : le jeu la relit pour les matériaux de la page,
 * la physique (les formes d'un morceau sont fixes et solides) et le placement, calculé comme pour les autres formes.
 */
import type { ContenuHscene, FormeHscene } from '../../ri/hscene.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { chaineGd } from './gdscript.js';
import { nombreTscn } from './jeux2d.js';

/** Un nombre de 64 bits dans un texte .tscn : son écriture courte quand Godot la relit exactement, sinon ses bits. */
export function nombreExact(n: number): string {
  if (!Number.isFinite(n)) return '0.0';
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return `${n}.0`;
  const court = String(n);
  // Godot relit exactement les écritures de 12 chiffres significatifs au plus (vu à l'étape G3) ; au-delà, les bits.
  const chiffres = court.replace(/^-/, '').replace(/e.*$/, '').replace('.', '').replace(/^0+/, '').length;
  if (chiffres <= 12 && !/e/.test(court)) return court;
  const vue = new DataView(new ArrayBuffer(8));
  vue.setFloat64(0, n);
  return `"#bits:${[...new Uint8Array(vue.buffer)].map((o) => o.toString(16).padStart(2, '0')).join('')}"`;
}

/** Une valeur (nombre, texte, booléen, liste, dictionnaire) écrite comme Godot l'écrit dans ses fichiers de texte. */
export function valeurTscn(v: unknown): string {
  if (typeof v === 'number') return nombreExact(v);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  if (typeof v === 'string') return chaineGd(v);
  if (Array.isArray(v)) return `[${v.map(valeurTscn).join(', ')}]`;
  if (v && typeof v === 'object') return `{\n${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${valeurTscn(k)}: ${valeurTscn(x)}`).join(',\n')}\n}`;
  return 'null';
}

/** La scène Godot d'un décor ou d'un morceau : `decors/foret-nord.tscn` (un par place posée). */
export function sceneDuMorceau(conteneur: string): string {
  return `decors/${nomDeLaCopie(conteneur).replace(/\.hscene$/i, '')}.tscn`;
}

/** Le modèle glTF qu'une forme d'un morceau nomme (« maison.glb », depuis le dossier du jeu). */
export function modeleDuMorceau(f: FormeHscene): string | undefined {
  return typeof f.m === 'string' ? f.m.replace(/\.hmod$/i, '') : undefined;
}

/** Les modèles nommés par les morceaux convertis (leur chemin depuis le dossier du jeu) : la commande les recopie. */
export function modelesDesMorceaux(contenus: Iterable<ContenuHscene>): string[] {
  const vus = new Set<string>();
  for (const c of contenus) for (const f of c.formes) {
    const m = modeleDuMorceau(f);
    if (m !== undefined) vus.add(m);
  }
  return [...vus];
}

/** Ce que le générateur de la scène prête au décor : les matériaux écrits en toutes lettres, les copies, les avertissements. */
export interface OutilsDecor {
  /** La matière d'une forme dont le matériau est écrit en toutes lettres (sans image) : les paramètres de son nuanceur. */
  matiere(nom: string | undefined, couleur: unknown, sansOmbre: boolean): { texte: string; transparente: boolean } | undefined;
  /** Les réglages d'un matériau de la page pour le terrain (écrits en toutes lettres), ou undefined. */
  reglagesTerrain(nom: string | undefined): Record<string, unknown> | undefined;
  /** Le chemin d'un modèle dans le projet (« res://modeles/maison.glb ») ; il est recopié. */
  modele(fichier: string): string | undefined;
  /** Le chemin d'un terrain converti dans le projet (« res://terrains/colline.png.hterr ») ; il est recopié. */
  terrain(fichier: string): string;
  avertir(message: string): void;
  /** Les quaternions et transformations du moteur (jeux3d.ts). */
  quaternion(rx: number, ry: number, rz: number): number[];
  transformation(t: number[], q: number[], s: number[]): string;
  couleur(c: unknown, defaut: number[]): string;
}

/** La forme du moteur de Humalis (le dictionnaire de `_formes`) d'une forme d'un morceau. */
export function descripteurDuMorceau(f: FormeHscene, outils: Pick<OutilsDecor, 'modele' | 'terrain'>): Record<string, unknown> | undefined {
  const d: Record<string, unknown> = {};
  const poser = (cle: string, v: unknown) => {
    if (v !== undefined) d[cle] = v;
  };
  const place = () => {
    poser('x', f.x);
    poser('y', f.y);
    poser('z', f.z);
    poser('rx', f.rx);
    poser('ry', f.ry);
    poser('rz', f.rz);
    poser('echelle', f.e);
  };
  const physique = () => {
    if (f.ph) {
      d.ph = f.ph;
      d.k = String(f.k ?? 0);
      poser('rebond', f.rb);
      poser('frottement', f.fr);
    }
  };
  switch (f.g) {
    case 'cube':
    case 'sphere':
    case 'plan':
      d.forme = f.g;
      place();
      poser('largeur', f.l);
      poser('hauteur', f.h);
      poser('profondeur', f.p);
      poser('rayon', f.r);
      poser('materiau', f.mat);
      poser('couleur', f.c);
      if (f.so) d.sans_ombre = true;
      physique();
      return d;
    case 'mod': {
      const fichier = modeleDuMorceau(f);
      const chemin = fichier === undefined ? undefined : outils.modele(fichier);
      if (chemin === undefined) return undefined;
      d.forme = 'modele';
      d.modele = chemin;
      place();
      poser('animation', f.a);
      poser('fondu', f.fd);
      poser('vitesse', f.va);
      if (f.sb) d.sans_boucle = true;
      if (f.so) d.sans_ombre = true;
      physique();
      return d;
    }
    case 'mods': {
      const fichier = modeleDuMorceau(f);
      const chemin = fichier === undefined ? undefined : outils.modele(fichier);
      if (chemin === undefined) return undefined;
      d.forme = 'modeles';
      d.modele = chemin;
      d.selon = (f.src ?? []).map(([x, y, z, rx, ry, rz, e]) => ({ x, y, z, rx, ry, rz, echelle: e }));
      if (f.so) d.sans_ombre = true;
      return d;
    }
    case 'terrain':
      if (f.hf === undefined) return undefined;
      d.forme = 'terrain';
      d.terrain = outils.terrain(f.hf);
      d.fichier = f.hf;
      poser('x', f.x);
      poser('y', f.y);
      poser('z', f.z);
      poser('largeur', f.l);
      poser('profondeur', f.p);
      poser('hauteur', f.h);
      poser('materiau', f.mat);
      poser('materiau_pente', f.mp);
      if (f.so) d.sans_ombre = true;
      physique();
      return d;
    case 'lum':
      d.forme = 'lumiere';
      poser('x', f.x);
      poser('y', f.y);
      poser('z', f.z);
      poser('couleur', f.c);
      poser('intensite', f.i);
      poser('portee', f.p);
      return d;
    default:
      return undefined;
  }
}

/** Le texte de la scène Godot d'un morceau converti. */
export function texteSceneDuMorceau(conteneur: string, contenu: ContenuHscene, outils: OutilsDecor): string {
  const externes: string[] = [];
  const ressources: string[] = [];
  const noeuds: string[] = [];
  const idsModeles = new Map<string, string>();
  const nb = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const externe = (genre: string, chemin: string): string => {
    let id = idsModeles.get(chemin);
    if (!id) {
      id = `${externes.length + 1}_${genre === 'Script' ? 'script' : genre === 'Shader' ? 'nuanceur' : 'modele'}`;
      idsModeles.set(chemin, id);
      externes.push(`[ext_resource type=${valeurTscn(genre)} path=${valeurTscn(chemin)} id=${valeurTscn(id)}]`);
    }
    return id;
  };
  const maillages = new Set<string>();
  const maillage = (genre: string): string => {
    const id = { cube: 'BoxMesh_cube', sphere: 'SphereMesh_sphere', plan: 'PlaneMesh_plan' }[genre]!;
    if (!maillages.has(id)) {
      maillages.add(id);
      ressources.push(genre === 'cube' ? `[sub_resource type="BoxMesh" id="${id}"]` : genre === 'sphere' ? `[sub_resource type="SphereMesh" id="${id}"]\nradius = 1.0\nheight = 2.0` : `[sub_resource type="PlaneMesh" id="${id}"]\nsize = Vector2(1, 1)`);
    }
    return id;
  };
  const matieres = new Map<string, string>();
  const nomRacine = (nomDeLaCopie(conteneur).split('/').pop() ?? 'Decor').replace(/\.hscene$/i, '').replace(/[.:@/"%[\]\\\x00-\x1f\x7f\u0085\u2028\u2029\s]+/g, '_') || 'Decor';
  contenu.formes.forEach((f, rang) => {
    if (f.g === 'natif') {
      outils.avertir(`le dessin écrit à la main « ${f.n ?? ''} » du morceau « ${conteneur} » n’a pas encore de version pour Godot (la phrase « sur godot "…" » est à valider) : le décor s’ouvre sans lui.`);
      return;
    }
    const d = descripteurDuMorceau(f, outils);
    if (!d) return;
    const meta = `metadata/humalis = ${valeurTscn(d)}`;
    const q = outils.quaternion(nb(f.rx, 0), nb(f.ry, 0), nb(f.rz, 0));
    const e = nb(f.e, 1);
    const ici = [nb(f.x, 0), nb(f.y, 0), nb(f.z, 0)];
    switch (f.g) {
      case 'cube':
      case 'sphere':
      case 'plan': {
        const taille = f.g === 'sphere' ? [nb(f.r, 1), nb(f.r, 1), nb(f.r, 1)] : [nb(f.l, 1), f.g === 'plan' ? 1 : nb(f.h, 1), nb(f.p, 1)];
        const lignes = [`[node name="${{ cube: 'Cube', sphere: 'Sphere', plan: 'Plan' }[f.g]}_${rang}" type="MeshInstance3D" parent="."]`, `transform = ${outils.transformation(ici, q, taille.map((t) => t * e))}`];
        const m = outils.matiere(f.mat, f.c, Boolean(f.so));
        if (m) {
          // La matière, sur le nuanceur de l'éclairage du moteur de Humalis (étape G7).
          const corps = `shader = ExtResource("${externe('Shader', m.transparente ? 'res://humalis_eclairage_melange.gdshader' : 'res://humalis_eclairage.gdshader')}")\n${m.texte}`;
          let id = matieres.get(corps);
          if (!id) {
            id = `ShaderMaterial_${matieres.size + 1}`;
            matieres.set(corps, id);
            ressources.push(`[sub_resource type="ShaderMaterial" id="${id}"]\n${corps}`);
          }
          if (f.so || m.transparente) lignes.push('cast_shadow = 0');
          lignes.push(`material_override = SubResource("${id}")`);
        }
        lignes.push(`mesh = SubResource("${maillage(f.g)}")`, meta);
        noeuds.push(lignes.join('\n'));
        break;
      }
      case 'mod': {
        const id = externe('PackedScene', String(d.modele));
        noeuds.push([`[node name="Modele_${rang}" parent="." instance=ExtResource("${id}")]`, `transform = ${outils.transformation(ici, q, [e, e, e])}`, meta].join('\n'));
        break;
      }
      case 'mods':
        noeuds.push([`[node name="Modeles_${rang}" type="Node3D" parent="."]`, meta].join('\n'));
        break;
      case 'terrain': {
        const id = externe('Script', 'res://humalis_terrain.gd');
        const reglages: Record<string, unknown> = {};
        const mat = outils.reglagesTerrain(f.mat);
        if (mat) reglages.materiau = mat;
        const pente = outils.reglagesTerrain(f.mp);
        if (pente) reglages.pente = pente;
        if (f.so) reglages.sans_ombre = true;
        noeuds.push([
          `[node name="Terrain_${rang}" type="MeshInstance3D" parent="."]`,
          `script = ExtResource("${id}")`,
          `fichier = ${valeurTscn(d.terrain)}`,
          `origine = Vector3(${ici.map(nombreTscn).join(', ')})`,
          `largeur = ${nombreExact(Math.max(0.1, nb(f.l, 100)))}`,
          `profondeur = ${nombreExact(Math.max(0.1, nb(f.p, 100)))}`,
          `hauteur = ${nombreExact(Math.max(0.01, nb(f.h, 20)))}`,
          `reglages = ${valeurTscn(reglages)}`,
          meta,
        ].join('\n'));
        break;
      }
      case 'lum':
        noeuds.push([
          `[node name="Lumiere_${rang}" type="OmniLight3D" parent="."]`,
          `transform = ${outils.transformation(ici, [0, 0, 0, 1], [1, 1, 1])}`,
          `light_color = ${outils.couleur(f.c, [1, 1, 1])}`,
          `light_energy = ${nombreTscn(Math.max(0, nb(f.i, 10)) / Math.PI)}`,
          `omni_range = ${nombreTscn(Math.max(0.01, nb(f.p, 10)))}`,
          'omni_attenuation = 2.0',
          meta,
        ].join('\n'));
        break;
    }
  });
  return [
    `[gd_scene load_steps=${1 + externes.length + ressources.length} format=3]`,
    ...externes.flatMap((x) => ['', x]),
    ...ressources.flatMap((x) => ['', x]),
    '',
    `[node name="${nomRacine}" type="Node3D"]`,
    `metadata/humalis_morceau = ${valeurTscn(conteneur)}`,
    ...noeuds.flatMap((x) => ['', x]),
    '',
  ].join('\n');
}

/**
 * L'aperçu des décors dans l'éditeur (`humalis_apercu.gd`, décision du responsable, 7 déc.) : le nœud « ApercuDecors »
 * de principale.tscn montre dans l'éditeur de Godot les décors et les morceaux de la scène, pour qu'on y voie tout le
 * niveau. Il ne fait que les montrer : ils ne sont pas enregistrés dans principale.tscn (sans propriétaire), et
 * principale.tscn ne nomme que leurs chemins, si bien qu'elle s'ouvre même quand les modèles ne sont pas encore
 * importés. Pendant le jeu, l'aperçu se retire aussitôt : le jeu charge lui-même un décor au départ et un morceau quand
 * on s'en approche.
 */
export const APERCU_GD = String.raw`@tool
## Produit par Humalis : montre dans l'éditeur de Godot les décors et les morceaux de la scène (decors/….tscn). Ils ne
## sont pas enregistrés dans principale.tscn ; pendant le jeu, ce nœud se retire et le jeu les charge lui-même.
extends Node3D

## Les scènes des décors et des morceaux, montrées dans l'éditeur.
@export var scenes := PackedStringArray():
	set(valeur):
		scenes = valeur
		if is_inside_tree() and Engine.is_editor_hint():
			montrer()


func _ready() -> void:
	if Engine.is_editor_hint():
		montrer()
	else:
		queue_free()


## Recrée l'aperçu : chaque scène qui se charge (ses modèles importés) est montrée à sa place.
func montrer() -> void:
	for enfant in get_children():
		remove_child(enfant)
		enfant.queue_free()
	for chemin in scenes:
		if not ResourceLoader.exists(chemin):
			continue
		var scene = load(chemin)
		if scene is PackedScene:
			add_child(scene.instantiate())
`;
