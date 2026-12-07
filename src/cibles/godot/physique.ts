/**
 * La physique des scènes 3d dans Godot (`humalis_physique.gd`, cible Godot, étape G5), sur Jolt : le moteur physique
 * de Godot 4.6, le même que celui du moteur de Humalis (src/cibles/commun/physique-web.ts).
 *
 * Chaque règle suit le moteur de Humalis :
 * - à chaque dessin, les formes solides sont rapprochées de leurs corps (`synchroniser`) : une forme garde son corps
 *   tant que sa place est celle que le corps a écrite ; une forme déplacée par le programme reprend un corps libre de
 *   la même ligne (téléporté) ; les autres corps sont retirés, les formes restantes en créent ;
 * - un corps est relu dans sa fiche après chaque pas (`relire`), retrouvé par la place qu'il y avait écrite ;
 * - pousser, appliquer une force, conduire, deplacer, la vitesse, le rayon et « touche » le retrouvent de même.
 *
 * Les corps sont des nœuds natifs de Godot, rangés sous le nœud « Physique » de la scène : `RigidBody3D` (une forme
 * avec masse), `StaticBody3D` (un mur, le sol), `VehicleBody3D` et ses `VehicleWheel3D` (un véhicule),
 * `CharacterBody3D` (un personnage). Leurs formes de collision sont celles du moteur : les mêmes tailles, les mêmes
 * arrondis (la « marge » de Jolt), la même masse, le même amortissement, la même matière.
 *
 * Ce qui diffère, et que les essais mesurent : Godot ne montre pas le véhicule de Jolt (le `VehicleConstraint` et son
 * contrôleur à roues) ni son personnage virtuel ; le véhicule de Godot reçoit ici le couple d'un moteur, d'un
 * embrayage et d'une boîte réglés comme ceux de Jolt, et le personnage glisse par `move_and_slide`.
 */
