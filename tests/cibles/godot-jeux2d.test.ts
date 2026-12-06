import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { octetsAEcrire } from '../../src/cibles/binaire.js';
import type { InfoMedia } from '../../src/ri/medias.js';
import { chargerCartesTuiles } from '../../src/ri/tuiles.js';
import { enNombres, formesAttendues, jouerDansGodot, jouerSurLeMoteur, noeudsAttendus, type Scenario } from '../aide-godot-jeux.js';

// La cible Godot, étape G3 (plan 2026-12-06-cibles-moteurs) : les jeux 2D. Les formes deviennent des nœuds natifs
// de Godot, « a chaque image » passe dans _physics_process, le clavier, la manette et le doigt passent par Input. Les
// essais qui lancent Godot ne tournent que si HUMALIS_GODOT donne le chemin de son exécutable : ils jouent le même
// scénario sur le moteur de Humalis et dans Godot, et comparent ce qui est dessiné après chaque image.

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const CASSE_BRIQUES = readFileSync(join(EXEMPLES, 'casse-briques.humalis'), 'utf8');

const compile = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};

/** Les sons et les images du jeu, comme la commande les lit (leur contenu en base 64). */
function mediasDe(dossier: string, chemins: string[]): Map<string, InfoMedia> {
  return new Map(chemins.map((c) => {
    const octets = readFileSync(join(dossier, c));
    return [c, { octets: octets.length, contenu: octets.toString('base64') }];
  }));
}

const projetCasseBriques = () => genererProjetGodot(compile(CASSE_BRIQUES), { nom: 'casse-briques', source: 'casse-briques.humalis', medias: mediasDe(EXEMPLES, ['rebond.wav']) });

describe('cible Godot — les jeux 2D : le projet du casse-briques (G3)', () => {
  const { fichiers, diagnostics } = projetCasseBriques();
  const jeu = fichiers.get('jeu.gd')!;

  it('se traduit sans erreur ni avertissement, avec le moteur des jeux et le son du jeu', () => {
    expect(diagnostics).toEqual([]);
    for (const f of ['project.godot', 'principale.tscn', 'jeu.gd', 'humalis.gd', 'humalis_jeux.gd', 'sons/rebond.wav', 'LISEZMOI.md']) expect(fichiers.has(f), f).toBe(true);
    expect(octetsAEcrire(fichiers.get('sons/rebond.wav')!)).toEqual(new Uint8Array(readFileSync(join(EXEMPLES, 'rebond.wav'))));
  });

  it('jeu.gd : les variables de la page sont celles du script, « a chaque image » passe dans _physics_process, tant que le jeu est en cours', () => {
    expect(jeu).toMatch(/^extends Node2D\n/);
    for (const v of ['raquette', 'balle', 'briques', 'points', 'meilleur', 'en_jeu']) expect(jeu).toMatch(new RegExp(`^var ${v}\\b`, 'm'));
    expect(jeu).toContain('func _physics_process(_delta: float) -> void:');
    expect(jeu).toContain('\t\tif _jeu.pas_voulu(0, H.verite(en_jeu)):\n\t\t\t_a_chaque_image()');
    // 1/60 écrit exactement : Godot lit mal « 0.016666666666666666 » (un bit de moins).
    expect(jeu).toContain('var ecart = (1.0 / 60.0)');
    // Le même calcul que le moteur de Humalis, dans le même ordre.
    expect(jeu).toContain('H.changer_champ(raquette, ["x"], H.moins(H.champ(raquette, "x"), H.fois(420.0, ecart)))');
  });

  it('jeu.gd : le clavier, la manette et le doigt passent par Input ; les collisions et le son par le moteur des jeux', () => {
    expect(jeu).toContain('_jeu.touche("gauche")');
    expect(jeu).toContain('_jeu.bouton("droite", 1)');
    expect(jeu).toContain('_jeu.axe("horizontal", 1)');
    expect(jeu).toContain('if H.est_vrai(_jeu.scene_touchee()):');
    expect(jeu).toContain('var point = _jeu.point()');
    expect(jeu).toContain('J.collision(balle, raquette)');
    expect(jeu).toContain('J.collisions(briques, balle, true)');
    expect(jeu).toContain('_jeu.jouer_son("res://sons/rebond.wav", 0.6)');
    expect(jeu).toContain('func _unhandled_input(event: InputEvent) -> void:\n\tif _jeu.evenement(event):\n\t\t_quand_touche_terrain()');
    // « avec memorisee » : gardée d'une partie à l'autre.
    expect(jeu).toContain('meilleur = _jeu.lire_memoire("casse-briques:meilleur", meilleur)');
    expect(jeu).toContain('_jeu.garder_memoire("casse-briques:meilleur", meilleur)');
  });

  it('jeu.gd : la scène dessine ses formes, repérées par leur place et leur rang dans « pour chaque »', () => {
    expect(jeu).toContain('_dessin.append({"cle": "f0", "forme": "rectangle", "x": H.champ(raquette, "x")');
    expect(jeu).toContain('_dessin.append({"cle": "f1", "forme": "cercle"');
    expect(jeu).toContain('for b in J.a_parcourir(briques):');
    expect(jeu).toContain('"cle": "f2_" + str(_rang1) + "_" + "f0"');
    expect(jeu).toContain('"forme": "texte", "x": 230.0, "y": 300.0, "texte": "Perdu ! Touchez pour rejouer.", "taille": 28');
    // La fonction du fichier est une méthode du script.
    expect(jeu).toContain('func mur():');
  });

  it('principale.tscn : le nœud des formes, et les textes de la page en haut de la fenêtre ; le titre nomme la fenêtre', () => {
    const scene = fichiers.get('principale.tscn')!;
    expect(scene).toContain('[node name="Formes" type="Node2D" parent="."]');
    expect(scene).toContain('[node name="Orphelines" type="Node2D" parent="."]');
    expect(scene).toContain('[node name="Page" type="CanvasLayer" parent="."]');
    expect(scene).toContain('[node name="Texte1" type="Label" parent="Page/Textes"]');
    // (L'analyse met une espace insécable devant « : », comme le veut le français.)
    expect(jeu).toContain('$Page/Textes/Texte1.text = ("Points\u00a0: " + H.formater_nombre(points) + " — meilleur\u00a0: " + H.formater_nombre(meilleur))');
    const projet = fichiers.get('project.godot')!;
    expect(projet).toContain('config/name="Casse-briques"');
    expect(projet).toContain('pointing/emulate_mouse_from_touch=false');
  });
});

