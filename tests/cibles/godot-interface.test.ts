import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { importerProjet } from '../aide-godot-jeux.js';

// La cible Godot, étape G8 : l'interface par-dessus la scène (et la page autour d'elle), en nœuds Control d'un
// CanvasLayer ; les clics, les champs, la vue de dessus ; les parties et les succès dans user://sauvegardes. Godot ne
// tourne que si HUMALIS_GODOT donne son exécutable ; HUMALIS_GODOT_FENETRE=1 ouvre une vraie fenêtre, et
// HUMALIS_CAPTURES=<dossier> garde ses captures.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const fenetre = process.env.HUMALIS_GODOT_FENETRE === '1';
const dossierCaptures = process.env.HUMALIS_CAPTURES;
const exempleCourse = new URL('../../exemples/jeux/interface/interface.humalis', import.meta.url).pathname;

function compile(texte: string) {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
}

/** Une boutique de partie : un compteur, sauvegardé et rechargé par des boutons ; un succès ; un champ ; un « si ». */
const PARTIES = `page "atelier" :
    variable n = 0
    variable message = "rien"
    variable nom = ""
    variable etat = fiche avec n 0
    titre "Compteur des parties"
    scene "plateau" de 640 par 360 avec description "Un plateau" :
        rectangle a 20 + n * 30, 100 de 20 par 20 avec couleur "#e63946"
        par-dessus la scene :
            texte "Compteur : {n}" en haut a droite
            texte "{message}" en bas
            si n est superieur a 2 :
                texte "Plus de deux !" au centre
    bouton "Un de plus"
    bouton "Sauvegarder"
    bouton "Charger"
    champ "Nom"
    bouton "Saluer"
    succes "trois" titre "Trois d'un coup" avec description "Compter jusqu'à trois"
    quand l'utilisateur clique sur "Un de plus" :
        changer n par n + 1
        si n est egal a 3 :
            debloquer le succes "trois"
    quand l'utilisateur clique sur "Sauvegarder" :
        changer etat par fiche avec n n
        sauvegarder etat dans la partie "atelier" avec version 1
        changer message par "sauvegardé à {n}"
    quand l'utilisateur clique sur "Charger" :
        essayer :
            charger la partie "atelier" dans etat
            changer n par etat.n
            changer message par "chargé : {n}"
        si erreur :
            changer message par raison
    quand l'utilisateur clique sur "Saluer" :
        changer nom par champ "Nom"
        changer message par "Bonjour {nom}"
        attendre 100 millisecondes
        si le succes "trois" est debloque :
            changer message par "Bonjour {nom}, vous avez compté jusqu'à trois"
`;

describe('cible Godot (G8) — l’interface et les parties dans le projet produit', () => {
  it('la course : la page, « par-dessus la scene » à ses places, la vue de dessus qui suit la voiture, les clics', () => {
    const { fichiers, diagnostics } = genererProjetGodot(compile(readFileSync(exempleCourse, 'utf8')), { nom: 'course', source: 'interface.humalis' });
    expect(diagnostics).toEqual([]);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('"place": "haut-gauche", "id": "texte_ligne_');
    expect(jeu).toContain('"options": {"taille": "grande"}, "genre": "texte", "texte": ("Tour " + H.formater_nombre(tour))');
    expect(jeu).toContain('"genre": "progression", "valeur": vie, "maximum": 100.0, "texte": "Vie"');
    expect(jeu).toContain('"place": "bas", "genre": "dessus", "rang": 0, "largeur": 160.0, "hauteur": 160.0, "trois_d": true');
    expect(jeu).toContain('"forme": "dessus", "rang": 0, "suit": voiture, "distance": 60.0');
    expect(jeu).toContain('"bouton_pause":\n\t\t\t_quand_clic_1()');
    expect(fichiers.has('humalis_interface.gd')).toBe(true);
    expect(fichiers.has('humalis_salons.gd')).toBe(false);
  });

  it('les parties et les succès dans un jeu : user://sauvegardes, et un événement qui attend part en tâche', () => {
    const { fichiers, diagnostics } = genererProjetGodot(compile(PARTIES), { nom: 'atelier', source: 'atelier.humalis' });
    expect(diagnostics).toEqual([]);
    const jeu = fichiers.get('jeu.gd')!;
    expect(jeu).toContain('H.enregistrer_partie(etat, "atelier", 1.0)');
    expect(jeu).toContain('var _valeur1 = H.lire_partie("atelier")');
    expect(jeu).toContain('H.debloquer_succes("trois")');
    expect(jeu).toContain('"bouton_saluer":\n\t\t\tH.lancer_evenement(Callable(self, "_quand_clic_4")');
    expect(jeu).toContain('await H.attendre(100.0)');
    expect(fichiers.get('humalis.gd')).toContain('static var _dossier_parties := "user://sauvegardes"');
  });
});

