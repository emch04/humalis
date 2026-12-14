/**
 * L'import des modèles glTF dans Unreal : le nom de leur dossier, et les fonctions Python communes aux deux scripts
 * d'éditeur (`construire_projet.py` pose le niveau, `construire_jeu.py` prépare ce que le jeu place lui-même).
 */
import { createHash } from 'node:crypto';
import { posix } from 'node:path';

/** Le nom d'actif Unreal d'un fichier ou d'un matériau : la règle de `_nom_actif` des scripts Python d'éditeur. */
export function nomActif(texte: string, prefixe = 'Actif'): string {
  let propre = texte.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (!propre || !/^[A-Za-z]/.test(propre)) propre = propre ? `${prefixe}_${propre}` : prefixe;
  return propre.slice(0, 48);
}

/**
 * Le nom du dossier d'un modèle : son nom de fichier quand il suffit à le désigner (« lampe.glb » → `lampe`), sinon ce
 * nom suivi d'une empreinte de son chemin, pour que « ville/lampe.glb » et « foret/lampe.glb » ne se mélangent pas.
 * La même règle que `_nom_modele` des scripts Python.
 */
export function nomModele(fichier: string): string {
  const chemin = posix.normalize(fichier.replace(/\\/g, '/')).replace(/\.[^./]+$/, '');
  const nom = nomActif(chemin.split('/').pop()!, 'Modele');
  return nom === chemin ? nom : `${nom.slice(0, 39)}_${createHash('sha256').update(chemin, 'utf8').digest('hex').slice(0, 8)}`;
}