describe('cible Godot — les formes 2D', () => {
  const genere = (source: string) => genererProjetGodot(compile(source), { nom: 'jeu', source: 'jeu.humalis' });

  it('une forme écrite en toutes lettres est écrite dans principale.tscn (on la déplace dans l’éditeur) ; le jeu la laisse telle quelle', () => {
    const { fichiers, diagnostics } = genere(`page "jeu" :
    variable x = 10
    scene "plateau" de 640 par 360 avec description "Des formes" :
        rectangle a 20, 30 de 100 par 40 avec couleur "#e63946" et rotation 90 degres
        cercle a 300, 200 de rayon 12 avec couleur "#ffd23f" et opacite 0,5
        ligne de 0, 350 a 640, 350 avec couleur "#ffffff"
        texte "Bonjour" a 10, 10 avec couleur "#ffffff" et taille grande
        rectangle a x, 0 de 10 par 10 avec couleur "#000000"
`);
    expect(diagnostics).toEqual([]);
    const scene = fichiers.get('principale.tscn')!;
    expect(scene).toContain('[node name="Rectangle_f0" type="Polygon2D" parent="Formes"]\nposition = Vector2(70, 50)');
    expect(scene).toContain('polygon = PackedVector2Array(-50, -20, 50, -20, 50, 20, -50, 20)');
    // Le nombre de 32 bits que Godot range, écrit au plus court.
    expect(scene).toContain('\nrotation = 1.5707964\n');
    expect(scene).toContain('metadata/cle = "f0"');
    expect(scene).toContain('[node name="Cercle_f1" type="Polygon2D" parent="Formes"]\nposition = Vector2(300, 200)');
    expect(scene).toContain('modulate = Color(1, 1, 1, 0.5)');
    expect(scene).toContain('[node name="Ligne_f2" type="Line2D" parent="Formes"]\nposition = Vector2(320, 350)');
    expect(scene).toContain('[node name="Texte_f3" type="Label" parent="Formes"]');
    expect(scene).toContain('text = "Bonjour"');
    expect(scene).toContain('theme_override_font_sizes/font_size = 28');
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('_dessin.append({"cle": "f0", "forme": "rectangle", "fixe": true})  # écrite dans principale.tscn');
    // Celle qui lit une variable est dessinée par le script.
    expect(jeu).toContain('_dessin.append({"cle": "f4", "forme": "rectangle", "x": x, "y": 0.0');
    expect(scene).not.toContain('Rectangle_f4');
  });

  it('caméra qui suit, image et sa planche, animation, particules, tuiles : des nœuds natifs (Camera2D, Sprite2D, GPUParticles2D, TileMapLayer)', () => {
    const { fichiers, diagnostics } = genere(`page "jeu" :
    variable heros = fiche avec x 100 et y 100 et largeur 32 et hauteur 32 et vx 0 et vy 0
    variable sol = fiche avec x 0 et y 170 et largeur 2000 et hauteur 10
    variable pas = 1
    scene "niveau" de 320 par 180 avec description "Un niveau" :
        camera qui suit heros dans un monde de 2000 par 400 avec zoom 2
        image "heros.png" a heros.x, heros.y de 32 par 32 avec case pas sur 4
        animation "eau.png" a 0, 150 de 32 par 16 avec cases 1 a 4 a 8 images par seconde
        particules a heros.x, heros.y avec couleur "#ffd23f" et nombre 30 et duree 0,8 seconde
    a chaque image :
        rebondir heros sur sol
`);
    expect(diagnostics).toEqual([]);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"forme": "camera", "suit": heros, "monde_largeur": 2000.0, "monde_hauteur": 400.0, "zoom": 2.0');
    expect(jeu).toContain('"forme": "image", "image": "res://images/heros.png"');
    expect(jeu).toContain('"case": pas, "cases": 4');
    expect(jeu).toContain('"forme": "animation", "image": "res://images/eau.png"');
    expect(jeu).toContain('"debut": 1.0, "fin": 4.0, "vitesse": 8.0');
    expect(jeu).toContain('"forme": "particules", "x": H.champ(heros, "x"), "y": H.champ(heros, "y"), "nombre": 30.0, "duree": 0.8, "couleur": "#ffd23f"');
    expect(jeu).toContain('J.rebondir(heros, sol)');
    const moteur = fichiers.get('humalis_jeux.gd')!;
    for (const natif of ['Camera2D.new()', 'Sprite2D.new()', 'GPUParticles2D.new()', 'TileMapLayer.new()', 'Polygon2D.new()', 'Line2D.new()', 'Label.new()', 'AudioStreamPlayer.new()']) expect(moteur).toContain(natif);
  });

  it('refuse avec sa ligne ce qui vient aux étapes suivantes : la vue de dessus, la physique, un son que Godot ne lit pas', () => {
    const { diagnostics } = genere(`page "jeu" :
    variable balle = fiche avec x 0 et y 0 et rayon 4
    scene "plateau" de 640 par 360 avec description "Un plateau" :
        cercle a balle.x, balle.y de rayon 4
    a chaque image :
        jouer le son "bip.m4a"
`);
    expect(diagnostics).toEqual([expect.objectContaining({ gravite: 'erreur', ligne: 6 })]);
    expect(diagnostics[0]!.message).toContain('.m4a');
    expect(diagnostics[0]!.message).toContain('étape G3');
  });

  it('dit, sans les perdre, les éléments de la page autour de la scène qui ne sont pas encore traduits (l’interface : G8)', () => {
    const { diagnostics } = genere(`page "jeu" :
    variable n = 0
    scene "plateau" de 640 par 360 avec description "Un plateau" :
        rectangle a n, 0 de 10 par 10
    bouton "Encore"
    quand l'utilisateur clique sur "Encore" :
        changer n par n + 1
`);
    expect(diagnostics.map((d) => [d.gravite, d.ligne])).toEqual([['avertissement', 5], ['avertissement', 6]]);
  });
});