/** Le banc de l'interface : joue principale.tscn, appuie sur les boutons, écrit dans les champs, relève l'interface. */
const ESSAI_INTERFACE_GD = String.raw`extends SceneTree
const H = preload("res://humalis.gd")
var jeu: Node
var image := 0
var actions := []
var releves := {}
var fin := 0
var fenetre := false
var captures := ""

func _initialize() -> void:
	var s = JSON.parse_string(FileAccess.get_file_as_string("res://essai_interface.json"))
	actions = s.actions
	fin = int(s.images)
	fenetre = s.get("fenetre", false)
	captures = s.get("captures", "")
	if s.get("neuf", false):
		var d := DirAccess.open("user://")
		if d != null and d.dir_exists("sauvegardes"):
			for f in DirAccess.get_files_at("user://sauvegardes"):
				DirAccess.remove_absolute("user://sauvegardes/" + f)
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)

func _bouton(texte: String) -> Button:
	for n in jeu.get_node("Interface").find_children("*", "Button", true, false):
		if n.text == texte and n.is_visible_in_tree():
			return n
	return null

func _physics_process(_delta: float) -> bool:
	image += 1
	for a in actions:
		if int(a.image) != image:
			continue
		if a.has("appuyer"):
			var b := _bouton(a.appuyer)
			if b == null:
				printerr("ESSAI : pas de bouton « %s » à l'image %d" % [a.appuyer, image])
			else:
				b.pressed.emit()
		if a.has("ecrire"):
			for e in jeu.get_node("Interface").find_children("Saisie", "LineEdit", true, false):
				e.text = a.ecrire
				e.text_changed.emit(a.ecrire)
		if a.has("releve"):
			var r := {"elements": jeu._ui.releve()}
			var cam = jeu.get_node("Interface").find_children("Camera", "Camera3D", true, false)
			if not cam.is_empty():
				var o: Vector3 = cam[0].global_position
				r["camera_dessus"] = [o.x, o.y, o.z]
				r["voiture"] = [jeu.voiture.x, jeu.voiture.y, jeu.voiture.z]
			var parties := []
			if DirAccess.dir_exists_absolute("user://sauvegardes"):
				parties = Array(DirAccess.get_files_at("user://sauvegardes"))
			r["fichiers"] = parties
			r["taches"] = H.taches_gardees()
			releves[a.releve] = r
			if fenetre and captures != "":
				root.get_texture().get_image().save_png(captures.path_join("%s.png" % a.releve))
	if image >= fin:
		print("INTERFACE " + JSON.stringify(releves))
		quit(0)
	return false
`;

