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
 * - La matière : un nuanceur qui suit celui du moteur (couleur × image^2,2, métal et rugosité de la carte, relief), et
 *   qui mêle le matériau de pente au-delà de 35° d'inclinaison, en plein à 45° (facteurPenteHumalis).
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
		# « HTER » lu comme un entier petit-boutiste.
		if o.size() >= 12 and o.decode_u32(0) == 0x52455448:
			var longueur := o.decode_u32(8)
			var debut := 12 + longueur
			var json = JSON.parse_string(o.slice(12, debut).get_string_from_utf8())
			if typeof(json) == TYPE_DICTIONARY:
				var colonnes := int(json.get("colonnes", 0))
				var lignes := int(json.get("lignes", 0))
				var plage_h: Array = json.get("hauteurs", [0, 0])
				var plage_n: Array = json.get("normales", [0, 0])
				var ok := colonnes >= 2 and lignes >= 2 and int(plage_h[1]) >= colonnes * lignes and int(plage_n[1]) >= colonnes * lignes * 3
				ok = ok and debut + int(plage_h[0]) + int(plage_h[1]) * 4 <= o.size() and debut + int(plage_n[0]) + int(plage_n[1]) * 4 <= o.size()
				if ok:
					var origine_defaut: Array = json.get("origineDefaut", [0, 0, 0])
					d = {
						"colonnes": colonnes, "lignes": lignes,
						"largeur": float(json.get("largeurDefaut", 100)), "profondeur": float(json.get("profondeurDefaut", 100)), "hauteur": float(json.get("hauteurDefaut", 20)),
						"origine": [float(origine_defaut[0]), float(origine_defaut[1]), float(origine_defaut[2])],
						"hauteurs": o.slice(debut + int(plage_h[0]), debut + int(plage_h[0]) + colonnes * lignes * 4).to_float32_array(),
						"normales": o.slice(debut + int(plage_n[0]), debut + int(plage_n[0]) + colonnes * lignes * 12).to_float32_array(),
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
	if typeof(chemin) != TYPE_STRING or chemin == "" or not ResourceLoader.exists(chemin):
		return null
	return load(chemin)

static func _nb(v, defaut: float) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return defaut

static var _nuanceur: Shader

## Le matériau de la page posé sur le nuanceur du terrain (avec le suffixe « _pente » pour celui de la pente).
static func _poser(m: ShaderMaterial, mat, suffixe: String, couleur_forme) -> void:
	var r: Dictionary = mat if typeof(mat) == TYPE_DICTIONARY else {}
	m.set_shader_parameter("couleur" + suffixe, _lineaire(r.get("couleur") if not r.is_empty() else couleur_forme, Vector3(0.8, 0.8, 0.8)))
	m.set_shader_parameter("metal" + suffixe, _nb(r.get("metal"), 0.0))
	m.set_shader_parameter("rugosite" + suffixe, _nb(r.get("rugosite"), 0.5) if r.get("rugosite") != null else (1.0 if r.get("carte_rugosite") != null else 0.5))
	m.set_shader_parameter("repetition" + suffixe, _nb(r.get("repetition"), 1.0))
	m.set_shader_parameter("image" + suffixe, _image(r.get("texture")))
	m.set_shader_parameter("carte_rugosite" + suffixe, _image(r.get("carte_rugosite")))
	var relief := _image(r.get("relief"))
	m.set_shader_parameter("relief" + suffixe, relief)
	m.set_shader_parameter("relief_actif" + suffixe, relief != null)

func _matiere() -> void:
	if not is_inside_tree():
		return
	if _nuanceur == null:
		_nuanceur = Shader.new()
		_nuanceur.code = NUANCEUR
	var m := material_override as ShaderMaterial
	if m == null or m.shader != _nuanceur:
		m = ShaderMaterial.new()
		m.shader = _nuanceur
		material_override = m
	_poser(m, reglages.get("materiau"), "", reglages.get("couleur"))
	var pente = reglages.get("pente")
	m.set_shader_parameter("pente_active", typeof(pente) == TYPE_DICTIONARY)
	if typeof(pente) == TYPE_DICTIONARY:
		_poser(m, pente, "_pente", null)
	var sans_ombre: bool = reglages.get("sans_ombre", false)
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if sans_ombre else GeometryInstance3D.SHADOW_CASTING_SETTING_ON

## Le nuanceur du terrain : celui du moteur de Humalis pour la matière (couleur × image^2,2, métal et rugosité de la carte,
## relief) et le mélange de pente (de 35° à 45° d'inclinaison) ; Godot fait la lumière.
const NUANCEUR := """shader_type spatial;
render_mode cull_back;

uniform vec3 couleur = vec3(0.8);
uniform float metal = 0.0;
uniform float rugosite = 0.5;
uniform float repetition = 1.0;
uniform sampler2D image : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D carte_rugosite : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D relief : hint_normal, filter_linear_mipmap, repeat_enable;
uniform bool relief_actif = false;
uniform bool pente_active = false;
uniform vec3 couleur_pente = vec3(0.8);
uniform float metal_pente = 0.0;
uniform float rugosite_pente = 0.5;
uniform float repetition_pente = 1.0;
uniform sampler2D image_pente : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D carte_rugosite_pente : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D relief_pente : hint_normal, filter_linear_mipmap, repeat_enable;
uniform bool relief_actif_pente = false;

varying vec3 normale_monde;

void vertex() {
	normale_monde = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
}

// La part de la pente (facteurPenteHumalis) : 0 sous 35° d'inclinaison, 1 au-delà de 45°, en douceur entre les deux.
float facteur_pente(vec3 n) {
	float ny = clamp(n.y, 0.0, 1.0);
	float t = clamp((0.819152 - ny) / 0.112045, 0.0, 1.0);
	return t * t * (3.0 - 2.0 * t);
}

void fragment() {
	vec2 uv1 = UV * max(repetition, 0.0001);
	vec3 base = couleur * pow(texture(image, uv1).rgb, vec3(2.2));
	vec4 mr1 = texture(carte_rugosite, uv1);
	float m = clamp(metal * mr1.b, 0.0, 1.0);
	float r = clamp(rugosite * mr1.g, 0.0, 1.0);
	vec3 carte_n = relief_actif ? texture(relief, uv1).rgb : vec3(0.5, 0.5, 1.0);
	if (pente_active) {
		float poids = facteur_pente(normale_monde);
		if (poids > 0.001) {
			vec2 uv2 = UV * max(repetition_pente, 0.0001);
			vec3 base2 = couleur_pente * pow(texture(image_pente, uv2).rgb, vec3(2.2));
			vec4 mr2 = texture(carte_rugosite_pente, uv2);
			base = mix(base, base2, vec3(poids));
			m = mix(m, clamp(metal_pente * mr2.b, 0.0, 1.0), poids);
			r = mix(r, clamp(rugosite_pente * mr2.g, 0.0, 1.0), poids);
			vec3 carte_n2 = relief_actif_pente ? texture(relief_pente, uv2).rgb : vec3(0.5, 0.5, 1.0);
			carte_n = mix(carte_n, carte_n2, vec3(poids));
		}
	}
	ALBEDO = base;
	METALLIC = m;
	ROUGHNESS = r;
	NORMAL_MAP = carte_n;
}
"""
`;
