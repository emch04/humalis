import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';

const SOURCE_JEU = `page "jeu" :
    titre "sauvegardes-r410"
    variable meilleur = 10 avec memorisee
    variable pseudo = "Ada" avec memorisee
    variable profil = fiche avec niveau 1 et actif vrai avec memorisee
    variable etat = fiche avec vies 3 et nom "Héros"
    variable journal = ["départ"] avec memorisee
    variable erreur_charge = ""
    scene "monde" de 320 par 240 avec description "Monde" :
        rectangle a 10, 10 de 20 par 20 avec couleur "#336699"
    bouton "Charger"

    quand l'utilisateur clique sur "Charger" :
        essayer :
            charger la partie "auto" dans etat
            changer etat.vies par etat.vies + 1
        si erreur :
            changer erreur_charge par raison
`;

describe('revue 4.1.0 — Godot, constat 9 : résistance aux sauvegardes falsifiées, de type inattendu ou géantes dans user://', () => {
  it('rejette dans Godot 4.6 un memoire.cfg avec Object(GDScript,…), types faux, NaN/Inf ou taille géante, ainsi qu’une partie aux types falsifiés ou géante', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g9-'));
    try {
      const r = compiler(SOURCE_JEU);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const nomUnique = `r410-g9-${randomUUID()}`;
      const projet = genererProjetGodot(r.application!, { nom: nomUnique, source: 'jeu.humalis' });
      expect(projet.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }

      writeFileSync(
        join(dossier, 'banc.gd'),
        `extends SceneTree
const H = preload("res://humalis.gd")
var jeu

func _nettoyer_user() -> void:
\tvar d := DirAccess.open("user://sauvegardes")
\tif d != null:
\t\tfor f in d.get_files():
\t\t\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://sauvegardes/" + f))
\t\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://sauvegardes"))
\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://memoire.cfg"))

func _initialize() -> void:
\t_nettoyer_user()
\t# 1) user://memoire.cfg falsifié : Object(GDScript,...), String à la place d'un nombre, NaN et mauvais type dans une fiche
\tvar mem_mal := '[memoire]\\n'
\tmem_mal += '"jeu:meilleur"="texte_inattendu"\\n'
\tmem_mal += '"jeu:pseudo"=Object(GDScript,"script/source":"extends RefCounted\\\\nfunc _init():\\\\n\\\\tprint(\\\\"COMPROMIS_MEMOIRE_OBJECT\\\\")\\\\n")\\n'
\tmem_mal += '"jeu:profil"={"niveau": nan, "actif": "faux"}\\n'
\tvar fm := FileAccess.open("user://memoire.cfg", FileAccess.WRITE)
\tfm.store_string(mem_mal)
\tfm.close()

\tjeu = load("res://principale.tscn").instantiate()
\troot.add_child(jeu)

func _process(_delta: float) -> bool:
\tvar meilleur_type_ok: bool = (typeof(jeu.meilleur) == TYPE_FLOAT or typeof(jeu.meilleur) == TYPE_INT) and float(jeu.meilleur) == 10.0
\tvar pseudo_type_ok: bool = typeof(jeu.pseudo) == TYPE_STRING and jeu.pseudo == "Ada"
\tvar profil_ok: bool = typeof(jeu.profil) == TYPE_DICTIONARY and is_finite(float(jeu.profil.get("niveau", NAN))) and typeof(jeu.profil.get("actif")) == TYPE_BOOL

\t# 2) user://memoire.cfg énorme (5 Mo > plafond 4 Mo) : doit être ignoré sans écraser la valeur par défaut
\tvar fm2 := FileAccess.open("user://memoire.cfg", FileAccess.WRITE)
\tfm2.store_string('[memoire]\\n"jeu:meilleur"=999\\n#' + "A".repeat(5 * 1024 * 1024))
\tfm2.close()
\tvar lu_geant = jeu._jeu.lire_memoire("jeu:meilleur", 10.0)
\tvar memoire_geante_rejetee: bool = float(lu_geant) == 10.0

\t# 3) Partie avec empreinte SHA-256 recalculée mais types de champs falsifiés ("vies": "trois" au lieu de nombre)
\tDirAccess.make_dir_recursive_absolute("user://sauvegardes")
\tvar json_faux := '{"nom":"auto","date":"2026-12-12T00:00:00Z","version":1,"etat":{"vies":"trois","nom":999}}'
\tvar cle_auto: String = "partie-" + H.empreinte("auto") + ".json"
\tvar fp := FileAccess.open("user://sauvegardes/" + cle_auto, FileAccess.WRITE)
\tfp.store_string(H.empreinte(json_faux) + "\\n" + json_faux)
\tfp.close()

\tjeu._clic("bouton_charger")
\tvar partie_fausse_rejetee: bool = jeu.erreur_charge != "" and typeof(jeu.etat.get("vies")) != TYPE_STRING and float(jeu.etat.get("vies", 0)) == 3.0

\t# 4) Fichier énorme dans user://sauvegardes (5 Mo > plafond 4 Mo, même avec empreinte SHA-256 valide) : rejeté sans lecture intégrale
\tvar json_geant := '{"nom":"geante","date":"2026-12-12T00:00:00Z","version":1,"etat":{"vies":1,"nom":"' + "X".repeat(5 * 1024 * 1024) + '"}}'
\tvar cle_geante: String = "partie-" + H.empreinte("geante") + ".json"
\tvar fg := FileAccess.open("user://sauvegardes/" + cle_geante, FileAccess.WRITE)
\tfg.store_string(H.empreinte(json_geant) + "\\n" + json_geant)
\tfg.close()
\tvar avant_e: bool = H.e
\tH.e = false
\tvar geante_existe: bool = H.partie_existe("geante")
\tvar liste_parties: Array = H.parties_sauvegardees()
\tvar geante_listee := false
\tfor p_item in liste_parties:
\t\tif typeof(p_item) == TYPE_DICTIONARY and p_item.get("nom") == "geante":
\t\t\tgeante_listee = true
\tvar partie_geante_rejetee: bool = (not geante_existe) and (not geante_listee)
\tH.e = avant_e

\t# 5) Succès avec champ intrus injecté (et empreinte SHA-256 recalculée)
\tvar json_succes := '{"nom":"secret","titre":"T","description":"D","intrus":null}'
\tvar cle_succes: String = "succes-" + H.empreinte("secret") + ".json"
\tvar fs := FileAccess.open("user://sauvegardes/" + cle_succes, FileAccess.WRITE)
\tfs.store_string(H.empreinte(json_succes) + "\\n" + json_succes)
\tfs.close()
\tvar succes := H.succes_debloques()
\tvar succes_propre: bool = succes.size() == 1 and not (succes[0] as Dictionary).has("intrus")

\tvar bilan := {
\t\t"meilleur_type_ok": meilleur_type_ok,
\t\t"pseudo_type_ok": pseudo_type_ok,
\t\t"profil_ok": profil_ok,
\t\t"memoire_geante_rejetee": memoire_geante_rejetee,
\t\t"partie_fausse_rejetee": partie_fausse_rejetee,
\t\t"partie_geante_rejetee": partie_geante_rejetee,
\t\t"succes_propre": succes_propre,
\t}
\tprint("BILAN_USER ", JSON.stringify(bilan))
\t_nettoyer_user()
\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://"))
\treturn true
`,
      );

      mkdirSync(join(dossier, 'Library/Application Support'), { recursive: true });
      const ex = spawnSync(godot, ['--headless', '--path', dossier, '-s', 'res://banc.gd'], {
        encoding: 'utf8',
        env: { ...process.env, HOME: dossier, XDG_DATA_HOME: dossier },
        timeout: 60_000,
      });
      const sortie = `${ex.stdout}\n${ex.stderr}`;
      expect(sortie).not.toContain('COMPROMIS_MEMOIRE_OBJECT');
      const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_USER '));
      expect(ligne, sortie).toBeDefined();
      expect(JSON.parse(ligne!.slice('BILAN_USER '.length))).toEqual({
        meilleur_type_ok: true,
        pseudo_type_ok: true,
        profil_ok: true,
        memoire_geante_rejetee: true,
        partie_fausse_rejetee: true,
        partie_geante_rejetee: true,
        succes_propre: true,
      });
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('essai négatif : les variables mémorisées et les parties légitimes sont sauvegardées et relues fidèlement', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g9-sain-'));
    try {
      const r = compiler(SOURCE_JEU);
      const nomUnique = `r410-g9-sain-${randomUUID()}`;
      const projet = genererProjetGodot(r.application!, { nom: nomUnique, source: 'jeu.humalis' });
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }
      writeFileSync(
        join(dossier, 'banc_sain.gd'),
        `extends SceneTree
const H = preload("res://humalis.gd")
var jeu1
var jeu2
var etape := 0

func _nettoyer_user() -> void:
\tvar d := DirAccess.open("user://sauvegardes")
\tif d != null:
\t\tfor f in d.get_files():
\t\t\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://sauvegardes/" + f))
\t\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://sauvegardes"))
\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://memoire.cfg"))

func _initialize() -> void:
\t_nettoyer_user()
\tjeu1 = load("res://principale.tscn").instantiate()
\troot.add_child(jeu1)

func _process(_delta: float) -> bool:
\tif etape == 0:
\t\tjeu1.meilleur = 42.0
\t\tjeu1.pseudo = "Léo"
\t\tjeu1.profil = {"niveau": 4.0, "actif": false}
\t\tjeu1.journal = []
\t\tfor i in 5000:
\t\t\tjeu1.journal.append("étape %d" % i)
\t\tjeu1._garder()
\t\t# Une partie et une mémoire d'un ancien format, sans un champ ajouté depuis : gardées, jamais perdues.
\t\tH.enregistrer_partie({"vies": 2.0}, "ancienne", 1.0)
\t\tvar cfg := ConfigFile.new()
\t\tcfg.load("user://memoire.cfg")
\t\tcfg.set_value("memoire", "jeu:profil", {"niveau": 4.0})
\t\tcfg.save("user://memoire.cfg")
\t\tH.enregistrer_partie({"vies": 7.0, "nom": "Éclaireur"}, "auto", 1.0)
\t\troot.remove_child(jeu1)
\t\tjeu1.free()
\t\tjeu2 = load("res://principale.tscn").instantiate()
\t\troot.add_child(jeu2)
\t\tetape = 1
\t\treturn false
\tjeu2._clic("bouton_charger")
\tvar ancienne = H.lire_partie("ancienne")
\tvar ancienne_acceptee: bool = H.valider_partie_chargee(ancienne, {"g": "fiche", "c": {"vies": {"g": "nombre"}, "nom": {"g": "texte"}}})
\tvar bilan := {
\t\t"journal": jeu2.journal.size(),
\t\t"ancienne_acceptee": ancienne_acceptee,
\t\t"meilleur": jeu2.meilleur,
\t\t"pseudo": jeu2.pseudo,
\t\t"niveau": jeu2.profil.get("niveau"),
\t\t"actif": jeu2.profil.get("actif"),
\t\t"vies": jeu2.etat.get("vies"),
\t\t"nom": jeu2.etat.get("nom"),
\t\t"erreur": jeu2.erreur_charge,
\t}
\tprint("BILAN_SAIN ", JSON.stringify(bilan))
\t_nettoyer_user()
\tDirAccess.remove_absolute(ProjectSettings.globalize_path("user://"))
\treturn true
`,
      );
      mkdirSync(join(dossier, 'Library/Application Support'), { recursive: true });
      const ex = spawnSync(godot, ['--headless', '--path', dossier, '-s', 'res://banc_sain.gd'], {
        encoding: 'utf8',
        env: { ...process.env, HOME: dossier, XDG_DATA_HOME: dossier },
        timeout: 60_000,
      });
      const sortie = `${ex.stdout}\n${ex.stderr}`;
      const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_SAIN '));
      expect(ligne, sortie).toBeDefined();
      expect(JSON.parse(ligne!.slice('BILAN_SAIN '.length))).toEqual({
        meilleur: 42,
        pseudo: 'Léo',
        niveau: 4,
        // Le champ absent de l'ancienne mémoire prend sa valeur de départ.
        actif: true,
        journal: 5000,
        ancienne_acceptee: true,
        vies: 8,
        nom: 'Éclaireur',
        erreur: '',
      });
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});