// ─── Dans Godot, pour de vrai ─────────────────────────────────────────────

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));

/** Les avertissements que l'éditeur de Godot montre par défaut dans un script : traités ici comme des erreurs. */
const AVERTISSEMENTS_PAR_DEFAUT = ['unassigned_variable', 'unassigned_variable_op_assign', 'unused_variable', 'unused_local_constant', 'unused_private_class_variable', 'unused_parameter', 'unused_signal',
  'shadowed_variable', 'shadowed_variable_base_class', 'shadowed_global_identifier', 'unreachable_code', 'unreachable_pattern', 'standalone_expression', 'standalone_ternary', 'incompatible_ternary',
  'static_called_on_instance', 'redundant_static_unload', 'redundant_await', 'assert_always_true', 'assert_always_false', 'integer_division', 'narrowing_conversion', 'int_as_enum_without_cast',
  'int_as_enum_without_match', 'enum_variable_without_default', 'empty_file', 'deprecated_keyword', 'confusable_identifier', 'confusable_local_declaration', 'confusable_local_usage',
  'confusable_capture_reassignment', 'inference_on_variant', 'native_method_override', 'get_node_default_without_onready', 'onready_with_export'];

/** Écrit le projet Godot (ses scripts sans aucun avertissement de l'éditeur), et l'importe comme à la première ouverture. */
function projetImporte(fichiers: Map<string, string>, dossier: string): void {
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), octetsAEcrire(contenu));
  }
  writeFileSync(join(dossier, 'project.godot'), `${fichiers.get('project.godot')}\n[debug]\n\n${AVERTISSEMENTS_PAR_DEFAUT.map((a) => `gdscript/warnings/${a}=2`).join('\n')}\n`);
  const importe = spawnSync(godot!, ['--headless', '--path', dossier, '--import'], { encoding: 'utf8', timeout: 300_000 });
  expect(importe.status).toBe(0);
}

