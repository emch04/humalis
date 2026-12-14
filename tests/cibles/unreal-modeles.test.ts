import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';

// L'import des modèles et l'aperçu : les scripts produits sont joués contre un module « unreal » factice, qui garde les
// actifs en mémoire comme l'éditeur (Nanite actif dès l'import, un usage de matière absent tant qu'il n'est pas demandé).

const SCENE = `page "accueil" :
    variable places = [fiche avec x 3 et y 0 et z 0, fiche avec x 7 et y 0 et z 0]
    variable tours = 0
    materiau "chrome" avec couleur "#dce2ea" et metal 1
    titre "Essai"
    scene 3d "essai" de 640 par 360 avec description "Des modèles" :
        camera a 0, 4, 13 regardant 0, 1, 0
        modele "ville/lampe.glb" a 0, 0, 0
        modeles "lampe.glb" selon places
    a chaque image :
        changer tours par tours + 1
`;

const projet = () => {
  const r = compiler(SCENE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetUnreal(r.application!, { nom: 'essai', source: 'essai.humalis' });
};

const FACTICE = `
import ast, json, os, sys, types
textes = json.load(sys.stdin)
unreal = types.ModuleType("unreal")
class Actif:
    def __init__(self, nom, **champs): self.nom = nom; self.__dict__.update(champs)
    def get_name(self): return self.nom
    def get_editor_property(self, n): return getattr(self, n)
    def set_editor_property(self, n, v): setattr(self, n, v)
class Reference:
    def __init__(self, chemin): self.chemin = chemin
    def export_text(self): return self.chemin
class Noeud:
    def __init__(self, chemin): self.chemin = chemin
    def get_custom_reference_object(self): return Reference(self.chemin)
class InterchangeAssetImportData(Actif):
    def __init__(self, source, chemin): self.source = source; self.node_unique_id = "n"; self.noeud = Noeud(chemin)
    def script_get_first_filename(self): return self.source
    def get_stored_factory_node(self, _id): return self.noeud
class StaticMesh(Actif): pass
class Texture(Actif): pass
class SkeletalMesh(Actif): pass
class MaterialInterface(Actif): pass
class Material(MaterialInterface):
    def get_blend_mode(self): return self.melange
class MaterialInstanceConstant(Material): pass
class Nanite:
    enabled = True
class Case:
    def __init__(self, m): self.material_interface = m
class BlendMode: BLEND_OPAQUE = "opaque"; BLEND_MASKED = "masque"; BLEND_TRANSLUCENT = "translucide"; BLEND_ADDITIVE = "ajout"
class MaterialUsage: MATUSAGE_NANITE = "nanite"; MATUSAGE_INSTANCED_STATIC_MESHES = "instances"
DISQUE = {}; ENREGISTRES = []; IMPORTS = []; ALERTES = []
A_IMPORTER = {}
class AssetImportTask(Actif):
    def __init__(self): self.imported_object_paths = []
class Outils:
    def import_asset_tasks(self, taches):
        for t in taches:
            IMPORTS.append(t.destination_path)
            for fin, fabrique in A_IMPORTER.get(os.path.basename(t.filename), {}).items():
                chemin = t.destination_path + "/" + fin
                # Comme Interchange : une matière déjà là n'est ni refaite ni citée.
                if "/Materials/" in chemin and chemin in DISQUE: continue
                actif = fabrique(); actif.asset_import_data = InterchangeAssetImportData(t.filename, chemin)
                DISQUE[chemin] = actif; t.imported_object_paths.append(chemin)
def entier(c): return c if "." in c else c + "." + c.split("/")[-1]
def renommer(de, vers): DISQUE[entier(vers)] = DISQUE.pop(entier(de)); return True
def consolider(neuf, anciens):
    for a in DISQUE.values():
        for c in getattr(a, "static_materials", []):
            if c.material_interface in anciens: c.material_interface = neuf
    return True
class AssetToolsHelpers:
    get_asset_tools = staticmethod(lambda: Outils())
class EditorAssetLibrary:
    list_assets = staticmethod(lambda d, recursive=True, include_folder=False: sorted(c for c in DISQUE if c.startswith(d + "/")))
    load_asset = staticmethod(lambda c: DISQUE.get(entier(c)))
    does_asset_exist = staticmethod(lambda c: entier(c) in DISQUE)
    rename_asset = staticmethod(renommer)
    consolidate_assets = staticmethod(consolider)
    delete_asset = staticmethod(lambda c: DISQUE.pop(entier(c), None) is not None)
    get_metadata_tag = staticmethod(lambda o, n: o.__dict__.get("tag_" + n, ""))
    set_metadata_tag = staticmethod(lambda o, n, v: setattr(o, "tag_" + n, v))
    save_loaded_asset = staticmethod(lambda o, *_: ENREGISTRES.append(o.nom))
    save_directory = staticmethod(lambda *_, **k: True)
class MaterialEditingLibrary:
    set_material_usage_override = staticmethod(lambda m, u, o=True, v=True: m.usages.add(u))
    set_base_material_usage = staticmethod(lambda m, u, v=True: m.usages.add(u))
    has_material_usage = staticmethod(lambda m, u: u in m.usages)
for n, v in list(globals().items()):
    if n[0].isupper() and isinstance(v, type): setattr(unreal, n, v)
unreal.load_asset = lambda c: None
unreal.log = lambda t: None
unreal.log_warning = ALERTES.append
sys.modules["unreal"] = unreal
def charger(texte):
    portee = {"unreal": unreal}
    arbre = ast.parse(texte)
    arbre.body = [n for n in arbre.body if not (isinstance(n, ast.Expr) and isinstance(n.value, ast.Call))]
    exec(compile(arbre, "script", "exec"), portee)
    return portee
def matiere(nom, melange="opaque"): return MaterialInstanceConstant(nom, melange=melange, usages=set())
def maillage(nom, *matieres): return StaticMesh(nom, nanite_settings=Nanite(), static_materials=[Case(m) for m in matieres])
`;

/** Joue une suite d'essais Python avec les scripts du projet ; rend ce que l'essai écrit en JSON. */
function jouer(essai: string): unknown {
  const p = projet().fichiers;
  const textes = { projet: p.get('Scripts/construire_projet.py')!, jeu: p.get('Scripts/construire_jeu.py')!, apercu: p.get('Scripts/capturer_apercu.py')! };
  const r = spawnSync('python3', ['-I', '-c', `${FACTICE}\n${essai}`], { encoding: 'utf8', input: JSON.stringify(textes) });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout);
}