function jouer(fichiers: Map<string, string>, scenario: { images: number; actions: unknown[]; neuf?: boolean }, nom: string) {
  const dossier = mkdtempSync(join(tmpdir(), `humalis-godot-interface-${nom}-`));
  try {
    fichiers.set('essai.gd', ESSAI_INTERFACE_GD);
    const captures = fenetre && dossierCaptures ? join(dossier, 'captures') : '';
    if (captures) mkdirSync(captures, { recursive: true });
    fichiers.set('essai_interface.json', JSON.stringify({ ...scenario, fenetre, captures }));
    expect(importerProjet(godot!, fichiers, dossier)).toBe(0);
    const fini = spawnSync(godot!, [...(fenetre ? [] : ['--headless']), '--path', dossier, '-s', 'res://essai.gd'], { encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024 });
    expect(fini.stderr).toBe('');
    if (captures && dossierCaptures) {
      mkdirSync(dossierCaptures, { recursive: true });
      for (const f of readdirSync(captures)) copyFileSync(join(captures, f), join(dossierCaptures, `${nom}-${f}`));
    }
    return JSON.parse(fini.stdout.split('\n').find((l) => l.startsWith('INTERFACE '))!.slice('INTERFACE '.length)) as Record<string, { elements: { cle: string; genre: string; place: string; texte: string; visible: boolean }[]; camera_dessus?: number[]; voiture?: number[]; fichiers: string[]; taches: number }>;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Les éléments affichés, « place genre texte » (l'espace insécable que l'analyse met devant « : » devient une espace). */
const textes = (r: { elements: { place: string; texte: string; genre: string }[] }) => r.elements.map((e) => `${e.place} ${e.genre} ${e.texte.replace(/[\u00a0\u202f]/g, ' ')}`);

describe.skipIf(!avecGodot)('cible Godot (G8) — l’interface dans Godot, pour de vrai', () => {
  it('la course : le tour et la vie en haut, « Pause » met le jeu en pause et montre « En pause » au centre ; la vue de dessus suit la voiture', () => {
    const source = readFileSync(exempleCourse, 'utf8');
    const application = compile(source);
    const fichiers3d = new Map([['voiture.glb', readFileSync(new URL('../../exemples/jeux/interface/voiture.glb', import.meta.url)).toString('base64')]]);
    const { fichiers, diagnostics } = genererProjetGodot(application, { nom: 'course', source: 'interface.humalis', fichiers3d });
    expect(diagnostics).toEqual([]);
    const r = jouer(fichiers, { images: 70, actions: [{ image: 30, releve: 'depart' }, { image: 31, appuyer: 'Pause' }, { image: 34, releve: 'pause' }, { image: 60, appuyer: 'Reprendre' }, { image: 63, releve: 'reprise' }] }, 'course');
    // (Le score monte avec le temps ; on lit sa forme.)
    expect(textes(r.depart!)[1]).toMatch(/^haut-gauche texte Score : \d+$/);
    expect(textes(r.depart!).filter((_, i) => i !== 1)).toEqual([
      'haut-gauche texte Tour 1',
      'haut-droite progression ', 'haut-droite bouton Pause',
      'bas-gauche bouton Gauche', 'bas dessus ', 'bas-droite bouton Droite',
    ]);
    expect(textes(r.pause!)).toContain('centre texte En pause');
    expect(textes(r.pause!)).toContain('centre bouton Reprendre');
    expect(textes(r.reprise!)).not.toContain('centre texte En pause');
    // La caméra de la vue de dessus : 60 mètres au-dessus de la voiture.
    const [cx, cy, cz] = r.pause!.camera_dessus!;
    const [vx, vy, vz] = r.pause!.voiture!;
    expect(cx).toBeCloseTo(vx!, 4);
    expect(cz).toBeCloseTo(vz!, 4);
    expect(cy).toBeCloseTo(vy! + 60, 4);
  }, 240_000);

  it('les parties et les succès : sauvegarder, recharger, débloquer ; un événement qui attend (100 ms) finit plus tard', () => {
    const { fichiers } = genererProjetGodot(compile(PARTIES), { nom: 'atelier', source: 'atelier.humalis' });
    const r = jouer(fichiers, {
      images: 80,
      neuf: true,
      actions: [
        { image: 5, appuyer: 'Un de plus' }, { image: 6, appuyer: 'Un de plus' }, { image: 7, releve: 'deux' },
        { image: 8, appuyer: 'Sauvegarder' }, { image: 9, releve: 'sauvegarde' },
        { image: 10, appuyer: 'Un de plus' }, { image: 11, appuyer: 'Un de plus' }, { image: 12, releve: 'quatre' },
        { image: 13, appuyer: 'Charger' }, { image: 14, releve: 'charge' },
        { image: 20, ecrire: 'Camille' }, { image: 21, appuyer: 'Saluer' }, { image: 22, releve: 'salut' }, { image: 60, releve: 'salut-apres' },
      ],
    }, 'atelier');
    expect(textes(r.deux!)).toEqual(['page bouton Un de plus', 'page bouton Sauvegarder', 'page bouton Charger', 'page champ Nom = ', 'page bouton Saluer', 'haut-droite texte Compteur : 2', 'bas texte rien']);
    expect(textes(r.sauvegarde!)).toContain('bas texte sauvegardé à 2');
    expect(r.sauvegarde!.fichiers.filter((f) => f.startsWith('partie-'))).toHaveLength(1);
    expect(textes(r.quatre!)).toContain('centre texte Plus de deux !');
    expect(r.quatre!.fichiers.filter((f) => f.startsWith('succes-'))).toHaveLength(1);
    expect(textes(r.charge!)).toContain('bas texte chargé : 2');
    expect(textes(r.charge!)).not.toContain('centre texte Plus de deux !');
    expect(textes(r.salut!)).toContain('bas texte Bonjour Camille');
    expect(textes(r['salut-apres']!)).toContain('bas texte Bonjour Camille, vous avez compté jusqu\'à trois');
    // L'événement qui attendait est fini : l'ordonnanceur ne le garde pas (un jeu en lance à chaque clic).
    expect(r['salut']!.taches).toBe(1);
    expect(r['salut-apres']!.taches).toBe(0);
  }, 240_000);
});