/** Une partie de casse-briques : la raquette à droite puis à gauche au clavier, la manette, le doigt, puis on laisse jouer. */
const PARTIE: Scenario = {
  images: 1500,
  entrees: [
    { image: 0, genre: 'appuyer', touche: 'droite' },
    { image: 40, genre: 'relacher', touche: 'droite' },
    { image: 40, genre: 'appuyer', touche: 'gauche' },
    { image: 75, genre: 'relacher', touche: 'gauche' },
    { image: 90, genre: 'bouton', bouton: 'gauche', enfonce: true },
    { image: 110, genre: 'bouton', bouton: 'gauche', enfonce: false },
    { image: 120, genre: 'axe', valeur: 0.5 },
    { image: 150, genre: 'axe', valeur: 0 },
    { image: 170, genre: 'poser', x: 420, y: 550 },
    { image: 175, genre: 'bouger', x: 460, y: 550 },
    { image: 185, genre: 'lever', x: 460, y: 550 },
    // Plus tard, la partie est perdue : toucher la scène la relance.
    { image: 1300, genre: 'poser', x: 400, y: 300 },
    { image: 1302, genre: 'lever', x: 400, y: 300 },
  ],
};

describe('cible Godot — le casse-briques se joue dans Godot comme sur le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('après chaque image, avec les mêmes entrées, les formes dessinées et les nœuds de Godot sont les mêmes', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g3-'));
    try {
      const application = compile(CASSE_BRIQUES);
      const web = genererProjetMoteur(application, { nom: 'casse-briques', source: 'casse-briques.humalis' });
      const reference = jouerSurLeMoteur(web, join(racine, 'web'), 'src/couches/casse_briques.js', { ...PARTIE, largeur: 800, hauteur: 600 });
      projetImporte(projetCasseBriques().fichiers, join(racine, 'godot'));
      const joue = jouerDansGodot(godot!, join(racine, 'godot'), PARTIE);
      expect(joue).toHaveLength(PARTIE.images);
      for (let k = 0; k < PARTIE.images; k++) {
        expect(enNombres(joue[k]!.formes), `les formes de l'image ${k}`).toEqual(enNombres(formesAttendues(reference[k]!)));
        expect(enNombres(joue[k]!.noeuds), `les nœuds de l'image ${k}`).toEqual(enNombres(noeudsAttendus(reference[k]!)));
      }
      // La partie a bien eu lieu : la raquette a bougé, des briques sont cassées, la partie a été perdue puis relancée.
      const raquette = (k: number) => Number(joue[k]!.formes[0]!.x);
      expect(raquette(39)).toBe(350 + 40 * 7);
      expect(raquette(74)).toBeLessThan(raquette(39));
      const briques = (k: number) => joue[k]!.formes.filter((f) => f.g === 'r').length - 1;
      expect(briques(0)).toBe(27);
      expect(Math.min(...joue.map((_, k) => briques(k)))).toBeLessThan(27);
      expect(joue.some((j) => j.formes.some((f) => f.g === 't' && f.t.startsWith('Perdu')))).toBe(true);
      // Le doigt posé à l'image 1300 relance la partie : le mur est refait, « Perdu ! » disparaît.
      const perdu = (k: number) => joue[k]!.formes.some((f) => f.g === 't');
      expect(perdu(1299)).toBe(true);
      expect(perdu(1300)).toBe(false);
      expect(briques(1300)).toBe(27);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);
});