/** À recopier après `import hashlib`, `json`, `os`, `urllib.parse`, `unreal` et `_nom_actif`. */
export const AIDES_MODELES_PY = `def _nom_modele(chemin_relatif):
    """Le dossier d'un modèle : son nom, suivi d'une empreinte du chemin quand le nom seul ne suffit pas."""
    chemin = os.path.splitext(chemin_relatif)[0]
    if not chemin.startswith("Medias/modeles/"):
        return _nom_actif(os.path.basename(chemin), "Modele")
    chemin = chemin[len("Medias/modeles/"):]
    nom = _nom_actif(os.path.basename(chemin), "Modele")
    return nom if nom == chemin else f"{nom[:39]}_{hashlib.sha256(chemin.encode('utf-8')).hexdigest()[:8]}"


def _importer_gltf_humalis(taches):
    """Importe des modèles glTF dans le repère de Humalis.

    Interchange range le z de glTF sur l'axe Y d'Unreal, quand Humalis (ses positions, ses rotations, la caméra) le
    range sur -X : un quart de tour en lacet, appliqué à toute la scène importée, remet chaque modèle dans le repère
    de Humalis. Le réglage d'Unreal n'est changé que le temps de l'import, et jamais enregistré.
    """
    pipeline = unreal.load_asset("/Interchange/Pipelines/DefaultGLTFAssetsPipeline")
    avant = pipeline.get_editor_property("import_offset_rotation") if pipeline is not None else None
    if pipeline is not None:
        pipeline.set_editor_property("import_offset_rotation", unreal.Rotator(pitch=0.0, yaw=90.0, roll=0.0))
    try:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(taches)
    finally:
        if pipeline is not None:
            pipeline.set_editor_property("import_offset_rotation", avant)


def _empreinte_modele(chemin_disque):
    """L'empreinte d'un modèle et des fichiers que nomme un .gltf : elle dit si le modèle a changé."""
    somme = hashlib.sha256(b"import 1")
    with open(chemin_disque, "rb") as f:
        contenu = f.read()
    somme.update(contenu)
    if chemin_disque.lower().endswith(".gltf"):
        gltf = json.loads(contenu.decode("utf-8-sig"))
        dossier = os.path.dirname(chemin_disque)
        for element in gltf.get("buffers", []) + gltf.get("images", []):
            voisin = os.path.join(dossier, urllib.parse.unquote(element.get("uri") or "data:"))
            if os.path.isfile(voisin):
                with open(voisin, "rb") as f:
                    somme.update(hashlib.sha256(f.read()).digest())
    return somme.hexdigest()


def _vient_d_un_modele(chemin, actif):
    """Vrai si cet actif est né, à cette place, de l'import d'un modèle de Medias/. Un actif ajouté ou dupliqué à la
    main ne l'est pas : Humalis ne le remplace pas et ne l'efface pas."""
    try:
        donnees = actif.get_editor_property("asset_import_data")
    except Exception:
        return False
    if not isinstance(donnees, unreal.InterchangeAssetImportData):
        return False
    if "/Medias/" not in donnees.script_get_first_filename().replace("\\\\", "/"):
        return False
    noeud = donnees.get_stored_factory_node(donnees.get_editor_property("node_unique_id"))
    return noeud is not None and noeud.get_custom_reference_object().export_text().lower() == str(chemin).lower()


def _importes(dest):
    """Les actifs de ce dossier nés d'un modèle : { chemin : actif }."""
    trouves = {}
    for chemin in unreal.EditorAssetLibrary.list_assets(dest, recursive=True, include_folder=False):
        actif = unreal.EditorAssetLibrary.load_asset(chemin)
        if actif is not None and _vient_d_un_modele(chemin, actif):
            trouves[str(chemin)] = actif
    return trouves


def _importer_dans(chemin_disque, dest):
    """Importe un modèle dans son dossier, et rend ses actifs.

    Un modèle qui n'a pas changé garde les siens. S'il a changé, ses maillages et ses animations sont remplacés, ses
    anciens morceaux s'en vont, et ses matières et ses images sont refaites : Unreal garderait sinon les anciennes.
    """
    lib = unreal.EditorAssetLibrary
    empreinte = _empreinte_modele(chemin_disque)
    avant = _importes(dest)
    if avant and all(lib.get_metadata_tag(a, "HumalisModele") == empreinte for a in avant.values()):
        return list(avant)

    de_cote = {}
    for chemin, actif in avant.items():
        if isinstance(actif, (unreal.MaterialInterface, unreal.Texture)):
            paquet = chemin.split(".")[0]
            if lib.rename_asset(paquet, paquet + "_HumalisAncien"):
                de_cote[paquet] = paquet + "_HumalisAncien"

    tache = unreal.AssetImportTask()
    tache.filename = chemin_disque
    tache.destination_path = dest
    tache.automated = True
    tache.replace_existing = True
    tache.save = True
    _importer_gltf_humalis([tache])
    cites = {str(c).lower() for c in tache.get_editor_property("imported_object_paths")}
    if not cites:
        unreal.log_warning(f"Humalis : rien n'a été importé depuis {os.path.basename(chemin_disque)}")
        for paquet, ancien in de_cote.items():
            lib.rename_asset(ancien, paquet)
        return list(_importes(dest))

    for paquet, ancien in de_cote.items():
        if lib.does_asset_exist(paquet):
            lib.consolidate_assets(lib.load_asset(paquet), [lib.load_asset(ancien)])
        if lib.does_asset_exist(ancien):
            lib.delete_asset(ancien)
    for chemin in avant:
        if chemin.split(".")[0] not in de_cote and chemin.lower() not in cites:
            lib.delete_asset(chemin)

    apres = _importes(dest)
    for actif in apres.values():
        lib.set_metadata_tag(actif, "HumalisModele", empreinte)
        lib.save_loaded_asset(actif, False)
    return list(apres)


def _matieres(mesh):
    return [c.material_interface for c in mesh.get_editor_property("static_materials") if c.material_interface is not None]


def _autoriser_usage(mesh, usage):
    """Dit à chaque matière du maillage qu'elle sert ainsi : sans cela, le jeu la remplace par un damier gris."""
    mel = unreal.MaterialEditingLibrary
    for matiere in _matieres(mesh):
        if mel.has_material_usage(matiere, usage):
            continue
        if isinstance(matiere, unreal.MaterialInstanceConstant):
            mel.set_material_usage_override(matiere, usage, True, True)
        else:
            mel.set_base_material_usage(matiere, usage, True)
        unreal.EditorAssetLibrary.save_loaded_asset(matiere, False)


def _autoriser_instances(mesh):
    _autoriser_usage(mesh, unreal.MaterialUsage.MATUSAGE_INSTANCED_STATIC_MESHES)


def _preparer_maillage(mesh):
    """Nanite pour un maillage opaque ; éteint pour les autres, car Unreal l'active dès l'import. Rend vrai avec Nanite."""
    opaques = (unreal.BlendMode.BLEND_OPAQUE, unreal.BlendMode.BLEND_MASKED)
    nanite = all(m.get_blend_mode() in opaques for m in _matieres(mesh))
    reglages = mesh.get_editor_property("nanite_settings")
    if reglages.enabled != nanite:
        reglages.enabled = nanite
        mesh.set_editor_property("nanite_settings", reglages)
        unreal.EditorAssetLibrary.save_loaded_asset(mesh, False)
    if nanite:
        _autoriser_usage(mesh, unreal.MaterialUsage.MATUSAGE_NANITE)
    return nanite


`;