export const PHYSIQUE_GD = String.raw`## Produit par Humalis : la physique des scènes 3d dans Godot, sur Jolt (le moteur physique de Godot 4.6, le même
## que celui du moteur de Humalis). Un corps est retrouvé par la place de sa fiche, et relu dans sa fiche après chaque
## pas ; pousser, appliquer une force, conduire, deplacer, la vitesse, le rayon et « touche » le retrouvent de même.
## Repère : des mètres, y vers le haut ; un véhicule avance vers +z (rotation 0) ; « rotation » (en degrés) est son cap.
extends RefCounted

const H = preload("res://humalis.gd")
const RAD := PI / 180.0
const PAS := 1.0 / 60.0
## Les couches de collision : les corps immobiles (le sol, les murs), et ceux qui bougent.
const FIXE := 1
const MOBILE := 2

## Un corps de la physique, et la forme de la scène qu'il porte.
class Corps:
	## La ligne de la forme (ou sa clé de répétition) et ce qui la distingue (taille, masse, matière).
	var cle := ""
	var sig := ""
	var genre := ""
	var role := ""
	## La place que le corps a écrite en dernier dans sa fiche (là où le programme la retrouve).
	var dernier := [0.0, 0.0, 0.0]
	## Le pas où la fiche a été relue (une fiche n'est relue qu'une fois par pas).
	var lu := -1
	var noeud: Node3D
	## Un véhicule : la hauteur de son centre au-dessus de sa place, ses roues, la commande de ce pas, son moteur.
	var y_centre := 0.0
	var roues: Array = []
	var attaches: Array = []
	var commande := [0.0, 0.0, 0.0]
	var avant_precedent := 1.0
	var moteur := {}
	## Un personnage : son élan, et le pas voulu pour cette image.
	var vitesse := [0.0, 0.0, 0.0]
	var voulu := [0.0, 0.0, 0.0]

## Le nœud « Physique », sous la racine de la scène : il porte les corps.
var noeud: Node3D
var corps: Array[Corps] = []
## Les pas faits (un par image, 60 par seconde).
var pas := 0
## La gravité de la scène, relue à chaque pas (m/s², vers le bas).
var gravite: Callable
var _g := NAN
## Le moteur des jeux 3d (tenu faiblement : il tient lui-même ce monde) ; il donne les scènes des modèles importés.
var _jeu: WeakRef
var _geometries := {}
## Les zones et les morceaux pas encore chargés (étape G6) : {x, y, z, r}. Un corps qui bouge et qui y entre attend,
## immobile, que le sol arrive (il ne tombe pas à travers un sol manquant), comme dans le moteur de Humalis.
var zones_non_chargees: Array = []


func _init(jeu, parent: Node, gravite_lue: Callable) -> void:
	_jeu = weakref(jeu)
	gravite = gravite_lue
	noeud = Node3D.new()
	noeud.name = "Physique"
	parent.add_child(noeud)


# ─── Les nombres et les rotations (64 bits, comme JavaScript) ─────────────

static func _nb(v, defaut := 0.0) -> float:
	if (typeof(v) == TYPE_FLOAT or typeof(v) == TYPE_INT) and is_finite(float(v)):
		return float(v)
	return defaut

## Une rotation en degrés, appliquée en y, puis x, puis z : un quaternion [x, y, z, w] (le même que le dessin).
static func quaternion_de(rx: float, ry: float, rz: float) -> Array:
	var q := func(axe: Array, a: float) -> Array:
		var s := H.sinus_js((a * RAD) / 2.0)
		return [axe[0] * s, axe[1] * s, axe[2] * s, H.cosinus_js((a * RAD) / 2.0)]
	var m := func(a: Array, b: Array) -> Array:
		return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
	return m.call(m.call(q.call([0.0, 1.0, 0.0], ry), q.call([1.0, 0.0, 0.0], rx)), q.call([0.0, 0.0, 1.0], rz))

## Le vecteur v tourné par le quaternion q.
static func tourner(q: Array, v: Array) -> Array:
	var x: float = q[0]
	var y: float = q[1]
	var z: float = q[2]
	var w: float = q[3]
	var tx: float = 2.0 * (y * v[2] - z * v[1])
	var ty: float = 2.0 * (z * v[0] - x * v[2])
	var tz: float = 2.0 * (x * v[1] - y * v[0])
	return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)]

## Le cap (en degrés) : l'angle de l'avant (+z) autour de y, 0 vers +z, 90 vers +x.
static func cap(q: Array) -> float:
	var a := tourner(q, [0.0, 0.0, 1.0])
	return H.arc_tangente2_js(a[0], a[2]) / RAD

static func _quaternion(q: Array) -> Quaternion:
	return Quaternion(q[0], q[1], q[2], q[3])

static func _vecteur(v: Array) -> Vector3:
	return Vector3(v[0], v[1], v[2])

## Math.hypot de JavaScript (V8) : chaque valeur divisée par la plus grande, sommée avec compensation (Kahan).
static func _hypot(a: float, b: float, c: float) -> float:
	var valeurs := [absf(a), absf(b), absf(c)]
	var plus_grande := 0.0
	var nan := false
	for v in valeurs:
		if is_inf(v):
			return INF
		if is_nan(v):
			nan = true
		elif v > plus_grande:
			plus_grande = v
	if nan:
		return NAN
	if plus_grande == 0.0:
		return 0.0
	var somme := 0.0
	var compensation := 0.0
	for v in valeurs:
		var n: float = v / plus_grande
		var terme := n * n - compensation
		var provisoire := somme + terme
		compensation = (provisoire - somme) - terme
		somme = provisoire
	return sqrt(somme) * plus_grande


# ─── Retrouver un corps ──────────────────────────────────────────────────

static func meme_place(c: Corps, f) -> bool:
	return typeof(f) == TYPE_DICTIONARY and c.dernier[0] == _nb(f.get("x")) and c.dernier[1] == _nb(f.get("y")) and c.dernier[2] == _nb(f.get("z"))

## Ce qui distingue deux corps d'une même ligne : changer sa taille, sa masse ou sa matière en crée un autre.
static func signature(f: Dictionary) -> String:
	var base := [f.forme, f.get("ph", ""), _nb(f.get("largeur"), 1.0), _nb(f.get("hauteur"), 1.0), _nb(f.get("profondeur"), 1.0), _nb(f.get("rayon"), 1.0), _nb(f.get("echelle"), 1.0), _nb(f.get("masse")), _nb(f.get("rebond")), _nb(f.get("frottement"), 0.5), f.get("modele", ""), f.get("roues", 0), _nb(f.get("rayon_roues")), f.get("terrain", "")]
	# Un corps immobile tourné autrement est recréé ; un corps qui bouge garde sa rotation (l'écrite n'est que la première).
	if f.get("ph") == "fixe":
		base.append_array([_nb(f.get("rx")), _nb(f.get("ry")), _nb(f.get("rz"))])
	return var_to_str(base)

## Le corps d'une fiche (pour la relire : un corps qui bouge, pas encore relu à ce pas), ou null.
func trouver(fiche, pour_relire := false) -> Corps:
	if typeof(fiche) != TYPE_DICTIONARY:
		return null
	for c in corps:
		if meme_place(c, fiche) and (not pour_relire or (c.role == "mobile" and c.lu != pas)):
			return c
	return null


# ─── Les formes de la scène et leurs corps ───────────────────────────────

## Les formes solides de la scène, à ce dessin : chacune retrouve son corps, ou en crée un.
func synchroniser(liste: Array) -> void:
	var formes := []
	for f in liste:
		if f.get("ph") != null:
			formes.append(f)
	var libres: Array[Corps] = corps.duplicate()
	var restent := []
	for f in formes:
		var s := signature(f)
		var trouve: Corps = null
		for c in libres:
			if c.cle == str(f.k) and c.sig == s and meme_place(c, f):
				trouve = c
				break
		if trouve != null:
			libres.erase(trouve)
			f["corps"] = trouve
		else:
			restent.append(f)
	var nouvelles := []
	for f in restent:
		var s := signature(f)
		var trouve: Corps = null
		for c in libres:
			if c.cle == str(f.k) and c.sig == s:
				trouve = c
				break
		if trouve != null:
			libres.erase(trouve)
			teleporter(trouve, f)
			f["corps"] = trouve
		else:
			nouvelles.append(f)
	for c in libres:
		retirer(c)
	for f in nouvelles:
		var c := creer(f)
		if c != null:
			corps.append(c)
			f["corps"] = c

## La place d'origine d'un corps (là où la forme se dessine) et son centre dans Jolt.
static func decalage(c: Corps) -> Array:
	return [0.0, c.y_centre, 0.0] if c.genre == "vehicule" else [0.0, 0.0, 0.0]

func teleporter(c: Corps, f: Dictionary) -> void:
	var place := [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
	if c.genre == "personnage":
		c.noeud.global_position = _vecteur(place)
	else:
		var q := quaternion_de(_nb(f.get("rx")), _nb(f.get("ry")), _nb(f.get("rz"))) if c.role == "fixe" else rotation(c)
		var d := tourner(q, decalage(c))
		c.noeud.global_transform = Transform3D(Basis(_quaternion(q)), Vector3(place[0] + d[0], place[1] + d[1], place[2] + d[2]))
		if c.noeud is RigidBody3D:
			c.noeud.sleeping = false
	c.dernier = place

func retirer(c: Corps) -> void:
	corps.erase(c)
	noeud.remove_child(c.noeud)
	c.noeud.queue_free()

## Une forme de collision, avec l'arrondi de Jolt (sa « marge », une fraction de son plus petit côté : voir project.godot).
static func _collision(forme: Shape3D, place := Vector3.ZERO) -> CollisionShape3D:
	var cs := CollisionShape3D.new()
	cs.shape = forme
	cs.position = place
	return cs

static func _boite(demi: Array, marge: float) -> BoxShape3D:
	var b := BoxShape3D.new()
	b.size = Vector3(demi[0] * 2.0, demi[1] * 2.0, demi[2] * 2.0)
	b.margin = marge
	return b

## Le corps d'une forme : un RigidBody3D (une masse), un StaticBody3D (un mur), un VehicleBody3D, un CharacterBody3D.
func creer(f: Dictionary) -> Corps:
	var place := [_nb(f.get("x")), _nb(f.get("y")), _nb(f.get("z"))]
	var e := _nb(f.get("echelle"), 1.0)
	var mobile: bool = f.ph == "mobile"
	var c := Corps.new()
	c.cle = str(f.k)
	c.sig = signature(f)
	c.genre = f.forme
	c.role = f.ph
	c.dernier = place
	if f.forme == "personnage":
		# Une capsule debout dont les pieds sont à sa place ; elle glisse le long des murs, monte les pentes douces.
		var h := maxf(0.5, _nb(f.get("hauteur"), 1.8))
		var r := minf(0.3, h / 4.0)
		var p := CharacterBody3D.new()
		var capsule := CapsuleShape3D.new()
		capsule.radius = r
		capsule.height = h
		p.add_child(_collision(capsule, Vector3(0.0, h / 2.0, 0.0)))
		p.floor_max_angle = 50.0 * RAD
		p.floor_snap_length = 0.5
		p.collision_layer = MOBILE
		p.collision_mask = FIXE | MOBILE
		p.name = "Personnage_%s" % c.cle
		noeud.add_child(p)
		p.global_position = _vecteur(place)
		c.noeud = p
		return c
	var q := quaternion_de(_nb(f.get("rx")), _nb(f.get("ry")), _nb(f.get("rz")))
	var centre := place
	var formes := []
	match f.forme:
		"cube":
			var d := [maxf(0.005, _nb(f.get("largeur"), 1.0) * e / 2.0), maxf(0.005, _nb(f.get("hauteur"), 1.0) * e / 2.0), maxf(0.005, _nb(f.get("profondeur"), 1.0) * e / 2.0)]
			formes.append(_collision(_boite(d, minf(0.05, 0.5 * minf(d[0], minf(d[1], d[2]))))))
		"sphere":
			var s := SphereShape3D.new()
			s.radius = maxf(0.005, _nb(f.get("rayon"), 1.0) * e)
			formes.append(_collision(s))
		"plan":
			# Un plan : une dalle de 10 cm sous sa surface.
			var d := [maxf(0.005, _nb(f.get("largeur"), 1.0) * e / 2.0), 0.05, maxf(0.005, _nb(f.get("profondeur"), 1.0) * e / 2.0)]
			formes.append(_collision(_boite(d, 0.02), Vector3(0.0, -0.05, 0.0)))
		"modele":
			var g = _geometrie(String(f.get("modele", "")))
			if g == null:
				return null
			if mobile:
				# Avec masse : son enveloppe (la plus petite forme convexe qui contient ses sommets).
				var enveloppe := ConvexPolygonShape3D.new()
				var points := PackedVector3Array()
				for v in g.points:
					points.append(v * e)
				enveloppe.points = points
				formes.append(_collision(enveloppe))
			else:
				# Sans masse : ses triangles.
				var triangles := ConcavePolygonShape3D.new()
				var faces := PackedVector3Array()
				for v in g.faces:
					faces.append(v * e)
				triangles.set_faces(faces)
				formes.append(_collision(triangles))
		"vehicule":
			return _creer_vehicule(f, c, place, q)
		"terrain":
			# Un terrain : la grille que le moteur de Humalis donne à Jolt (HeightFieldShape), centrée sur sa place.
			var T = load("res://humalis_terrain.gd")
			var t: Dictionary = T.lire(String(f.get("terrain", "")))
			if t.is_empty():
				return null
			formes.append(T.collision(t, maxf(0.1, _nb(f.get("largeur"), t.largeur)), maxf(0.1, _nb(f.get("profondeur"), t.profondeur)), maxf(0.01, _nb(f.get("hauteur"), t.hauteur))))
		_:
			return null
	var b: PhysicsBody3D
	if mobile:
		var rb := RigidBody3D.new()
		rb.mass = maxf(0.001, _nb(f.get("masse"), 1.0))
		# L'amortissement de Jolt (0,05), à la place de celui de Godot.
		rb.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
		rb.linear_damp = 0.05
		rb.angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
		rb.angular_damp = 0.05
		rb.contact_monitor = true
		rb.max_contacts_reported = 16
		b = rb
	else:
		b = StaticBody3D.new()
	var matiere := PhysicsMaterial.new()
	matiere.bounce = clampf(_nb(f.get("rebond")), 0.0, 1.0)
	matiere.friction = maxf(0.0, _nb(f.get("frottement"), 0.5))
	b.physics_material_override = matiere
	b.collision_layer = MOBILE if mobile else FIXE
	b.collision_mask = FIXE | MOBILE
	for cs in formes:
		b.add_child(cs)
	b.name = "%s_%s" % [String(f.forme).capitalize(), c.cle.replace("/", "_")]
	b.transform = Transform3D(Basis(_quaternion(q)), _vecteur(centre))
	noeud.add_child(b)
	c.noeud = b
	return c

## Les points et les triangles d'un modèle importé (dans son repère), lus une fois dans sa scène.
func _geometrie(chemin: String):
	if _geometries.has(chemin):
		return _geometries[chemin]
	var s = _jeu.get_ref()._scene_modele(chemin) if _jeu.get_ref() != null else null
	if s == null:
		_geometries[chemin] = null
		return null
	var modele: Node = s.instantiate()
	var g := {"points": PackedVector3Array(), "faces": PackedVector3Array()}
	var parcourir := func(n: Node, place: Transform3D, soi: Callable) -> void:
		for enfant in n.get_children():
			var ici: Transform3D = place * enfant.transform if enfant is Node3D else place
			if enfant is MeshInstance3D and enfant.mesh != null:
				for v in enfant.mesh.get_faces():
					g.faces.append(ici * v)
				for k in enfant.mesh.get_surface_count():
					for v in enfant.mesh.surface_get_arrays(k)[Mesh.ARRAY_VERTEX]:
						g.points.append(ici * v)
			soi.call(enfant, ici, soi)
	parcourir.call(modele, Transform3D.IDENTITY, parcourir)
	modele.free()
	_geometries[chemin] = g
	return g


# ─── Le véhicule ─────────────────────────────────────────────────────────

## Un véhicule : la caisse (la boîte de sa fiche, au-dessus des roues), le centre de masse abaissé, ses roues ; réglé
## comme le véhicule de Jolt du moteur de Humalis (suspension, direction, moteur, embrayage, boîte de vitesses).
func _creer_vehicule(f: Dictionary, c: Corps, place: Array, q: Array) -> Corps:
	var r := maxf(0.05, _nb(f.get("rayon_roues"), 0.35))
	var l := maxf(0.2, _nb(f.get("largeur"), 2.0))
	var h := maxf(r + 0.1, _nb(f.get("hauteur"), 1.4))
	var p := maxf(0.4, _nb(f.get("profondeur"), 4.0))
	var hy := (h - r) / 2.0
	var masse := maxf(0.001, _nb(f.get("masse"), 1200.0))
	c.y_centre = r + hy
	var v := VehicleBody3D.new()
	v.mass = masse
	v.center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
	v.center_of_mass = Vector3(0.0, -hy * 0.8, 0.0)
	v.linear_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	v.linear_damp = 0.05
	v.angular_damp_mode = RigidBody3D.DAMP_MODE_REPLACE
	v.angular_damp = 0.05
	v.contact_monitor = true
	v.max_contacts_reported = 16
	v.collision_layer = MOBILE
	v.collision_mask = FIXE | MOBILE
	var matiere := PhysicsMaterial.new()
	matiere.friction = maxf(0.0, _nb(f.get("frottement"), 0.5))
	matiere.bounce = clampf(_nb(f.get("rebond")), 0.0, 1.0)
	v.physics_material_override = matiere
	v.add_child(_collision(_boite([l / 2.0, hy, p / 2.0], 0.05)))
	var n := clampi(int(_nb(f.get("roues"), 4.0)), 2, 8)
	@warning_ignore("integer_division")
	var essieux := n / 2
	var largeur_roue := minf(0.4, l * 0.2)
	# La suspension de Jolt : un ressort de 1,5 Hz amorti à moitié, sur un quart de la masse par roue. Godot multiplie la
	# raideur et l'amortissement d'une roue par la masse du véhicule entier : (2π·1,5)² / roues, et 2π·1,5 / roues.
	var omega := 2.0 * PI * 1.5
	# Godot lance le rayon d'une roue d'un rayon de roue au-dessus de son attache et rapporte la distance trouvée à
	# la longueur de repos (VehicleBody3D._ray_cast) : la longueur qu'il lit vaut α·ℓ + (2α - 1)·r, α = (repos + r) /
	# (repos + 2r). Sa raideur est donc divisée par α, et sa course réglée pour que la suspension s'arrête, comme celle
	# de Jolt, à 5 cm de l'attache.
	var repos := 0.35
	var alpha := (repos + r) / (repos + 2.0 * r)
	for i in essieux:
		var z := 0.0 if essieux == 1 else (p / 2.0 - r * 1.3) - (float(i) * (p - r * 2.6)) / float(essieux - 1)
		for cote in [1.0, -1.0]:
			var w := VehicleWheel3D.new()
			# Le haut de la suspension : 20 cm au-dessus du centre de la roue au repos (au ras du sol).
			w.position = Vector3(cote * (l / 2.0 - largeur_roue / 2.0), r - c.y_centre + 0.2, z)
			w.wheel_radius = r
			w.wheel_rest_length = repos
			w.suspension_travel = repos - (alpha * 0.05 + (2.0 * alpha - 1.0) * r)
			w.suspension_stiffness = omega * omega / float(n) / alpha
			w.damping_compression = omega / float(n)
			w.damping_relaxation = omega / float(n)
			w.suspension_max_force = masse * 100.0
			w.use_as_steering = i == 0
			w.use_as_traction = true
			# Les pneus sont ceux de Jolt (_pas_du_vehicule) : Godot ne garde que la suspension.
			w.wheel_friction_slip = 0.0
			w.name = "Roue_%d" % (v.get_child_count() - 1)
			v.add_child(w)
			c.roues.append(w)
			c.attaches.append(w.position)
	v.name = "Vehicule_%s" % c.cle.replace("/", "_")
	var d := tourner(q, [0.0, c.y_centre, 0.0])
	v.transform = Transform3D(Basis(_quaternion(q)), Vector3(place[0] + d[0], place[1] + d[1], place[2] + d[2]))
	noeud.add_child(v)
	c.noeud = v
	c.moteur = {"tours": 1000.0, "rapport": 0, "changement": 0.0, "embrayage": 0.0, "latence": 0.0, "friction": 1.0, "omegas": [], "lambdas": [], "pas_fait": false}
	for cle in ["omegas", "lambdas"]:
		c.moteur[cle].resize(c.roues.size())
		c.moteur[cle].fill(0.0)
	return c


# ─── Lire un corps ───────────────────────────────────────────────────────

func rotation(c: Corps) -> Array:
	if c.genre == "personnage":
		return [0.0, 0.0, 0.0, 1.0]
	var q: Quaternion = c.noeud.global_transform.basis.get_rotation_quaternion()
	return [q.x, q.y, q.z, q.w]

## L'état d'un corps : sa place d'origine, sa vitesse, son cap, au sol ou non (les champs d'une fiche).
func lire(c: Corps) -> Dictionary:
	var place: Array
	var vitesse: Vector3
	var q := [0.0, 0.0, 0.0, 1.0]
	var au_sol := false
	if c.genre == "personnage":
		var pp: Vector3 = c.noeud.global_position
		place = [pp.x, pp.y, pp.z]
		vitesse = c.noeud.velocity
		au_sol = c.noeud.is_on_floor()
	else:
		var o: Vector3 = c.noeud.global_transform.origin
		q = rotation(c)
		var d := tourner(q, decalage(c))
		place = [float(o.x) - d[0], float(o.y) - d[1], float(o.z) - d[2]]
		vitesse = c.noeud.linear_velocity if c.noeud is RigidBody3D else Vector3.ZERO
		for w in c.roues:
			if w.is_in_contact():
				au_sol = true
	return {"x": place[0], "y": place[1], "z": place[2], "vitesseX": float(vitesse.x), "vitesseY": float(vitesse.y), "vitesseZ": float(vitesse.z), "rotation": cap(q), "auSol": au_sol, "q": q}

## La fiche, relue dans son corps : les champs donnés (x, y, z, vitesseX…, rotation, auSol : les noms des champs dans
## une fiche de GDScript) prennent leur nouvelle valeur.
func relire(fiche, champs: Array):
	var c := trouver(fiche, true)
	if c == null:
		return fiche
	var etat := lire(c)
	c.dernier = [etat.x, etat.y, etat.z]
	c.lu = pas
	var r: Dictionary = fiche.duplicate()
	for k in champs:
		if etat.has(k):
			r[k] = etat[k]
	return r

func relire_liste(liste, champs: Array):
	if typeof(liste) != TYPE_ARRAY:
		return liste
	var r := []
	for f in liste:
		r.append(relire(f, champs))
	return r

## La rotation d'une forme qui suit son corps (pour la dessiner), ou null.
func orientation(f: Dictionary):
	var c = f.get("corps")
	if c == null or c.role != "mobile" or c.genre == "personnage" or not corps.has(c):
		return null
	return rotation(c)


# ─── Le pas ──────────────────────────────────────────────────────────────

## Le pas de la physique, en tête de « a chaque image » : la gravité de la scène, puis les personnages (le monde de
## Godot avance de lui-même, 60 fois par seconde, entre deux images).
func avancer() -> void:
	pas += 1
	var g := _nb(gravite.call(), 9.81)
	if g != _g:
		_g = g
		PhysicsServer3D.area_set_param(noeud.get_world_3d().space, PhysicsServer3D.AREA_PARAM_GRAVITY, g)
	for c in corps:
		if c.role == "mobile" and _dans_une_zone_non_chargee(c.noeud.global_position):
			# Une zone pas encore chargée : le corps attend, immobile, que son sol arrive.
			if c.genre == "personnage":
				c.vitesse = [0.0, 0.0, 0.0]
				c.voulu = [0.0, 0.0, 0.0]
				(c.noeud as CharacterBody3D).velocity = Vector3.ZERO
			elif c.noeud is RigidBody3D:
				var rb: RigidBody3D = c.noeud
				rb.linear_velocity = Vector3.ZERO
				rb.angular_velocity = Vector3.ZERO
				rb.freeze = true
				if c.genre == "vehicule":
					c.commande = [0.0, 0.0, 0.0]
			continue
		if c.noeud is RigidBody3D and c.noeud.freeze and c.role == "mobile":
			c.noeud.freeze = false
		if c.genre == "personnage":
			_avancer_personnage(c, g)
		elif c.genre == "vehicule":
			# La commande ne sert qu'un pas : elle revient à zéro, jusqu'au prochain « conduire » ; le véhicule fera son
			# pas après le dessin de cette image (apres_le_dessin).
			c.moteur.pas_fait = false
			c.commande = [0.0, 0.0, 0.0]
			_conduire(c)

## Le moteur, l'embrayage, la boîte automatique et les roues du véhicule de Jolt (VehicleEngine, VehicleTransmission,
## WheeledVehicleController), avec ses réglages par défaut : 500 N·m pour 1 500 kg, de 1 000 à 6 000 tours par minute,
## cinq rapports et une marche arrière, un différentiel de 3,42, des roues de 0,9 kg·m². Chaque pas, comme Jolt :
## l'embrayage lie le moteur aux roues (Euler implicite), puis le pneu rapproche la roue du sol, d'une poussée bornée
## par le frottement (la courbe de glissement de Jolt, combinée au frottement du sol). La poussée va aux roues de Godot.
const COUPLE_NORMALISE := [[0.0, 0.8], [0.66, 1.0], [1.0, 0.8]]
const GLISSEMENT := [[0.0, 0.0], [0.06, 1.2], [0.2, 1.0]]
const GLISSEMENT_LATERAL := [[0.0, 0.0], [3.0, 1.2], [20.0, 1.0]]
const RAPPORTS := [2.66, 1.78, 1.3, 1.0, 0.74]
const MARCHE_ARRIERE := -2.9
const DIFFERENTIEL := 3.42
const TOURS_MIN := 1000.0
const TOURS_MAX := 6000.0
const TOURS_VERS_OMEGA := 2.0 * PI / 60.0
const INERTIE_MOTEUR := 0.5
const AMORTI_MOTEUR := 0.2
const INERTIE_ROUE := 0.9
const AMORTI_ROUE := 0.2
const FORCE_EMBRAYAGE := 10.0
## Le frein de Jolt : 1 500 N·m par roue.
const COUPLE_FREIN := 1500.0

static func _courbe(points: Array, x: float) -> float:
	if x <= points[0][0]:
		return points[0][1]
	for i in range(1, points.size()):
		if x <= points[i][0]:
			var a: Array = points[i - 1]
			var b: Array = points[i]
			return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])
	return points[points.size() - 1][1]

## La vitesse du véhicule vers son avant (+z), en m/s.
static func _vitesse_avant(v: VehicleBody3D) -> float:
	return (v.global_transform.basis.inverse() * v.linear_velocity).z

## Le rapport engagé (0 : point mort, < 0 : marche arrière).
static func _rapport(m: Dictionary) -> float:
	var r: int = m.rapport
	if r == 0:
		return 0.0
	return RAPPORTS[r - 1] if r > 0 else MARCHE_ARRIERE

## La boîte automatique de Jolt : un rapport selon le sens voulu et le régime ; un changement coupe l'embrayage,
## qui revient peu à peu, puis la boîte attend avant de changer encore.
static func _boite_de_vitesses(m: Dictionary, avant: float, peut_monter: bool) -> void:
	var ancien: int = m.rapport
	if m.rapport == 0 or avant * float(m.rapport) < 0.0:
		m.rapport = 1 if avant > 0.0 else (-1 if avant < 0.0 else 0)
	elif m.latence == 0.0:
		if peut_monter and m.tours > 4000.0:
			if m.rapport < 0:
				m.rapport = maxi(m.rapport - 1, -1)
			else:
				m.rapport = mini(m.rapport + 1, RAPPORTS.size())
		elif m.tours < 2000.0:
			if m.rapport < 0:
				m.rapport = mini(m.rapport + 1, -1 if avant != 0.0 else 0)
			else:
				m.rapport = maxi(m.rapport - 1, 1 if avant != 0.0 else 0)
	if ancien != m.rapport:
		m.changement = 0.5 if ancien != 0 else 0.0
		m.embrayage = 0.3
		m.latence = 0.5
		m.friction = 0.0
	elif m.changement > 0.0:
		m.changement = maxf(0.0, m.changement - PAS)
		m.friction = 0.0
	elif m.embrayage > 0.0:
		m.embrayage = maxf(0.0, m.embrayage - PAS)
		m.friction = 1.0 - m.embrayage / 0.3
	else:
		m.friction = 1.0
		m.latence = maxf(0.0, m.latence - PAS)

## Résout a·x = b (Gauss, pivot partiel) : un petit système, celui du moteur et des roues.
static func _resoudre(a: Array, b: Array) -> Array:
	var n := b.size()
	for i in n:
		var p := i
		for k in range(i + 1, n):
			if absf(a[k][i]) > absf(a[p][i]):
				p = k
		var ligne: Array = a[i]
		a[i] = a[p]
		a[p] = ligne
		var t: float = b[i]
		b[i] = b[p]
		b[p] = t
		for k in range(i + 1, n):
			var f: float = a[k][i] / a[i][i]
			for j in range(i, n):
				a[k][j] -= f * a[i][j]
			b[k] -= f * b[i]
	var x := []
	x.resize(n)
	for i in range(n - 1, -1, -1):
		var somme: float = b[i]
		for j in range(i + 1, n):
			somme -= a[i][j] * x[j]
		x[i] = somme / a[i][i]
	return x

## Le centre de masse d'un corps, dans le monde (Godot le donne depuis l'origine du corps).
static func _centre(etat: PhysicsDirectBodyState3D) -> Vector3:
	return etat.transform.origin + etat.center_of_mass

## La masse que voit une poussée d'un corps au point p, dans la direction d.
static func _masse_vue(etat: PhysicsDirectBodyState3D, p: Vector3, d: Vector3) -> float:
	var bras := (p - _centre(etat)).cross(d)
	return 1.0 / (etat.inverse_mass + bras.dot(etat.inverse_inertia_tensor * bras))

## Un pas du véhicule, avec la commande de ce pas, dans l'ordre de Jolt (WheeledVehicleController::PostCollide) : le
## glissement des roues, le moteur et les roues liés par l'embrayage, la boîte, les freins ; puis la poussée de chaque
## pneu sur le sol, posée sur le véhicule pour le pas du monde qui suit.
func _pas_du_vehicule(c: Corps) -> void:
	var v: VehicleBody3D = c.noeud
	var etat := PhysicsServer3D.body_get_direct_state(v.get_rid())
	if etat == null:
		return
	var m := c.moteur
	var avant: float = c.commande[0]
	var frein: float = c.commande[2]
	var n := c.roues.size()
	var omegas: Array = m.omegas
	var lambdas: Array = m.lambdas
	# Les pneus : pour chaque roue au sol, son appui (la force de sa suspension), sa direction, son glissement.
	var contacts := []
	var lin := etat.linear_velocity
	var ang := etat.angular_velocity
	var base := v.global_transform.basis
	var haut := base * Vector3.UP
	var glissements := []
	glissements.resize(n)
	glissements.fill(-1.0)
	for i in n:
		var w: VehicleWheel3D = c.roues[i]
		if not w.is_in_contact():
			continue
		var normale := w.get_contact_normal()
		var p := w.get_contact_point()
		var r := w.wheel_radius
		# L'appui : la suspension de Godot (voir _creer_vehicule) à la longueur que Godot lit.
		var attache: Vector3 = v.global_transform * c.attaches[i]
		var x_sol := (attache - p).dot(haut)
		var lue := (x_sol + r) * (w.wheel_rest_length + r) / (w.wheel_rest_length + 2.0 * r) - r
		var appui := maxf(0.0, w.suspension_stiffness * v.mass * (w.wheel_rest_length - lue))
		var devant := (base * Basis(Vector3.UP, w.steering) * Vector3(0.0, 0.0, 1.0))
		devant = (devant - normale * devant.dot(normale)).normalized()
		var cote := normale.cross(devant).normalized()
		var corps_touche := w.get_contact_body()
		var sol := 0.5
		if corps_touche is PhysicsBody3D and corps_touche.physics_material_override != null:
			sol = corps_touche.physics_material_override.friction
		var vp: Vector3 = lin + ang.cross(p - _centre(etat))
		var v_long := vp.dot(devant)
		var v_lat := vp.dot(cote)
		var omega_r: float = omegas[i]
		var glissement := absf((omega_r * r - v_long) / (signf(v_long) * maxf(1e-3, absf(v_long)) if v_long != 0.0 else 1e-3))
		glissements[i] = glissement
		var vitesse_au_sol := sqrt(v_long * v_long + v_lat * v_lat)
		var angle := 0.0 if vitesse_au_sol < 1e-3 else rad_to_deg(acos(clampf(absf(v_long) / vitesse_au_sol, 0.0, 1.0)))
		contacts.append({"i": i, "p": p, "r": r, "devant": devant, "cote": cote, "long": 0.0, "lat": 0.0,
			"m_long": _masse_vue(etat, p, devant), "m_lat": _masse_vue(etat, p, cote),
			"max_long": sqrt(_courbe(GLISSEMENT, glissement) * sol) * appui * PAS,
			"max_lat": sqrt(_courbe(GLISSEMENT_LATERAL, angle) * sol) * appui * PAS})
	# Le moteur et les roues, liés par l'embrayage : l'équation implicite de Jolt. Chaque roue au sol y sent le sol par
	# la poussée du pas d'avant (elle sera vraiment posée par les pneus, plus bas).
	var tours_avant: float = m.tours
	var rapport := _rapport(m) * DIFFERENTIEL
	var friction: float = m.friction
	var serrage := FORCE_EMBRAYAGE * friction if rapport != 0.0 else 0.0
	var omega_e := tours_avant * TOURS_VERS_OMEGA * maxf(0.0, 1.0 - AMORTI_MOTEUR * PAS)
	var fraction := clampf((omega_e / TOURS_VERS_OMEGA - TOURS_MIN) / (TOURS_MAX - TOURS_MIN), 0.0, 1.0)
	var couple_moteur := absf(avant) * friction * 500.0 * maxf(0.2, v.mass / 1500.0) * _courbe(COUPLE_NORMALISE, fraction)
	var estimes := []
	estimes.resize(n)
	estimes.fill(0.0)
	if rapport != 0.0:
		var a := []
		var b := []
		var k_r := PAS * serrage * rapport / float(n) / INERTIE_ROUE
		for i in n:
			var ligne := []
			ligne.resize(n + 1)
			for j in n:
				ligne[j] = k_r * rapport / float(n) + (1.0 if i == j else 0.0)
			ligne[n] = -k_r
			a.append(ligne)
			var w: VehicleWheel3D = c.roues[i]
			if w.is_in_contact():
				estimes[i] = float(lambdas[i]) * w.wheel_radius
			b.append(float(omegas[i]) - float(estimes[i]) / INERTIE_ROUE)
		var ligne_moteur := []
		ligne_moteur.resize(n + 1)
		for j in n:
			ligne_moteur[j] = -PAS * serrage / INERTIE_MOTEUR * rapport / float(n)
		ligne_moteur[n] = 1.0 + PAS * serrage / INERTIE_MOTEUR
		a.append(ligne_moteur)
		b.append(omega_e + couple_moteur * PAS / INERTIE_MOTEUR)
		var x := _resoudre(a, b)
		for i in n:
			omegas[i] = float(x[i]) + float(estimes[i]) / INERTIE_ROUE
		m.tours = clampf(float(x[n]) / TOURS_VERS_OMEGA, TOURS_MIN, TOURS_MAX)
	else:
		# Au point mort : tout le couple fait tourner le moteur.
		m.tours = clampf((omega_e + couple_moteur * PAS / INERTIE_MOTEUR) / TOURS_VERS_OMEGA, TOURS_MIN, TOURS_MAX)
	# La boîte : un rapport de plus seulement si aucune roue ne patine et que le régime monte.
	var patine := false
	for i in n:
		patine = patine or float(glissements[i]) < 0.0 or float(glissements[i]) > 0.1
	_boite_de_vitesses(m, avant, not patine and float(m.tours) >= tours_avant)
	# Les freins : un couple qui arrête la roue (bloquée s'il suffit).
	if frein > 0.0:
		for i in n:
			var w := float(omegas[i])
			var arret := frein * COUPLE_FREIN * PAS / INERTIE_ROUE
			omegas[i] = 0.0 if absf(w) <= arret else w - signf(w) * arret
	# Les poussées, cherchées pas à pas comme le fait le solveur de Jolt (10 passes), bornées par le frottement.
	for _passe in 10:
		for k in contacts:
			var rel: Vector3 = k.p - _centre(etat)
			var vp: Vector3 = lin + ang.cross(rel)
			# En long : la roue et le sol se rapprochent (la roue tourne aussi).
			var r: float = k.r
			var omega_r: float = omegas[k.i]
			var m_long := 1.0 / (1.0 / float(k.m_long) + r * r / INERTIE_ROUE)
			var voulu_long: float = k.long + (omega_r * r - vp.dot(k.devant)) * m_long
			voulu_long = clampf(voulu_long, -k.max_long, k.max_long)
			var d_long: float = voulu_long - k.long
			k.long = voulu_long
			omegas[k.i] = omega_r - d_long * r / INERTIE_ROUE
			# En travers : le pneu ne glisse pas de côté, tant que le frottement le permet.
			var voulu_lat: float = k.lat - vp.dot(k.cote) * float(k.m_lat)
			voulu_lat = clampf(voulu_lat, -k.max_lat, k.max_lat)
			var d_lat: float = voulu_lat - k.lat
			k.lat = voulu_lat
			var impulsion: Vector3 = k.devant * d_long + k.cote * d_lat
			lin += impulsion * etat.inverse_mass
			ang += etat.inverse_inertia_tensor * rel.cross(impulsion)
	m.omegas = omegas
	lambdas.fill(0.0)
	for k in contacts:
		lambdas[k.i] = k.long
	m.lambdas = lambdas
	for k in contacts:
		v.apply_force((k.devant * float(k.long) + k.cote * float(k.lat)) / PAS, k.p - v.global_position)

## La commande de ce pas : la direction des roues ; repartir en sens inverse freine d'abord, jusqu'à l'arrêt.
func _conduire(c: Corps) -> void:
	var v: VehicleBody3D = c.noeud
	var avant: float = c.commande[0]
	var droite: float = c.commande[1]
	var frein: float = c.commande[2]
	if c.avant_precedent * avant < 0.0:
		var va := _vitesse_avant(v)
		if (avant > 0.0 and va < -0.1) or (avant < 0.0 and va > 0.1):
			avant = 0.0
			frein = 1.0
		else:
			c.avant_precedent = avant
	c.commande = [avant, droite, frein]
	if avant != 0.0 or droite != 0.0 or frein != 0.0:
		v.sleeping = false
	for w: VehicleWheel3D in c.roues:
		# Les premières roues tournent de 30° au plus (vers la droite pour une direction positive).
		w.steering = -droite * 30.0 * RAD if w.use_as_steering else 0.0

## Après chaque dessin : chaque véhicule fait son pas (une seule fois par image), avec la commande de l'image.
func apres_le_dessin() -> void:
	for c in corps:
		if c.genre == "vehicule" and not c.moteur.pas_fait:
			c.moteur.pas_fait = true
			_pas_du_vehicule(c)

func _avancer_personnage(c: Corps, g: float) -> void:
	var p: CharacterBody3D = c.noeud
	# L'élan gardé : la pesanteur en l'air, freiné au sol.
	if p.is_on_floor() and c.vitesse[1] <= 0.0:
		c.vitesse = [c.vitesse[0] * 0.8, 0.0, c.vitesse[2] * 0.8]
	else:
		c.vitesse[1] -= g * PAS
	p.velocity = Vector3(c.vitesse[0] + c.voulu[0] / PAS, c.vitesse[1] + c.voulu[1] / PAS, c.vitesse[2] + c.voulu[2] / PAS)
	var voulu := Vector3(p.velocity.x, 0.0, p.velocity.z) * PAS
	var depart := p.global_position
	var au_sol_avant := p.is_on_floor()
	p.move_and_slide()
	# Les marches, comme le personnage de Jolt (CharacterVirtual::WalkStairs) : arrêté par une paroi raide en marchant,
	# il monte de 40 cm au plus, avance de ce qui lui restait, puis redescend sur une marche où il tient.
	if (au_sol_avant or p.is_on_floor()) and p.is_on_wall() and voulu.length() > 1e-4:
		var fait := p.global_position - depart
		fait.y = 0.0
		var reste := voulu - voulu.normalized() * fait.dot(voulu.normalized())
		if reste.length() >= 0.02:
			_monter_une_marche(p, reste)
	c.voulu = [0.0, 0.0, 0.0]

## Monter une marche : lever (40 cm au plus), avancer, redescendre ; gardé seulement si le pied se pose sur un sol où
## l'on tient (pas plus raide que 50°) et que le personnage a avancé d'au moins 2 cm.
static func _monter_une_marche(p: CharacterBody3D, reste: Vector3) -> void:
	var essai := p.global_transform
	var choc := KinematicCollision3D.new()
	var leve := 0.4
	if p.test_move(essai, Vector3(0.0, leve, 0.0), choc):
		leve = choc.get_travel().y
	if leve <= 0.0:
		return
	essai.origin.y += leve
	var avance := reste
	choc = KinematicCollision3D.new()
	if p.test_move(essai, reste, choc):
		avance = choc.get_travel()
	if Vector3(avance.x, 0.0, avance.z).length() < 0.02:
		return
	var leve_avant := essai
	essai.origin += avance
	choc = KinematicCollision3D.new()
	if not p.test_move(essai, Vector3(0.0, -leve, 0.0), choc):
		return
	if choc.get_normal().angle_to(Vector3.UP) > p.floor_max_angle:
		# Le pied touche l'arête de la marche (une pente trop raide) : comme Jolt, on regarde 15 cm plus loin ; si le sol
		# y est praticable, le pas est gardé.
		var plus_loin := leve_avant
		var vers := reste.normalized() * 0.15
		var choc_loin := KinematicCollision3D.new()
		if p.test_move(plus_loin, vers, choc_loin):
			vers = choc_loin.get_travel()
		if Vector3(vers.x, 0.0, vers.z).length() <= Vector3(avance.x, 0.0, avance.z).length() + 0.02:
			return
		plus_loin.origin += vers
		choc_loin = KinematicCollision3D.new()
		if not p.test_move(plus_loin, Vector3(0.0, -leve, 0.0), choc_loin):
			return
		if choc_loin.get_normal().angle_to(Vector3.UP) > p.floor_max_angle:
			return
	essai.origin += choc.get_travel()
	p.global_transform = essai


# ─── Ce que le programme demande ─────────────────────────────────────────

## « pousser caisse de 0, 6, 0 » : la vitesse ajoutée d'un coup, en m/s.
func pousser(fiche, x, y, z) -> void:
	var c := trouver(fiche)
	if c == null or c.role != "mobile":
		return
	if c.genre == "personnage":
		c.vitesse = [c.vitesse[0] + _nb(x), c.vitesse[1] + _nb(y), c.vitesse[2] + _nb(z)]
		return
	var rb: RigidBody3D = c.noeud
	rb.linear_velocity += Vector3(_nb(x), _nb(y), _nb(z))
	rb.sleeping = false

## « appliquer une force de 0, 0, -20 a caisse » : en newtons, pendant l'image.
func force(fiche, x, y, z) -> void:
	var c := trouver(fiche)
	if c == null or c.role != "mobile":
		return
	if c.genre == "personnage":
		# Un personnage pèse 70 kg.
		c.vitesse = [c.vitesse[0] + (_nb(x) / 70.0) * PAS, c.vitesse[1] + (_nb(y) / 70.0) * PAS, c.vitesse[2] + (_nb(z) / 70.0) * PAS]
		return
	var rb: RigidBody3D = c.noeud
	rb.apply_central_force(Vector3(_nb(x), _nb(y), _nb(z)))
	rb.sleeping = false

## « conduire voiture avec acceleration a et direction d et frein f » : pour ce pas, chacun de -1 à 1.
func conduire(fiche, acceleration, direction, frein) -> void:
	var c := trouver(fiche)
	if c == null or c.genre != "vehicule":
		return
	c.commande = [clampf(_nb(acceleration), -1.0, 1.0), clampf(_nb(direction), -1.0, 1.0), maxf(0.0, clampf(_nb(frein), -1.0, 1.0))]
	_conduire(c)

## « deplacer heros de dx, dy, dz » : le pas voulu d'un personnage, en mètres, pour cette image.
func deplacer(fiche, x, y, z) -> void:
	var c := trouver(fiche)
	if c == null or c.genre != "personnage":
		return
	c.voulu = [c.voulu[0] + _nb(x), c.voulu[1] + _nb(y), c.voulu[2] + _nb(z)]

## « vitesse de caisse » : en m/s.
func vitesse_de(fiche) -> float:
	var c := trouver(fiche)
	if c == null:
		return 0.0
	var e := lire(c)
	return _hypot(e.vitesseX, e.vitesseY, e.vitesseZ)

## « ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres » : {touche, distance, x, y, z}.
func rayon(fiche, dx, dy, dz, longueur) -> Dictionary:
	var o := [_nb(fiche.get("x")) if typeof(fiche) == TYPE_DICTIONARY else 0.0, _nb(fiche.get("y")) if typeof(fiche) == TYPE_DICTIONARY else 0.0, _nb(fiche.get("z")) if typeof(fiche) == TYPE_DICTIONARY else 0.0]
	var l := maxf(0.0, _nb(longueur))
	var n := _hypot(_nb(dx), _nb(dy), _nb(dz))
	if n == 0.0:
		n = 1.0
	var d := [_nb(dx) / n, _nb(dy) / n, _nb(dz) / n]
	var rate := {"touche": false, "distance": l, "x": o[0] + d[0] * l, "y": o[1] + d[1] * l, "z": o[2] + d[2] * l}
	if l == 0.0:
		return rate
	var c := trouver(fiche)
	var f = lancer(o, d, l, c.noeud.get_rid() if c != null else RID(), false)
	if f == null:
		return rate
	return {"touche": true, "distance": f * l, "x": o[0] + d[0] * f * l, "y": o[1] + d[1] * f * l, "z": o[2] + d[2] * f * l}

## Le rayon le plus proche : sa fraction (0 à 1), ou null. Les murs seuls : les corps immobiles.
func lancer(o: Array, d: Array, l: float, ignore: RID, murs_seuls: bool):
	var espace := noeud.get_world_3d().direct_space_state
	var depart := _vecteur(o)
	var q := PhysicsRayQueryParameters3D.create(depart, Vector3(o[0] + d[0] * l, o[1] + d[1] * l, o[2] + d[2] * l), FIXE if murs_seuls else FIXE | MOBILE)
	# Jolt tient les formes convexes pour pleines : un rayon qui part de leur surface (ou du dedans) les touche aussitôt.
	q.hit_from_inside = true
	if ignore.is_valid():
		q.exclude = [ignore]
	var coup := espace.intersect_ray(q)
	if coup.is_empty():
		return null
	var p: Vector3 = coup.position
	return _hypot(p.x - o[0], p.y - o[1], p.z - o[2]) / l

## « camera qui suit … sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui ; s'il
## s'en trouve trop près, il monte au-dessus de la cible (autant qu'il a perdu de recul) et regarde vers le bas.
func camera(cible: Array, oeil: Array) -> Array:
	var devant := func(de: Array, vers: Array) -> Array:
		var v := [vers[0] - de[0], vers[1] - de[1], vers[2] - de[2]]
		var l := _hypot(v[0], v[1], v[2])
		if l < 1e-3:
			return vers
		var d := [v[0] / l, v[1] / l, v[2] / l]
		var f = lancer(de, d, l, RID(), true)
		if f == null:
			return vers
		var recul := maxf(0.0, f * l - 0.25)
		return [de[0] + d[0] * recul, de[1] + d[1] * recul, de[2] + d[2] * recul]
	var libre: Array = devant.call(cible, oeil)
	var voulu := _hypot(oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2])
	var garde := _hypot(libre[0] - cible[0], libre[1] - cible[1], libre[2] - cible[2])
	if garde >= voulu - 1e-3:
		return oeil
	return devant.call(cible, [libre[0], libre[1] + (voulu - garde) * 0.8, libre[2]])

## Vrai si cette place est dans une zone pas encore chargée.
func _dans_une_zone_non_chargee(p: Vector3) -> bool:
	for z in zones_non_chargees:
		var dx: float = p.x - z.x
		var dy: float = p.y - z.y
		var dz: float = p.z - z.z
		if dx * dx + dy * dy + dz * dz <= z.r * z.r:
			return true
	return false

## « murs qui etouffent le son » : vrai si un corps immobile (un mur, le terrain) coupe le segment de a vers b. Le rayon
## ignore le corps de la source et s'arrête 30 cm avant elle.
func occulte(a: Array, b: Array) -> bool:
	var v := [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
	var l := _hypot(v[0], v[1], v[2])
	if l < 0.5:
		return false
	var source: Corps = null
	for c in corps:
		if c.dernier[0] == b[0] and c.dernier[1] == b[1] and c.dernier[2] == b[2]:
			source = c
			break
	return lancer(a, [v[0] / l, v[1] / l, v[2] / l], l - 0.3, source.noeud.get_rid() if source != null else RID(), true) != null

## « si caisse touche mur » : un vrai contact quand les deux fiches sont des corps ; null sinon.
func contact(a, b):
	var ca := trouver(a)
	var cb := trouver(b)
	if ca == null or cb == null:
		return null
	for x in [[ca, cb], [cb, ca]]:
		if x[0].noeud is RigidBody3D and x[0].noeud.get_colliding_bodies().has(x[1].noeud):
			return true
		if x[0].noeud is CharacterBody3D:
			for i in x[0].noeud.get_slide_collision_count():
				if x[0].noeud.get_slide_collision(i).get_collider() == x[1].noeud:
					return true
	return false
`;