// ─── La plateforme : tuiles, caméra qui suit, planche et animation, particules, deplacer, rebondir, doigts ───

const PLATEFORME_DOSSIER = join(EXEMPLES, 'plateforme');

/** La plateforme compilée comme le fait la commande : la carte de Tiled lue, ses images et son son recopiés. */
function plateforme() {
  const application = compile(readFileSync(join(PLATEFORME_DOSSIER, 'plateforme.humalis'), 'utf8'));
  const cartes = chargerCartesTuiles(application, (c) => readFileSync(join(PLATEFORME_DOSSIER, c), 'utf8'));
  expect(cartes.erreurs).toEqual([]);
  return application;
}

const COURSE: Scenario = {
  images: 900,
  camera: true,
  imagesComparees: ['heros.png'],
  dossierImages: PLATEFORME_DOSSIER,
  entrees: [
    { image: 0, genre: 'appuyer', touche: 'droite' },
    { image: 50, genre: 'appuyer', touche: 'espace' },
    { image: 56, genre: 'relacher', touche: 'espace' },
    { image: 100, genre: 'relacher', touche: 'droite' },
    { image: 130, genre: 'poser', x: 560, y: 60 },
    { image: 150, genre: 'bouger', x: 600, y: 300 },
    { image: 170, genre: 'lever', x: 600, y: 300 },
    { image: 200, genre: 'bouton', bouton: 'a', enfonce: true },
    { image: 206, genre: 'bouton', bouton: 'a', enfonce: false },
    { image: 210, genre: 'axe', valeur: 0.5 },
    { image: 300, genre: 'axe', valeur: 0 },
    { image: 320, genre: 'appuyer', touche: 'gauche' },
    { image: 420, genre: 'relacher', touche: 'gauche' },
    { image: 450, genre: 'bouton', bouton: 'droite', enfonce: true },
    { image: 640, genre: 'bouton', bouton: 'droite', enfonce: false },
    { image: 700, genre: 'appuyer', touche: 'droite' },
    { image: 704, genre: 'appuyer', touche: 'espace' },
    { image: 720, genre: 'relacher', touche: 'espace' },
  ],
};

