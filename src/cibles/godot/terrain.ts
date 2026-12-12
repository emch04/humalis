/**
 * Les terrains des scènes 3d dans Godot (`humalis_terrain.gd`, cible Godot, étape G6) : « terrain "vallee.png" a 0, 0, 0
 * de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" et materiau de pente "roche" ».
 *
 * Le terrain est le `.hterr` que la compilation a fait de l'image d'altitudes (src/ri/terrain.ts) : les mêmes altitudes
 * et les mêmes normales sur toutes les cibles. Le script est un outil (`@tool`) : un terrain écrit dans une scène se
 * construit aussi dans l'éditeur de Godot, où on le voit et le déplace.
 *
 * - Le maillage : la grille entière (un sommet par point de l'image), placée comme dans le moteur de Humalis, avec les
 *   normales du `.hterr` remises à l'échelle du terrain posé (construireTuilesTerrain) ; les UV vont de 0 à 1.
 * - La matière : le nuanceur de l'éclairage du moteur de Humalis (humalis_eclairage.gdshader, étape G7) : couleur ×
 *   image^2,2, métal et rugosité de la carte, relief, et le matériau de pente au-delà de 35° d'inclinaison, en plein à
 *   45° (facteurPenteHumalis) ; la lumière est celle du moteur.
 * - La hauteur en un point (« hauteur du terrain … a x, z ») : la lecture bilinéaire du moteur, en nombres de 64 bits.
 * - La forme de collision : la grille carrée que le moteur de Humalis donne à Jolt (rééchantillonnée de même), dans un
 *   `HeightMapShape3D` mis à l'échelle comme le `HeightFieldShape` du moteur.
 */