describe('cible Unreal — les modèles importés', () => {
  it.each(['projet', 'jeu'])('une matière opaque reçoit les usages de Nanite, et ceux des instances à la demande (%s)', (script) => {
    const r = jouer(`
s = charger(textes["${script}"])
rouge = matiere("Rouge"); cube = maillage("cube", rouge)
s["_preparer_maillage"](cube)
avant = sorted(rouge.usages)
s["_autoriser_instances"](cube)
print(json.dumps({"avant": avant, "apres": sorted(rouge.usages), "nanite": cube.nanite_settings.enabled, "enregistres": ENREGISTRES}))`) as Record<string, unknown>;
    expect(r.avant).toEqual(['nanite']);
    expect(r.apres).toEqual(['instances', 'nanite']);
    expect(r.nanite).toBe(true);
    expect(r.enregistres).toContain('Rouge');
  });

  it.each(['translucide', 'ajout'])('Nanite, actif dès l’import, s’éteint sur une matière en mélange « %s »', (melange) => {
    const r = jouer(`
s = charger(textes["projet"])
verre = matiere("Verre", "${melange}"); cube = maillage("vitre", matiere("Cadre"), verre)
actif = s["_preparer_maillage"](cube)
print(json.dumps({"actif": actif, "nanite": cube.nanite_settings.enabled, "usages": sorted(verre.usages), "enregistres": ENREGISTRES}))`) as Record<string, unknown>;
    expect(r).toMatchObject({ actif: false, nanite: false, usages: [] });
    expect(r.enregistres).toContain('vitre');
  });

  it.each([
    ['opaque', true, ['instances', 'nanite']],
    ['masque', true, ['instances', 'nanite']],
    ['translucide', false, ['instances']],
  ])('une matière « %s » répétée (modeles … selon) a les usages qu’il lui faut', (melange, nanite, usages) => {
    const r = jouer(`
s = charger(textes["projet"])
m = matiere("Feuille", "${melange}"); arbre = maillage("arbre", m)
s["_preparer_maillage"](arbre); s["_autoriser_instances"](arbre)
print(json.dumps({"nanite": arbre.nanite_settings.enabled, "usages": sorted(m.usages)}))`);
    expect(r).toEqual({ nanite, usages });
  });

  /** Un modèle « lampe.glb » posé sur le disque, importé une première fois ; puis des actifs ajoutés à la main. */
  const LAMPE = `
import tempfile
medias = os.path.join(os.path.realpath(tempfile.mkdtemp()), "Medias", "modeles"); os.makedirs(medias)
fichier = os.path.join(medias, "lampe.glb")
def ecrire(contenu): open(fichier, "wb").write(contenu)
s = charger(textes["projet"]); D = "/Game/Modeles/lampe"
acier = matiere("Acier ancien")
A_IMPORTER["lampe.glb"] = {"lampe/Materials/Acier.Acier": lambda: acier, "lampe/StaticMeshes/Mat.Mat": lambda: maillage("Mat", acier), "lampe/StaticMeshes/Bras.Bras": lambda: maillage("Bras", acier)}
ecrire(b"un"); s["_importer_dans"](fichier, D)
DISQUE[D + "/lampe/Materials/MonAcier.MonAcier"] = matiere("mon acier")
DISQUE[D + "/lampe/Materials/MonAcier.MonAcier"].asset_import_data = acier.asset_import_data
DISQUE[D + "/Perso/MaLampe.MaLampe"] = maillage("ma lampe", acier)
DISQUE["/Game/Modeles/lampe_rouge/a.a"] = maillage("voisin")
def disque(): return {c: o.nom for c, o in sorted(DISQUE.items())}
`;
  const AJOUTS = { '/Game/Modeles/lampe/Perso/MaLampe.MaLampe': 'ma lampe', '/Game/Modeles/lampe/lampe/Materials/MonAcier.MonAcier': 'mon acier', '/Game/Modeles/lampe_rouge/a.a': 'voisin' };

  it('un modèle changé remplace ses morceaux et ses matières, sans toucher à ce qui a été ajouté à la main', () => {
    const r = jouer(`${LAMPE}
neuf = matiere("Acier neuf")
A_IMPORTER["lampe.glb"] = {"lampe/Materials/Acier.Acier": lambda: neuf, "lampe/StaticMeshes/Mat.Mat": lambda: maillage("Mat neuf", neuf)}
ecrire(b"deux"); rendus = s["_importer_dans"](fichier, D)
print(json.dumps({"rendus": sorted(rendus), "disque": disque(), "lien": DISQUE[D + "/Perso/MaLampe.MaLampe"].static_materials[0].material_interface.nom}))`);
    expect(r).toEqual({
      rendus: ['/Game/Modeles/lampe/lampe/Materials/Acier.Acier', '/Game/Modeles/lampe/lampe/StaticMeshes/Mat.Mat'],
      disque: { ...AJOUTS, '/Game/Modeles/lampe/lampe/Materials/Acier.Acier': 'Acier neuf', '/Game/Modeles/lampe/lampe/StaticMeshes/Mat.Mat': 'Mat neuf' },
      lien: 'Acier neuf',
    });
  });

  it('un modèle inchangé n’est pas importé de nouveau, et un import raté remet tout en place', () => {
    const r = jouer(`${LAMPE}
avant = disque(); s["_importer_dans"](fichier, D); imports = len(IMPORTS); inchange = disque() == avant
A_IMPORTER.clear(); ecrire(b"casse"); s["_importer_dans"](fichier, D)
print(json.dumps({"imports": imports, "inchange": inchange, "apres_rate": disque() == avant, "alertes": len(ALERTES)}))`);
    expect(r).toEqual({ imports: 1, inchange: true, apres_rate: true, alertes: 1 });
  });

  it('un .gltf dont seule l’image voisine change est importé de nouveau', () => {
    const r = jouer(`
import tempfile
d = tempfile.mkdtemp(); g = os.path.join(d, "a.gltf")
json.dump({"images": [{"uri": "mon%20dessin.png"}], "buffers": [{"uri": "data:application/octet-stream;base64,AAAA"}]}, open(g, "w"))
def e(c): open(os.path.join(d, "mon dessin.png"), "wb").write(c); return charger(textes["jeu"])["_empreinte_modele"](g)
print(json.dumps([e(b"1") == e(b"1"), e(b"1") == e(b"2")]))`);
    expect(r).toEqual([true, false]);
  });

  it('deux modèles du même nom dans deux dossiers gardent chacun leur dossier, le même pour le script et pour le jeu', async () => {
    const { nomModele } = await import('../../src/cibles/unreal/modeles-python.js');
    const chemins = ['lampe.glb', './lampe.glb', 'lampe.gltf', 'ville/lampe.gltf', 'ville/lampe.glb', 'foret/lampe.glb', 'lampe-2.glb', 'été/lampe.glb', `${'long'.repeat(20)}a.glb`, `${'long'.repeat(20)}b.glb`];
    const noms = chemins.map((c) => nomModele(c));
    expect(noms[0]).toBe('lampe');
    expect(noms[1]).toBe('lampe');
    expect(new Set(noms).size).toBe(chemins.length - 1);
    for (const n of noms) expect(n).toMatch(/^[A-Za-z][A-Za-z0-9_]{0,47}$/);
    const python = jouer(`
chemins = ${JSON.stringify(chemins.map((c) => `Medias/modeles/${c.replace(/^\.\//, '')}`))}
print(json.dumps([[charger(textes[k])["_nom_modele"](c) for c in chemins] for k in ("projet", "jeu")]))`);
    expect(python).toEqual([noms, noms]);
  });
});

describe('cible Unreal — l’aperçu', () => {
  it('laisse passer de vraies images avant d’écrire l’image, puis rend la main une seule fois', () => {
    const r = jouer(`
s = charger(textes["apercu"])
journal = []
rappels = {}
unreal.AutomationLibrary = types.SimpleNamespace(finish_loading_before_screenshot=lambda: journal.append("pret"))
unreal.EditorPythonScripting = types.SimpleNamespace(set_keep_python_script_alive=lambda v: journal.append("vivant" if v else "fini"))
def poser(f): rappels["f"] = f; return "p"
unreal.register_slate_post_tick_callback = poser
unreal.unregister_slate_post_tick_callback = lambda p: rappels.pop("f")
s["_attendre_puis"](lambda: journal.append("capture"), lambda: journal.append("ecrit"), lambda: journal.append("range"))
debut = list(journal)
tours = 0
while "f" in rappels and tours < 1000: rappels["f"](0.016); tours += 1
print(json.dumps({"debut": debut, "captures": journal.count("capture"), "fin": journal[-3:], "pret": journal.count("pret"), "premier": journal[1], "tours": tours}))`) as Record<string, unknown>;
    expect(r.debut).toEqual(['vivant']);
    expect(r.captures as number).toBeGreaterThanOrEqual(30);
    expect(r.premier).toBe('pret');
    expect(r.pret).toBe(1);
    expect(r.fin).toEqual(['ecrit', 'range', 'fini']);
    expect(r.tours as number).toBeLessThan(300);
  });

  it('une capture qui échoue range, rend la main et le dit', () => {
    const r = jouer(`
s = charger(textes["apercu"])
journal = []; erreurs = []; rappels = {}
unreal.log_error = erreurs.append
unreal.AutomationLibrary = types.SimpleNamespace(finish_loading_before_screenshot=lambda: None)
unreal.EditorPythonScripting = types.SimpleNamespace(set_keep_python_script_alive=lambda v: journal.append("vivant" if v else "fini"))
unreal.register_slate_post_tick_callback = lambda f: rappels.setdefault("f", f) and "p"
unreal.unregister_slate_post_tick_callback = lambda p: rappels.pop("f")
def casser(): raise RuntimeError("plus de mémoire")
s["_attendre_puis"](casser, lambda: journal.append("ecrit"), lambda: journal.append("range"))
rappels["f"](0.016)
print(json.dumps({"journal": journal, "erreurs": erreurs, "reste": len(rappels)}))`) as Record<string, unknown>;
    expect(r.journal).toEqual(['vivant', 'range', 'fini']);
    expect((r.erreurs as string[]).join()).toContain('plus de mémoire');
    expect(r.reste).toBe(0);
  });
});