describe('cible Godot — la plateforme se joue dans Godot comme sur le moteur de Humalis', () => {
  it('le projet : la carte de Tiled, ses images et le son recopiés ; les tuiles, la caméra et l’animation sont des nœuds natifs', () => {
    const { fichiers, diagnostics } = genererProjetGodot(plateforme(), { nom: 'plateforme', source: 'plateforme.humalis', medias: mediasDe(PLATEFORME_DOSSIER, ['heros.png', 'tuiles.png', 'piece.wav']) });
    expect(diagnostics).toEqual([]);
    for (const f of ['images/heros.png', 'images/tuiles.png', 'sons/piece.wav', 'cartes.gd']) expect(fichiers.has(f), f).toBe(true);
    expect(fichiers.get('cartes.gd')).toContain('"niveau1.tmj": {');
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('_jeu.cartes = Cartes.CARTES');
    expect(jeu).toContain('_jeu.deplacer(heros, "niveau1.tmj", "murs")');
    expect(jeu).toContain('J.rebondir(boule, heros)');
    expect(jeu).toContain('for doigt in H.parcourir(_jeu.doigts()):');
    expect(jeu).toContain('_jeu.vibrer(0.15, 1)');
  });

  it.skipIf(!avecGodot)('après chaque image, avec les mêmes entrées : la caméra, les formes, les cases du héros et les nœuds sont les mêmes', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g3-'));
    try {
      const application = plateforme();
      const web = genererProjetMoteur(application, { nom: 'plateforme', source: 'plateforme.humalis' });
      const reference = jouerSurLeMoteur(web, join(racine, 'web'), 'src/couches/plateforme.js', { ...COURSE, largeur: 640, hauteur: 384 });
      projetImporte(genererProjetGodot(application, { nom: 'plateforme', source: 'plateforme.humalis', medias: mediasDe(PLATEFORME_DOSSIER, ['heros.png', 'tuiles.png', 'piece.wav']) }).fichiers, join(racine, 'godot'));
      const joue = jouerDansGodot(godot!, join(racine, 'godot'), COURSE);
      for (let k = 0; k < COURSE.images; k++) {
        expect(enNombres(joue[k]!.formes), `les formes de l'image ${k}`).toEqual(enNombres(formesAttendues(reference[k]!)));
        expect(enNombres(joue[k]!.noeuds), `les nœuds de l'image ${k}`).toEqual(enNombres(noeudsAttendus(reference[k]!)));
      }
      // La partie a bien eu lieu : la caméra a suivi le héros, il a ramassé des pièces, l'animation a changé de case.
      expect(Math.min(...joue.map((j) => Number(j.formes[0]!.e)))).toBeLessThan(0);
      const pieces = (k: number) => joue[k]!.formes.filter((f) => f.g === 'c').length - 1;
      expect(pieces(0)).toBe(10);
      expect(pieces(COURSE.images - 1)).toBeLessThan(10);
      expect(new Set(joue.flatMap((j) => j.formes.filter((f) => f.g === 'i').map((f) => f.sx))).size).toBeGreaterThan(1);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);
});

describe('cible Godot — les formes fixes, écrites dans principale.tscn, se dessinent comme sur le moteur de Humalis', () => {
  it.skipIf(!avecGodot)('les nœuds de la scène .tscn et ceux du script, dans l’ordre du dessin, aux mêmes places', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g3-'));
    try {
      const application = compile(`page "jeu" :
    variable x = 10
    scene "plateau" de 640 par 360 avec description "Des formes fixes et une qui bouge" et fond "#202020" :
        rectangle a 20, 30 de 100 par 40 avec couleur "#e63946"
        cercle a 300.5, 200.25 de rayon 12,3 avec couleur "#ffd23f"
        texte "Bonjour" a 10, 10 avec couleur "#ffffff" et taille grande
        rectangle a x, 0 de 10 par 10 avec couleur "#000000"
        rectangle a 0,1, 0,2 de 33,3 par 1 avec couleur "#abcdef"
    a chaque image :
        changer x par x + 0,1
`);
      const scenario: Scenario = { images: 5, entrees: [] };
      const web = genererProjetMoteur(application, { nom: 'jeu', source: 'jeu.humalis' });
      const reference = jouerSurLeMoteur(web, join(racine, 'web'), 'src/couches/jeu.js', { ...scenario, largeur: 640, hauteur: 360 });
      const { fichiers } = genererProjetGodot(application, { nom: 'jeu', source: 'jeu.humalis' });
      expect(fichiers.get('principale.tscn')).toContain('[node name="Rectangle_f4" type="Polygon2D" parent="Formes"]');
      projetImporte(fichiers, join(racine, 'godot'));
      const joue = jouerDansGodot(godot!, join(racine, 'godot'), scenario);
      for (let k = 0; k < scenario.images; k++) expect(enNombres(joue[k]!.noeuds), `les nœuds de l'image ${k}`).toEqual(enNombres(noeudsAttendus(reference[k]!)));
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);
});

// (Sans sinus ni cosinus : ceux de Godot viennent de la bibliothèque du système, ceux du web de V8, et environ 4 % des
// valeurs diffèrent d'un bit — mesuré sur 5 000 tirages. C'est la logique, pas la 2D : voir le compte rendu de G3.)
describe('cible Godot — lignes, rotations et opacités calculées, caméra avec zoom, plusieurs doigts', () => {
  it.skipIf(!avecGodot)('après chaque image, avec les mêmes entrées, tout est dessiné comme sur le moteur de Humalis', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g3-'));
    try {
      const application = compile(`page "atelier" :
    variable t = 0
    variable cible = fiche avec x 400 et y 300 et largeur 20 et hauteur 20
    variable n = 0
    scene "atelier" de 640 par 360 avec description "Des formes qui tournent" et fond "#102030" :
        camera qui suit cible dans un monde de 1600 par 900 avec zoom 1,5
        ligne de cible.x, cible.y a cible.x + 100 * (t - 1), cible.y + 30 * t * t avec couleur "#ffffff"
        rectangle a cible.x, cible.y de 40 par 20 avec couleur "#e63946" et rotation t * 90 et opacite t / 3
        cercle a cible.x - 60, cible.y de rayon 10 + n * 5 avec couleur "#2a9d8f" et opacite n / 2
        texte "Doigts : {n}" a cible.x, cible.y - 40 avec couleur "#ffd23f" et rotation 10
    a chaque image :
        changer t par t + ecart
        changer cible.x par cible.x + 120 * ecart
        changer n par 0
        pour chaque doigt sur "atelier" :
            changer n par n + 1
            changer cible.y par doigt.y
`);
      const scenario: Scenario = {
        images: 240,
        camera: true,
        entrees: [
          { image: 30, genre: 'poser', x: 100, y: 100, doigt: 0 },
          { image: 40, genre: 'poser', x: 300, y: 200, doigt: 1 },
          { image: 50, genre: 'bouger', x: 320, y: 250, doigt: 1 },
          { image: 60, genre: 'lever', x: 100, y: 100, doigt: 0 },
          { image: 80, genre: 'lever', x: 320, y: 250, doigt: 1 },
          { image: 120, genre: 'poser', x: 500, y: 300 },
          { image: 130, genre: 'bouger', x: 520, y: 320 },
          { image: 140, genre: 'lever', x: 520, y: 320 },
        ],
      };
      const web = genererProjetMoteur(application, { nom: 'atelier', source: 'atelier.humalis' });
      const reference = jouerSurLeMoteur(web, join(racine, 'web'), 'src/couches/atelier.js', { ...scenario, largeur: 640, hauteur: 360 });
      projetImporte(genererProjetGodot(application, { nom: 'atelier', source: 'atelier.humalis' }).fichiers, join(racine, 'godot'));
      const joue = jouerDansGodot(godot!, join(racine, 'godot'), scenario);
      for (let k = 0; k < scenario.images; k++) {
        expect(enNombres(joue[k]!.formes), `les formes de l'image ${k}`).toEqual(enNombres(formesAttendues(reference[k]!)));
        expect(enNombres(joue[k]!.noeuds), `les nœuds de l'image ${k}`).toEqual(enNombres(noeudsAttendus(reference[k]!)));
      }
      // Deux doigts posés ensemble : le cercle grandit de 2 × 5.
      expect(joue[45]!.formes.find((f) => f.g === 'c')!.r).toBe('20');
      expect(Number(joue[0]!.formes[0]!.z)).toBe(1.5);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);
});

// ─── Dans une vraie fenêtre ───────────────────────────────────────────────
// Avec HUMALIS_GODOT_FENETRE=1, le casse-briques est joué dans une fenêtre de Godot (rendu par la carte graphique),
// au clavier ; les captures sont écrites dans HUMALIS_CAPTURES (sinon un dossier temporaire, effacé ensuite).

describe('cible Godot — le casse-briques dans une vraie fenêtre de Godot', () => {
  it.skipIf(!avecGodot || process.env.HUMALIS_GODOT_FENETRE !== '1')('se joue au clavier : la raquette bouge, la balle casse des briques, comme sur le moteur de Humalis', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g3-'));
    const captures = process.env.HUMALIS_CAPTURES ?? join(racine, 'captures');
    mkdirSync(captures, { recursive: true });
    try {
      // Une minute de jeu : le pilote tient « gauche » ou « droite » pour rattraper la balle.
      const clavier: Scenario = { images: 3600, fenetre: true, pilote: true, captures: [0, 60, 300, 900, 1800, 2700, 3599], dossierCaptures: captures, entrees: [] };
      const application = compile(CASSE_BRIQUES);
      const web = genererProjetMoteur(application, { nom: 'casse-briques', source: 'casse-briques.humalis' });
      const reference = jouerSurLeMoteur(web, join(racine, 'web'), 'src/couches/casse_briques.js', { ...clavier, largeur: 800, hauteur: 600 });
      projetImporte(projetCasseBriques().fichiers, join(racine, 'godot'));
      const joue = jouerDansGodot(godot!, join(racine, 'godot'), clavier);
      for (let k = 0; k < clavier.images; k++) {
        expect(enNombres(joue[k]!.formes), `les formes de l'image ${k}`).toEqual(enNombres(formesAttendues(reference[k]!)));
        expect(enNombres(joue[k]!.noeuds), `les nœuds de l'image ${k}`).toEqual(enNombres(noeudsAttendus(reference[k]!)));
      }
      for (const c of clavier.captures!) expect(existsSync(join(captures, `image-${String(c).padStart(4, '0')}.png`)), `la capture de l'image ${c}`).toBe(true);
      const briques = (k: number) => joue[k]!.formes.filter((f) => f.g === 'r').length - 1;
      const raquettes = new Set(joue.map((j) => j.formes[0]!.x));
      expect(raquettes.size).toBeGreaterThan(50);
      expect(briques(clavier.images - 1)).toBeLessThan(20);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);

  it.skipIf(!avecGodot || process.env.HUMALIS_GODOT_FENETRE !== '1')('la plateforme : les tuiles, le héros animé et la caméra qui suit, comme sur le moteur de Humalis', () => {
    const racine = mkdtempSync(join(tmpdir(), 'humalis-godot-g3-'));
    const captures = join(process.env.HUMALIS_CAPTURES ?? join(racine, 'captures'), 'plateforme');
    mkdirSync(captures, { recursive: true });
    try {
      // (Dans une fenêtre, une touche donnée à la toute première image n'est lue qu'à la suivante, pendant que la
      // fenêtre s'ouvre : le scénario commence dix images plus tard.)
      const course: Scenario = { ...COURSE, entrees: COURSE.entrees.map((e) => ({ ...e, image: e.image + 10 })), fenetre: true, captures: [0, 100, 170, 400, 660, 899], dossierCaptures: captures };
      const application = plateforme();
      const web = genererProjetMoteur(application, { nom: 'plateforme', source: 'plateforme.humalis' });
      const reference = jouerSurLeMoteur(web, join(racine, 'web'), 'src/couches/plateforme.js', { ...course, largeur: 640, hauteur: 384 });
      projetImporte(genererProjetGodot(application, { nom: 'plateforme', source: 'plateforme.humalis', medias: mediasDe(PLATEFORME_DOSSIER, ['heros.png', 'tuiles.png', 'piece.wav']) }).fichiers, join(racine, 'godot'));
      const joue = jouerDansGodot(godot!, join(racine, 'godot'), course);
      for (let k = 0; k < course.images; k++) {
        expect(enNombres(joue[k]!.formes), `les formes de l'image ${k}`).toEqual(enNombres(formesAttendues(reference[k]!)));
        expect(enNombres(joue[k]!.noeuds), `les nœuds de l'image ${k}`).toEqual(enNombres(noeudsAttendus(reference[k]!)));
      }
      for (const c of course.captures!) expect(existsSync(join(captures, `image-${String(c).padStart(4, '0')}.png`)), `la capture de l'image ${c}`).toBe(true);
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  }, 600_000);
});