export const TERRAIN_GD = String.raw`@tool
## Produit par Humalis : un terrain, fait de l'image d'altitudes convertie à la compilation (.hterr). Il se construit aussi
## dans l'éditeur de Godot. Ses altitudes, ses normales, sa hauteur en un point et sa forme de collision sont celles du
## moteur de Humalis.
extends MeshInstance3D

## Le terrain converti (« res://terrains/vallee.png.hterr ») et sa place : le centre, la largeur (x), la profondeur (z),
## la hauteur (de l'altitude 0 à l'altitude 1 de l'image).
@export_file("*.hterr") var fichier := "":
	set(v):
		fichier = v
		_refaire()
@export var origine := Vector3.ZERO:
	set(v):
		origine = v
		_refaire()
@export var largeur := 100.0:
	set(v):
		largeur = v
		_refaire()
@export var profondeur := 100.0:
	set(v):
		profondeur = v
		_refaire()
@export var hauteur := 20.0:
	set(v):
		hauteur = v
		_refaire()
## La matière : le matériau de la page (couleur, metal, rugosite, texture, relief, carte_rugosite, repetition), celui de
## la pente (« pente »), et la couleur de la forme quand elle n'a pas de matériau.
@export var reglages := {}:
	set(v):
		if v == reglages:
			return
		reglages = v
		_matiere()

static var _lus := {}


func _ready() -> void:
	_refaire()
	_matiere()


# ─── Le terrain converti ─────────────────────────────────────────────────

## Relit un .hterr (src/ri/terrain.ts), une fois : ses dimensions, ses réglages par défaut, ses altitudes (0 à 1) et ses
## normales. Un dictionnaire vide s'il est absent ou illisible.
static func lire(chemin: String) -> Dictionary:
	if _lus.has(chemin):
		return _lus[chemin]
	var d := {}
	if chemin != "" and FileAccess.file_exists(chemin):
		var o := FileAccess.get_file_as_bytes(chemin)
		# « HTER » lu comme un entier petit-boutiste, version 1.
		if o.size() >= 12 and o.decode_u32(0) == 0x52455448 and o.decode_u32(4) == 1:
			var longueur := o.decode_u32(8)
			if longueur > 0 and longueur <= 1048576 and 12 + longueur <= o.size():
				var debut := 12 + longueur
				var json = JSON.parse_string(o.slice(12, debut).get_string_from_utf8())
				if typeof(json) == TYPE_DICTIONARY:
					var c_brut = json.get("colonnes", 0)
					var l_brut = json.get("lignes", 0)
					var ph_brut = json.get("hauteurs", null)
					var pn_brut = json.get("normales", null)
					var orig_brut = json.get("origineDefaut", [0, 0, 0])
					if (typeof(c_brut) == TYPE_INT or typeof(c_brut) == TYPE_FLOAT) and (typeof(l_brut) == TYPE_INT or typeof(l_brut) == TYPE_FLOAT) and is_finite(float(c_brut)) and is_finite(float(l_brut)) and typeof(ph_brut) == TYPE_ARRAY and ph_brut.size() >= 2 and typeof(pn_brut) == TYPE_ARRAY and pn_brut.size() >= 2 and typeof(orig_brut) == TYPE_ARRAY and orig_brut.size() >= 3:
						var colonnes := int(c_brut)
						var lignes := int(l_brut)
						var off_h_f := float(ph_brut[0]) if (typeof(ph_brut[0]) == TYPE_INT or typeof(ph_brut[0]) == TYPE_FLOAT) else -1.0
						var nb_h_f := float(ph_brut[1]) if (typeof(ph_brut[1]) == TYPE_INT or typeof(ph_brut[1]) == TYPE_FLOAT) else -1.0
						var off_n_f := float(pn_brut[0]) if (typeof(pn_brut[0]) == TYPE_INT or typeof(pn_brut[0]) == TYPE_FLOAT) else -1.0
						var nb_n_f := float(pn_brut[1]) if (typeof(pn_brut[1]) == TYPE_INT or typeof(pn_brut[1]) == TYPE_FLOAT) else -1.0
						var ok := colonnes >= 2 and colonnes <= 4096 and lignes >= 2 and lignes <= 4096
						ok = ok and is_finite(off_h_f) and is_finite(nb_h_f) and is_finite(off_n_f) and is_finite(nb_n_f)
						if ok:
							var total := colonnes * lignes
							var off_h := int(off_h_f)
							var nb_h := int(nb_h_f)
							var off_n := int(off_n_f)
							var nb_n := int(nb_n_f)
							ok = off_h >= 0 and off_h <= o.size() - debut and nb_h >= total and nb_h <= 16777216
							ok = ok and off_n >= 0 and off_n <= o.size() - debut and nb_n >= total * 3 and nb_n <= 50331648
							ok = ok and debut + off_h + nb_h * 4 <= o.size() and debut + off_n + nb_n * 4 <= o.size()
							var larg_raw = json.get("largeurDefaut", 100)
							var prof_raw = json.get("profondeurDefaut", 100)
							var haut_raw = json.get("hauteurDefaut", 20)
							var larg := float(larg_raw) if (typeof(larg_raw) == TYPE_INT or typeof(larg_raw) == TYPE_FLOAT) else NAN
							var prof := float(prof_raw) if (typeof(prof_raw) == TYPE_INT or typeof(prof_raw) == TYPE_FLOAT) else NAN
							var haut := float(haut_raw) if (typeof(haut_raw) == TYPE_INT or typeof(haut_raw) == TYPE_FLOAT) else NAN
							var ox := float(orig_brut[0]) if (typeof(orig_brut[0]) == TYPE_INT or typeof(orig_brut[0]) == TYPE_FLOAT) else NAN
							var oy := float(orig_brut[1]) if (typeof(orig_brut[1]) == TYPE_INT or typeof(orig_brut[1]) == TYPE_FLOAT) else NAN
							var oz := float(orig_brut[2]) if (typeof(orig_brut[2]) == TYPE_INT or typeof(orig_brut[2]) == TYPE_FLOAT) else NAN
							ok = ok and is_finite(larg) and larg > 0.0 and is_finite(prof) and prof > 0.0 and is_finite(haut) and haut > 0.0
							ok = ok and is_finite(ox) and is_finite(oy) and is_finite(oz)
							if ok:
								var hauteurs := o.slice(debut + off_h, debut + off_h + total * 4).to_float32_array()
								var normales := o.slice(debut + off_n, debut + off_n + total * 12).to_float32_array()
								for v in hauteurs:
									if not is_finite(v):
										ok = false
										break
								if ok:
									for v in normales:
										if not is_finite(v):
											ok = false
											break
								if ok:
									d = {
										"colonnes": colonnes, "lignes": lignes,
										"largeur": larg, "profondeur": prof, "hauteur": haut,
										"origine": [ox, oy, oz],
										"hauteurs": hauteurs,
										"normales": normales,
									}
	_lus[chemin] = d
	return d

## « hauteur du terrain … a x, z » : l'altitude exacte par lecture bilinéaire, 0 hors du terrain (hauteurBilineaire du
## moteur de Humalis). p : {ox, oy, oz, largeur, profondeur, hauteur}.
static func hauteur_en(t: Dictionary, p: Dictionary, x: float, z: float) -> float:
	if t.is_empty():
		return 0.0
	var cols: int = t.colonnes
	var rows: int = t.lignes
	var h: PackedFloat32Array = t.hauteurs
	if cols < 2 or rows < 2 or p.largeur <= 0.0 or p.profondeur <= 0.0:
		return 0.0
	var u: float = (x - (p.ox - p.largeur / 2.0)) / p.largeur
	var v: float = (z - (p.oz - p.profondeur / 2.0)) / p.profondeur
	if u < 0.0 or u > 1.0 or v < 0.0 or v > 1.0:
		return 0.0
	var fx := u * (cols - 1)
	var fz := v * (rows - 1)
	var x0 := mini(cols - 1, maxi(0, int(floorf(fx))))
	var z0 := mini(rows - 1, maxi(0, int(floorf(fz))))
	var x1 := mini(cols - 1, x0 + 1)
	var z1 := mini(rows - 1, z0 + 1)
	var tx := fx - x0
	var tz := fz - z0
	var h0: float = h[z0 * cols + x0] + (h[z0 * cols + x1] - h[z0 * cols + x0]) * tx
	var h1: float = h[z1 * cols + x0] + (h[z1 * cols + x1] - h[z1 * cols + x0]) * tx
	return p.oy + (h0 + (h1 - h0) * tz) * p.hauteur

## La forme de collision du terrain : la grille carrée que le moteur de Humalis donne à Jolt (côté en puissance de 2,
## rééchantillonnée de même quand l'image ne l'est pas), mise à l'échelle comme son HeightFieldShape.
static func collision(t: Dictionary, l: float, p: float, h: float) -> CollisionShape3D:
	var cols: int = t.colonnes
	var rows: int = t.lignes
	var hauteurs: PackedFloat32Array = t.hauteurs
	var n := cols
	var echantillons := hauteurs
	if cols != rows or cols < 2 or (cols & (cols - 1)) != 0:
		var p2 := 2
		var plus_grand := mini(256, maxi(cols, rows))
		while p2 < plus_grand:
			p2 <<= 1
		n = p2
		echantillons = PackedFloat32Array()
		echantillons.resize(n * n)
		for iz in n:
			var v := float(iz) / float(n - 1)
			var fz := v * (rows - 1)
			var z0 := mini(rows - 1, int(floorf(fz)))
			var z1 := mini(rows - 1, z0 + 1)
			var tz := fz - z0
			for ix in n:
				var u := float(ix) / float(n - 1)
				var fx := u * (cols - 1)
				var x0 := mini(cols - 1, int(floorf(fx)))
				var x1 := mini(cols - 1, x0 + 1)
				var tx := fx - x0
				var h0 := hauteurs[z0 * cols + x0] * (1.0 - tx) + hauteurs[z0 * cols + x1] * tx
				var h1 := hauteurs[z1 * cols + x0] * (1.0 - tx) + hauteurs[z1 * cols + x1] * tx
				echantillons[iz * n + ix] = h0 * (1.0 - tz) + h1 * tz
	var forme := HeightMapShape3D.new()
	forme.map_width = n
	forme.map_depth = n
	forme.map_data = echantillons
	var cs := CollisionShape3D.new()
	cs.shape = forme
	# Godot centre la grille et espace ses points d'un mètre : la mise à l'échelle donne la place du moteur de Humalis
	# (de -largeur/2 à +largeur/2, l'altitude 1 à la hauteur du terrain).
	cs.scale = Vector3(l / float(n - 1), h, p / float(n - 1))
	return cs


# ─── Le maillage ─────────────────────────────────────────────────────────

func _refaire() -> void:
	if not is_inside_tree():
		return
	var t := lire(fichier)
	if t.is_empty():
		mesh = null
		return
	var cols: int = t.colonnes
	var rows: int = t.lignes
	var hauteurs: PackedFloat32Array = t.hauteurs
	var normales: PackedFloat32Array = t.normales
	var l := maxf(0.1, largeur)
	var pr := maxf(0.1, profondeur)
	var ht := maxf(0.01, hauteur)
	# Les normales du .hterr sont celles du terrain à sa taille par défaut : remises à l'échelle du terrain posé.
	var sx: float = t.largeur / maxf(1e-6, l)
	var sy: float = ht / maxf(1e-6, t.hauteur)
	var sz: float = t.profondeur / maxf(1e-6, pr)
	var places := PackedVector3Array()
	var ns := PackedVector3Array()
	var tangentes := PackedFloat32Array()
	var uvs := PackedVector2Array()
	places.resize(cols * rows)
	ns.resize(cols * rows)
	uvs.resize(cols * rows)
	tangentes.resize(cols * rows * 4)
	for iz in rows:
		var v := float(iz) / float(rows - 1)
		for ix in cols:
			var u := float(ix) / float(cols - 1)
			var k := iz * cols + ix
			places[k] = Vector3(origine.x - l / 2.0 + u * l, origine.y + hauteurs[k] * ht, origine.z - pr / 2.0 + v * pr)
			var n := Vector3(normales[k * 3] * sx * sy, normales[k * 3 + 1], normales[k * 3 + 2] * sz * sy).normalized()
			ns[k] = n
			# La tangente suit +x (le sens des U), redressée sur la surface ; le signe donne le sens des V (+z).
			var tg := (Vector3.RIGHT - n * n.x).normalized()
			tangentes[k * 4] = tg.x
			tangentes[k * 4 + 1] = tg.y
			tangentes[k * 4 + 2] = tg.z
			tangentes[k * 4 + 3] = -1.0
			uvs[k] = Vector2(u, v)
	var indices := PackedInt32Array()
	indices.resize((cols - 1) * (rows - 1) * 6)
	var m := 0
	for iz in rows - 1:
		for ix in cols - 1:
			var a := iz * cols + ix
			var b := a + 1
			var c := a + cols
			var d := c + 1
			# Godot tient pour face avant un triangle tourné dans le sens des aiguilles d'une montre.
			indices[m] = a
			indices[m + 1] = b
			indices[m + 2] = c
			indices[m + 3] = b
			indices[m + 4] = d
			indices[m + 5] = c
			m += 6
	var tableaux := []
	tableaux.resize(Mesh.ARRAY_MAX)
	tableaux[Mesh.ARRAY_VERTEX] = places
	tableaux[Mesh.ARRAY_NORMAL] = ns
	tableaux[Mesh.ARRAY_TANGENT] = tangentes
	tableaux[Mesh.ARRAY_TEX_UV] = uvs
	tableaux[Mesh.ARRAY_INDEX] = indices
	var am := ArrayMesh.new()
	am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, tableaux)
	mesh = am
	_matiere()


# ─── La matière ──────────────────────────────────────────────────────────

## "#rrggbb" en couleur linéaire, comme le moteur de Humalis (chaque composante à la puissance 2,2).
static func _lineaire(c, defaut: Vector3) -> Vector3:
	if typeof(c) != TYPE_STRING:
		return defaut
	var t: String = c.trim_prefix("#")
	if t.length() == 3:
		t = t[0] + t[0] + t[1] + t[1] + t[2] + t[2]
	if t.length() != 6 or not t.is_valid_hex_number():
		return defaut
	var n := t.hex_to_int()
	return Vector3(pow(float((n >> 16) & 255) / 255.0, 2.2), pow(float((n >> 8) & 255) / 255.0, 2.2), pow(float(n & 255) / 255.0, 2.2))

static func _image(chemin) -> Texture2D:
	if typeof(chemin) != TYPE_STRING or chemin == "" or not (String(chemin).get_extension().to_lower() in ["png", "jpg", "jpeg", "webp", "ktx2"]) or not ResourceLoader.exists(chemin):
		return null
	var charge = load(chemin)
	return charge if charge is Texture2D else null

static func _nb(v, defaut: float) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return defaut

## Le matériau de la page posé sur le nuanceur de l'éclairage du moteur de Humalis (humalis_eclairage.gdshader), avec le
## suffixe « _pente » pour celui de la pente.
static func _poser(m: ShaderMaterial, mat, suffixe: String, couleur_forme) -> void:
	var r: Dictionary = mat if typeof(mat) == TYPE_DICTIONARY else {}
	var c := _lineaire(r.get("couleur") if not r.is_empty() else couleur_forme, Vector3(0.8, 0.8, 0.8))
	var prefixe := "matiere_" if suffixe == "" else ""
	if suffixe == "":
		m.set_shader_parameter("matiere_couleur", Vector4(c.x, c.y, c.z, 1.0))
	else:
		m.set_shader_parameter("couleur" + suffixe, c)
	m.set_shader_parameter(prefixe + "metal" + suffixe, _nb(r.get("metal"), 0.0))
	m.set_shader_parameter(prefixe + "rugosite" + suffixe, _nb(r.get("rugosite"), 0.5) if r.get("rugosite") != null else (1.0 if r.get("carte_rugosite") != null else 0.5))
	var repetition := _nb(r.get("repetition"), 1.0)
	if suffixe == "":
		m.set_shader_parameter("uv_echelle", Vector2(repetition, repetition))
	else:
		m.set_shader_parameter("repetition" + suffixe, repetition)
	m.set_shader_parameter("image" + suffixe, _image(r.get("texture")))
	m.set_shader_parameter("carte_rugosite" + suffixe, _image(r.get("carte_rugosite")))
	var relief := _image(r.get("relief"))
	m.set_shader_parameter("relief" + suffixe, relief)
	m.set_shader_parameter("relief_actif" + suffixe, relief != null)

func _matiere() -> void:
	if not is_inside_tree():
		return
	var nuanceur: Shader = load("res://humalis_eclairage.gdshader")
	var m := material_override as ShaderMaterial
	if m == null or m.shader != nuanceur:
		m = ShaderMaterial.new()
		m.shader = nuanceur
		material_override = m
	_poser(m, reglages.get("materiau"), "", reglages.get("couleur"))
	var pente = reglages.get("pente")
	m.set_shader_parameter("pente_active", typeof(pente) == TYPE_DICTIONARY)
	if typeof(pente) == TYPE_DICTIONARY:
		_poser(m, pente, "_pente", null)
	var sans_ombre: bool = reglages.get("sans_ombre", false)
	m.set_shader_parameter("recoit_ombre", not sans_ombre)
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if sans_ombre else GeometryInstance3D.SHADOW_CASTING_SETTING_ON
`;
