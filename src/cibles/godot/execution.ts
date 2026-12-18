/**
 * Le moteur d'exécution de la logique Humalis en GDScript (`humalis.gd`), pour la cible Godot.
 *
 * Chaque outil suit celui de la cible « programme » (JavaScript) et de la cible C : même résultat, même texte, même
 * message d'erreur. Les valeurs Humalis sont des valeurs de Godot : `null` (rien), `bool`, `float` (tous les nombres,
 * comme en JavaScript), `String`, `Array` (listes), `Dictionary` (fiches et dictionnaires, dans l'ordre d'insertion),
 * `Callable` (fonctions passées comme valeurs).
 *
 * GDScript n'a pas d'exceptions : une erreur est posée dans `H.e` (avec sa raison et sa ligne), et le code produit
 * remonte de lui-même après chaque instruction qui peut échouer (`if H.e: return null`). Tant qu'une erreur est en
 * cours, les outils qui agissent (afficher, ajouter, écrire…) ne font rien, et une nouvelle erreur n'efface pas la
 * première.
 */
import { MATHS_EXACTES_GD } from './maths-exactes.js';
import { ALGEBRE_GD } from './algebre.js';
import { STATISTIQUES_GD } from './statistiques.js';
import { FOURIER_GD } from './fourier.js';
import { EDO_GD } from './edo.js';
import { TACHES_GD } from './taches.js';
import { PERSISTANCE_GD } from './persistance.js';

export const EXECUTION_GD = String.raw`## Produit par Humalis : le moteur d'exécution de la logique Humalis en GDScript (valeurs, calculs, textes, listes,
## fiches, dictionnaires, dates, fichiers, erreurs). Chaque outil rend le même résultat que les autres cibles.
extends RefCounted

# ─── L'erreur en cours ─────────────────────────────────────────────────────

## Vrai pendant qu'une erreur remonte (ou qu'on quitte le programme).
static var e := false
static var e_raison := ""
static var e_ligne := 0
## « quitter avec le code … » : remonte comme une erreur, mais aucun « essayer » ne l'arrête.
static var quitte := false
static var code_quitter := 0
## La ligne Humalis en cours, posée par le code produit devant chaque instruction.
static var ligne := 0
## Le dossier des chemins relatifs (HUMALIS_DOSSIER, sinon le dossier du projet).
static var dossier := ""

const ESPACE_FINE := " "
const ESPACE_INSECABLE := " "

static func erreur(raison: String) -> void:
	if e:
		return
	e = true
	e_raison = raison
	e_ligne = ligne

## « refuser "…" ».
static func refuser(message) -> void:
	erreur(en_texte(message))

## « quitter avec le code … ».
static func quitter(code) -> void:
	if e:
		return
	var c := en_double(code)
	code_quitter = int(clampf(_tronquer(c), -2147483648.0, 2147483647.0)) if is_finite(c) else 0
	quitte = true
	e = true

## Une erreur qu'un « essayer » peut arrêter (pas « quitter », ni l'arrêt d'une tâche).
static func rattrapable() -> bool:
	return e and not quitte and not arret

## « si erreur : » : la raison, et l'erreur est arrêtée.
static func rattraper() -> String:
	e = false
	return e_raison

static func verifier_entier(v, ou: String):
	if e:
		return v
	if est_nombre(v) and is_finite(float(v)) and float(v) == _tronquer(float(v)):
		return float(v)
	erreur("%s attend un nombre entier ; %s n'en est pas un." % [ou, en_texte(v).replace(".", ",")])
	return v

static func verifier_bornes(v, borne_min: float, borne_max: float, ou: String, bornes: String):
	if e:
		return v
	var n := en_double(v)
	if n >= borne_min and n <= borne_max:
		return v
	erreur("%s un nombre entre %s ; %s n'y est pas." % [ou, bornes, en_texte(v).replace(".", ",")])
	return v

# ─── Les valeurs ───────────────────────────────────────────────────────────

static func est_nombre(v) -> bool:
	var t := typeof(v)
	return t == TYPE_FLOAT or t == TYPE_INT

static func est_texte(v) -> bool:
	return typeof(v) == TYPE_STRING

static func est_liste(v) -> bool:
	return typeof(v) == TYPE_ARRAY

static func est_fiche(v) -> bool:
	return typeof(v) == TYPE_DICTIONARY

static func est_fonction(v) -> bool:
	return typeof(v) == TYPE_CALLABLE

## Une valeur rangée ailleurs (variable, liste, fiche) : les listes et les fiches sont des valeurs, jamais partagées.
static func copie(v):
	var t := typeof(v)
	if t == TYPE_ARRAY or t == TYPE_DICTIONARY:
		return v.duplicate(true)
	return v

static func _tronquer(x: float) -> float:
	return floorf(x) if x >= 0.0 else ceilf(x)

# ─── Number() et String() de JavaScript ───────────────────────────────────

static func _espace_js(c: int) -> bool:
	return c == 9 or c == 10 or c == 11 or c == 12 or c == 13 or c == 32 or c == 0xA0 or c == 0x1680 or (c >= 0x2000 and c <= 0x200A) or c == 0x2028 or c == 0x2029 or c == 0x202F or c == 0x205F or c == 0x3000 or c == 0xFEFF

static func _sans_espaces_js(s: String) -> String:
	var a := 0
	var b := s.length()
	while a < b and _espace_js(s.unicode_at(a)):
		a += 1
	while b > a and _espace_js(s.unicode_at(b - 1)):
		b -= 1
	return s.substr(a, b - a)

static func _texte_en_double(s: String) -> float:
	var t := _sans_espaces_js(s)
	if t == "":
		return 0.0
	if t == "Infinity" or t == "+Infinity":
		return INF
	if t == "-Infinity":
		return -INF
	if t.length() > 2 and t[0] == "0" and "xXoObB".contains(t[1]):
		var base := 16 if t[1] in ["x", "X"] else (8 if t[1] in ["o", "O"] else 2)
		var v := 0.0
		for i in range(2, t.length()):
			var d := "0123456789abcdef".find(t[i].to_lower())
			if d < 0 or d >= base:
				return NAN
			v = v * base + d
		return v
	var i := 0
	var chiffres := false
	if t[0] == "+" or t[0] == "-":
		i += 1
	while i < t.length() and t[i] >= "0" and t[i] <= "9":
		i += 1
		chiffres = true
	if i < t.length() and t[i] == ".":
		i += 1
		while i < t.length() and t[i] >= "0" and t[i] <= "9":
			i += 1
			chiffres = true
	if not chiffres:
		return NAN
	if i < t.length() and (t[i] == "e" or t[i] == "E"):
		i += 1
		if i < t.length() and (t[i] == "+" or t[i] == "-"):
			i += 1
		if not (i < t.length() and t[i] >= "0" and t[i] <= "9"):
			return NAN
		while i < t.length() and t[i] >= "0" and t[i] <= "9":
			i += 1
	if i != t.length():
		return NAN
	return lire_decimal(t)

## Une écriture décimale (« -12.5e3 ») lue exactement, comme JavaScript : le nombre de 64 bits le plus proche, la moitié
## vers la mantisse paire. Godot (String.to_float) se trompe sur certains nombres à beaucoup de chiffres (de plusieurs
## centaines d'unités au dernier rang, et il rend 0 pour certains sous-normaux) : on part d'une estimation, puis on
## cherche par dichotomie, parmi les nombres de 64 bits, celui qui encadre exactement l'écriture lue.
static func lire_decimal(t: String) -> float:
	var negatif := t.begins_with("-")
	# Les chiffres significatifs et la virgule de la virgule : la valeur est 0,chiffres × 10^virgule.
	var chiffres := ""
	var avant := 0
	var exposant := 0
	var dans_la_partie_entiere := true
	var i := 1 if t.begins_with("-") or t.begins_with("+") else 0
	while i < t.length():
		var c := t[i]
		if c == ".":
			dans_la_partie_entiere = false
		elif c == "e" or c == "E":
			var pos_e := i + 1
			var exp_neg := false
			if pos_e < t.length() and (t[pos_e] == "+" or t[pos_e] == "-"):
				exp_neg = t[pos_e] == "-"
				pos_e += 1
			var acc_exp := 0
			while pos_e < t.length():
				var dc := t.unicode_at(pos_e) - 48
				if dc < 0 or dc > 9:
					break
				if acc_exp < 100000000:
					acc_exp = acc_exp * 10 + dc
				pos_e += 1
			exposant = -acc_exp if exp_neg else acc_exp
			break
		else:
			chiffres += c
			if dans_la_partie_entiere:
				avant += 1
		i += 1
	var virgule := avant + exposant
	var debut := 0
	while debut < chiffres.length() and chiffres.unicode_at(debut) == 48:
		debut += 1
	virgule -= debut
	chiffres = chiffres.substr(debut).rstrip("0")
	if chiffres == "":
		return -0.0 if negatif else 0.0
	var r := _lire_positif(chiffres, virgule)
	return -r if negatif else r

const _BITS_MAX := 0x7fefffffffffffff

static func _lire_positif(chiffres: String, virgule: int) -> float:
	if virgule > 310:
		return INF
	if virgule < -324:
		return 0.0
	# Le chemin rapide, exact : au plus 15 chiffres et une puissance de 10 exacte, une seule opération arrondie.
	var k := virgule - chiffres.length()
	if chiffres.length() <= 15 and absi(k) <= 22:
		var m := float(chiffres.to_int())
		return m * _PUISS10[k] if k >= 0 else m / _PUISS10[-k]
	var lu := [chiffres, virgule]
	# Une estimation (les 17 premiers chiffres, la puissance de 10 en deux fois pour ne pas sortir des nombres).
	var tete := chiffres.substr(0, 17)
	var k2 := virgule - tete.length()
	@warning_ignore("integer_division")
	var moitie := k2 / 2
	var estime := float(tete.to_int()) * pow(10.0, float(moitie)) * pow(10.0, float(k2 - moitie))
	var b := clampi(_bits_de(estime) if is_finite(estime) else _BITS_MAX, 0, _BITS_MAX)
	# Un encadrement : la valeur de bas ≤ l'écriture < la valeur de haut (élargi tant qu'il le faut).
	var ecart := 64
	var bas := maxi(0, b - ecart)
	var haut := mini(_BITS_MAX, b + ecart)
	while bas > 0 and _comparer_decimaux(lu, _valeur_de(bas)) < 0:
		ecart *= 4
		bas = maxi(0, b - ecart)
	while haut < _BITS_MAX and _comparer_decimaux(lu, _valeur_de(haut)) >= 0:
		ecart *= 4
		haut = mini(_BITS_MAX, b + ecart)
	# Le plus grand nombre de 64 bits qui ne dépasse pas l'écriture.
	while haut - bas > 1:
		@warning_ignore("integer_division")
		var milieu := bas + (haut - bas) / 2
		if _comparer_decimaux(lu, _valeur_de(milieu)) >= 0:
			bas = milieu
		else:
			haut = milieu
	if _comparer_decimaux(lu, _valeur_de(haut)) >= 0:
		bas = haut
	# bas ou son voisin d'au-dessus : le plus proche, la moitié vers la mantisse paire.
	var vb := _bits_en_double(bas)
	var bb := _bits(vb) if bas > 0 else [0, -1074, false]
	var demi := _decimal_de(2 * int(bb[0]) + 1, int(bb[1]) - 1)
	var cote := _comparer_decimaux(lu, demi)
	if cote > 0 or (cote == 0 and int(bb[0]) % 2 == 1):
		return INF if bas == _BITS_MAX else _bits_en_double(bas + 1)
	return vb

static func _bits_de(x: float) -> int:
	var octets := PackedByteArray()
	octets.resize(8)
	octets.encode_double(0, x)
	return octets.decode_s64(0)

static func _bits_en_double(n: int) -> float:
	var octets := PackedByteArray()
	octets.resize(8)
	octets.encode_s64(0, n)
	return octets.decode_double(0)

## La valeur exacte du nombre de 64 bits (positif) de ces bits, en décimal.
static func _valeur_de(n: int) -> Array:
	if n == 0:
		return ["", -100000]
	var b := _bits(_bits_en_double(n))
	return _decimal_de(b[0], b[1])

## n × 2^e en décimal : [chiffres significatifs, virgule de la virgule] (la valeur est 0,chiffres × 10^virgule).
static func _decimal_de(n: int, e2: int) -> Array:
	var s := _exact(n, e2)
	var virgule := s.length() + (e2 if e2 < 0 else 0)
	var debut := 0
	while debut < s.length() - 1 and s.unicode_at(debut) == 48:
		debut += 1
	var chiffres := s.substr(debut).rstrip("0")
	return [chiffres, virgule - debut] if chiffres != "" else ["", -100000]

static func _comparer_decimaux(a: Array, b: Array) -> int:
	if a[0] == "" or b[0] == "":
		return 0 if a[0] == b[0] else (1 if b[0] == "" else -1)
	if a[1] != b[1]:
		return 1 if a[1] > b[1] else -1
	var n := maxi(a[0].length(), b[0].length())
	var x: String = a[0].rpad(n, "0")
	var y: String = b[0].rpad(n, "0")
	return 0 if x == y else (1 if x > y else -1)

static func en_double(v) -> float:
	match typeof(v):
		TYPE_NIL:
			return 0.0
		TYPE_BOOL:
			return 1.0 if v else 0.0
		TYPE_FLOAT, TYPE_INT:
			return float(v)
		TYPE_STRING:
			return _texte_en_double(v)
		TYPE_ARRAY:
			return _texte_en_double(en_texte(v))
	return NAN

## Les chiffres les plus courts d'un nombre positif fini, et la place de la virgule (n de ECMAScript) : l'écriture la
## plus courte qui relit le nombre, la plus proche de lui, et celle qui finit par un chiffre pair en cas d'égalité.
## Godot (String.num_scientific) se trompe sur environ 4 % des nombres qui demandent 16 ou 17 chiffres (17 chiffres là
## où moins suffisent, ou l'autre voisin) : les chiffres sont calculés exactement, en entiers.
static func _chiffres(x: float) -> Array:
	# Un entier exact : ses chiffres.
	if x < 9007199254740992.0 and x == floorf(x):
		var entier := str(int(x))
		return [entier.rstrip("0"), entier.length()]
	# x = m × 2^e. Le nombre et les deux bornes de son intervalle (les milieux vers ses voisins ; au bas d'une puissance
	# de 2, le voisin d'en dessous est deux fois plus près), en 4m × 2^(e-2), écrits exactement en décimal.
	var b := _bits(x)
	var m: int = b[0]
	var exposant_2: int = b[1] - 2
	var de_2: bool = b[2]
	var bas := _exact(4 * m - (1 if de_2 else 2), exposant_2)
	var milieu := _exact(4 * m, exposant_2)
	var haut := _exact(4 * m + 2, exposant_2)
	var largeur := haut.length() + 1
	bas = bas.lpad(largeur, "0")
	milieu = milieu.lpad(largeur, "0")
	haut = haut.lpad(largeur, "0")
	var entiers := largeur - (-exposant_2 if exposant_2 < 0 else 0)
	# Les bornes relisent le nombre quand sa mantisse est paire (l'arrondi au pair).
	var inclus := m % 2 == 0
	var tete := 0
	while milieu.unicode_at(tete) == 48:
		tete += 1
	# Avant le premier chiffre où les bornes diffèrent, aucune écriture ne tient entre elles.
	var i := 0
	while bas.unicode_at(i) == haut.unicode_at(i):
		i += 1
	var taille := maxi(1, i - tete)
	while true:
		var p := mini(tete + taille - 1, largeur - 1)
		var r := _arrondir(milieu, p)
		if _entre(r, bas, haut, inclus):
			return _lus(r, entiers)
		if de_2:
			# L'intervalle est plus large au-dessus : le voisin d'au-dessus peut tenir quand l'arrondi n'y tient pas.
			var dessus := _plus_un(r, p)
			if _entre(dessus, bas, haut, inclus):
				return _lus(dessus, entiers)
		taille += 1
	return []

## n × 2^exposant, écrit exactement en décimal (en limbes de base 10^9) ; pour un exposant négatif, les chiffres de
## n × 5^-exposant (la virgule est alors à -exposant chiffres de la fin).
static func _exact(n: int, exposant: int) -> String:
	@warning_ignore("integer_division")
	var limbes := PackedInt64Array([n % 1000000000, n / 1000000000])
	var a_faire := absi(exposant)
	while a_faire > 0:
		var pas := mini(a_faire, 29 if exposant > 0 else 12)
		var facteur: int = (2 if exposant > 0 else 5) ** pas
		var retenue := 0
		for k in limbes.size():
			var v := limbes[k] * facteur + retenue
			limbes[k] = v % 1000000000
			@warning_ignore("integer_division")
			retenue = v / 1000000000
		while retenue > 0:
			limbes.append(retenue % 1000000000)
			@warning_ignore("integer_division")
			retenue = retenue / 1000000000
		a_faire -= pas
	var dernier := limbes.size() - 1
	while dernier > 0 and limbes[dernier] == 0:
		dernier -= 1
	var s := str(limbes[dernier])
	for k in range(dernier - 1, -1, -1):
		s += str(limbes[k]).pad_zeros(9)
	return s

## Les chiffres arrondis à la place p (gardés jusqu'à elle, la suite remplacée par des zéros), la moitié vers le pair.
static func _arrondir(s: String, p: int) -> String:
	if p >= s.length() - 1:
		return s
	var suite := s.unicode_at(p + 1)
	var monter := suite > 53
	if suite == 53:
		monter = true
		var exacte := true
		for k in range(p + 2, s.length()):
			if s.unicode_at(k) != 48:
				exacte = false
				break
		if exacte:
			monter = s.unicode_at(p) % 2 == 1
	var r := s.substr(0, p + 1) + "0".repeat(s.length() - p - 1)
	return _plus_un(r, p) if monter else r

## Un de plus à la place p, avec la retenue.
static func _plus_un(s: String, p: int) -> String:
	var octets := s.to_utf8_buffer()
	var k := p
	while k >= 0 and octets[k] == 57:
		octets[k] = 48
		k -= 1
	if k >= 0:
		octets[k] += 1
	return octets.get_string_from_utf8()

static func _entre(r: String, bas: String, haut: String, inclus: bool) -> bool:
	return (r > bas or (inclus and r == bas)) and (r < haut or (inclus and r == haut))

## Les chiffres significatifs d'une écriture de chiffres alignés, et n (entiers : les chiffres avant la virgule).
static func _lus(r: String, entiers: int) -> Array:
	var debut := 0
	while r.unicode_at(debut) == 48:
		debut += 1
	return [r.substr(debut).rstrip("0"), entiers - debut]

## Les bits d'un nombre positif : [m, e] avec x = m × 2^e (m entier), et vrai si c'est une puissance de 2 « normale ».
static func _bits(x: float) -> Array:
	var octets := PackedByteArray()
	octets.resize(8)
	octets.encode_double(0, x)
	var tout := octets.decode_s64(0)
	var champ_e := (tout >> 52) & 0x7ff
	var m := tout & 0xfffffffffffff
	var de_2 := m == 0 and champ_e > 1
	if champ_e == 0:
		champ_e = 1
	else:
		m |= 1 << 52
	return [m, champ_e - 1075, de_2]

## Number.prototype.toString de JavaScript (zéro s'écrit toujours « 0 »).
static func nombre_js(x: float) -> String:
	if is_nan(x):
		return "NaN"
	if x == 0.0:
		return "0"
	if is_inf(x):
		return "-Infinity" if x < 0.0 else "Infinity"
	var signe := ""
	if x < 0.0:
		signe = "-"
		x = -x
	var c := _chiffres(x)
	var d: String = c[0]
	var n: int = c[1]
	var k := d.length()
	if k <= n and n <= 21:
		return signe + d + "0".repeat(n - k)
	if 0 < n and n <= 21:
		return signe + d.substr(0, n) + "." + d.substr(n)
	if -6 < n and n <= 0:
		return signe + "0." + "0".repeat(-n) + d
	var puissance10 := n - 1
	var e_ecrit := ("e+" if puissance10 >= 0 else "e-") + str(absi(puissance10))
	if k == 1:
		return signe + d + e_ecrit
	return signe + d[0] + "." + d.substr(1) + e_ecrit

static func _ecrit_js(v, dans_liste: bool) -> String:
	match typeof(v):
		TYPE_NIL:
			return "" if dans_liste else "null"
		TYPE_BOOL:
			return "true" if v else "false"
		TYPE_FLOAT, TYPE_INT:
			return nombre_js(float(v))
		TYPE_STRING:
			return v
		TYPE_ARRAY:
			var morceaux := PackedStringArray()
			for x in v:
				morceaux.append(_ecrit_js(x, true))
			return ",".join(morceaux)
		TYPE_CALLABLE:
			return "function () { [native code] }"
	return "[object Object]"

## String(v) de JavaScript.
static func en_texte(v) -> String:
	if typeof(v) == TYPE_STRING:
		return v
	return _ecrit_js(v, false)

## « {x} » d'un calcul : rien s'écrit vide.
static func texte_calcul(v) -> String:
	return "" if v == null else en_texte(v)

static func texte_booleen(v) -> String:
	if typeof(v) == TYPE_BOOL:
		return "vrai" if v else "faux"
	return en_texte(v)

static func texte_liste(v) -> String:
	if typeof(v) != TYPE_ARRAY:
		return en_texte(v)
	var morceaux := PackedStringArray()
	for x in v:
		morceaux.append(_ecrit_js(x, true))
	return ", ".join(morceaux)

# ─── Le format français ────────────────────────────────────────────────────

static func _nombre_fr(x: float, min_decimales: int, max_decimales: int, groupe: String) -> String:
	if is_nan(x):
		return "NaN"
	if is_finite(x) and absf(x) < 0.5 * pow(10.0, -max_decimales):
		x = 0.0
	var r := ""
	if x < 0.0:
		r = "-"
	if is_inf(x):
		return r + "∞"
	x = absf(x)
	var d := "0"
	var n := 1
	if x != 0.0:
		var c := _chiffres(x)
		d = c[0]
		n = c[1]
	var chiffres := ""
	if n <= 0:
		chiffres = "0" + "0".repeat(-n)
	chiffres += d
	if d.length() < n:
		chiffres += "0".repeat(n - d.length())
	var entiers := n if n > 0 else 1
	var garde := entiers + max_decimales
	if chiffres.length() > garde:
		var monter := chiffres.unicode_at(garde) >= 53
		chiffres = chiffres.substr(0, garde)
		if monter:
			var liste := chiffres.to_utf8_buffer()
			var i := liste.size() - 1
			while i >= 0 and liste[i] == 57:
				liste[i] = 48
				i -= 1
			if i >= 0:
				liste[i] += 1
				chiffres = liste.get_string_from_utf8()
			else:
				chiffres = "1" + liste.get_string_from_utf8()
				entiers += 1
	while chiffres.length() < entiers + min_decimales:
		chiffres += "0"
	var decimales := chiffres.length() - entiers
	while decimales > min_decimales and chiffres[entiers + decimales - 1] == "0":
		decimales -= 1
	for i in entiers:
		if i > 0 and (entiers - i) % 3 == 0:
			r += groupe
		r += chiffres[i]
	if decimales > 0:
		r += "," + chiffres.substr(entiers, decimales)
	return r

static func formater_nombre(v) -> String:
	if not est_nombre(v):
		return ""
	return _nombre_fr(float(v), 0, 3, ESPACE_FINE)

static func formater_argent(v, devise: String) -> String:
	if not est_nombre(v):
		return ""
	var x := float(v)
	if devise == "EUR":
		return _nombre_fr(x, 2, 2, ESPACE_FINE) + ESPACE_INSECABLE + "€"
	if devise == "USD":
		var d := 0 if is_finite(x) and x == _tronquer(x) else 2
		return _nombre_fr(x, d, 2, ESPACE_INSECABLE) + " $"
	return _nombre_fr(x, 0, 3, ESPACE_FINE) + " FC"

static func formater_taille(v, unite: String) -> String:
	if not est_nombre(v):
		return ""
	var x := float(v) / (1048576.0 if unite == "Mo" else 1024.0)
	return _nombre_fr(x, 0, 1, ESPACE_FINE) + " " + unite

static func accorder(v, mot: String) -> String:
	if not est_nombre(v):
		return ""
	var x := float(v)
	var r := _nombre_fr(x, 0, 3, ESPACE_FINE) + " "
	if absf(x) < 2.0 or mot.ends_with("s") or mot.ends_with("x") or mot.ends_with("z"):
		return r + mot
	if mot.ends_with("al"):
		return r + mot.substr(0, mot.length() - 2) + "aux"
	if mot.ends_with("eau") or mot.ends_with("au") or mot.ends_with("eu"):
		return r + mot + "x"
	return r + mot + "s"

static func avec_majuscule(v) -> String:
	if v == null or (typeof(v) == TYPE_STRING and v == ""):
		return ""
	var t := en_texte(v)
	return majuscules(t.substr(0, 1)) + t.substr(1)

# ─── Les quatre opérations ────────────────────────────────────────────────

static func _vers_texte(v) -> bool:
	var t := typeof(v)
	return t == TYPE_STRING or t == TYPE_ARRAY or t == TYPE_DICTIONARY or t == TYPE_CALLABLE

static func plus(a, b):
	if _vers_texte(a) or _vers_texte(b):
		return en_texte(a) + en_texte(b)
	return en_double(a) + en_double(b)

static func moins(a, b) -> float:
	return en_double(a) - en_double(b)

static func fois(a, b) -> float:
	return en_double(a) * en_double(b)

static func divise(a, b) -> float:
	return en_double(a) / en_double(b)

# ─── Les comparaisons ─────────────────────────────────────────────────────

static func egal(a, b, profondeur := 0) -> bool:
	if profondeur > PROFONDEUR_JSON_MAX:
		return false
	if est_nombre(a) and est_nombre(b):
		return float(a) == float(b)
	var t := typeof(a)
	if t != typeof(b):
		return false
	match t:
		TYPE_NIL:
			return true
		TYPE_BOOL, TYPE_STRING:
			return a == b
		TYPE_ARRAY:
			if a.size() != b.size():
				return false
			for i in a.size():
				if not egal(a[i], b[i], profondeur + 1):
					return false
			return true
		TYPE_DICTIONARY:
			if a.size() != b.size():
				return false
			for k in a:
				if not b.has(k) or not egal(a[k], b[k], profondeur + 1):
					return false
			return true
	return a == b

## includes() : comme « === », mais NaN se trouve lui-même.
static func _meme_valeur(a, b) -> bool:
	if est_nombre(a) and est_nombre(b) and is_nan(float(a)) and is_nan(float(b)):
		return true
	return egal(a, b)

## L'ordre de « < » : -1, 0, 1 ; 2 quand il n'est pas défini (NaN).
static func _ordre(a, b) -> int:
	if typeof(a) == TYPE_STRING and typeof(b) == TYPE_STRING:
		return _comparer_utf16(a, b)
	var x := en_double(a)
	var y := en_double(b)
	if is_nan(x) or is_nan(y):
		return 2
	return -1 if x < y else (1 if x > y else 0)

static func inferieur(a, b) -> bool:
	return not e and _ordre(a, b) == -1

static func superieur(a, b) -> bool:
	return not e and _ordre(a, b) == 1

static func inferieur_ou_egal(a, b) -> bool:
	var o := _ordre(a, b)
	return not e and (o == -1 or o == 0)

static func superieur_ou_egal(a, b) -> bool:
	var o := _ordre(a, b)
	return not e and (o == 1 or o == 0)

static func est_vrai(v) -> bool:
	return typeof(v) == TYPE_BOOL and v

static func est_faux(v) -> bool:
	return typeof(v) == TYPE_BOOL and not v

## La vérité d'une condition (une erreur en cours la rend fausse : aucune boucle ne repart).
static func verite(v) -> bool:
	if e:
		return false
	match typeof(v):
		TYPE_NIL:
			return false
		TYPE_BOOL:
			return v
		TYPE_FLOAT, TYPE_INT:
			return float(v) != 0.0 and not is_nan(float(v))
		TYPE_STRING:
			return v != ""
	return true

static func est_rien(v) -> bool:
	return v == null

static func est_vide(v) -> bool:
	if typeof(v) == TYPE_STRING or typeof(v) == TYPE_ARRAY:
		return v.is_empty()
	return true

static func contient(ou, cherche) -> bool:
	if typeof(ou) == TYPE_STRING:
		return ou.contains(en_texte(cherche))
	if typeof(ou) == TYPE_ARRAY:
		for x in ou:
			if _meme_valeur(x, cherche):
				return true
	return false

static func dans(cherche, liste) -> bool:
	return contient(liste, cherche)

static func commence_par(texte, debut) -> bool:
	return typeof(texte) == TYPE_STRING and texte.begins_with(en_texte(debut))

static func finit_par(texte, fin) -> bool:
	return typeof(texte) == TYPE_STRING and texte.ends_with(en_texte(fin))

## L'ordre de JavaScript sur deux textes : par unités UTF-16.
static func _comparer_utf16(a: String, b: String) -> int:
	var n := mini(a.length(), b.length())
	for i in n:
		var p := a.unicode_at(i)
		var q := b.unicode_at(i)
		if p == q:
			continue
		var pp := 0xD800 + ((p - 0x10000) >> 10) if p >= 0x10000 else p
		var qq := 0xD800 + ((q - 0x10000) >> 10) if q >= 0x10000 else q
		if pp != qq:
			return -1 if pp < qq else 1
		return -1 if p < q else 1
	return -1 if a.length() < b.length() else (1 if a.length() > b.length() else 0)

const _LATIN1 := "AAAAAAACEEEEIIIIDNOOOOO*OUUUUYTsaaaaaaaceeeeiiiidnooooo/ouuuuyty"
const _LATIN_A := "AaAaAaCcCcCcCcDdDdEeEeEeEeEeGgGgGgGgHhHhIiIiIiIiIiJjJjKkkLlLlLlLlLlNnNnNnnNnOoOoOoOoRrRrRrSsSsSsSsTtTtTtUuUuUuUuUuUuWwYyYZzZzZzs"

## La lettre de base, l'accent et la casse d'un caractère latin (pour l'ordre du français).
static func _decomposer(cp: int) -> Array:
	if cp >= 65 and cp <= 90:
		return [cp + 32, 0, 1]
	if cp >= 0xC0 and cp <= 0xFF and cp != 0xD7 and cp != 0xF7:
		var b := _LATIN1.unicode_at(cp - 0xC0)
		var casse := 1 if b >= 65 and b <= 90 else 0
		var base := b + 32 if casse == 1 else b
		if cp == 0xC6 or cp == 0xE6:
			return [97, 0xE6, casse]
		if cp == 0xDF:
			return [115, 0xDF, 0]
		return [base, cp, casse]
	if cp >= 0x100 and cp <= 0x17F:
		var b2 := _LATIN_A.unicode_at(cp - 0x100)
		var casse2 := 1 if b2 >= 65 and b2 <= 90 else 0
		return [b2 + 32 if casse2 == 1 else b2, cp, casse2]
	return [cp, 0, 0]

static func _poids_fr(b: int) -> int:
	if b < 0x80 and not ((b >= 48 and b <= 57) or (b >= 97 and b <= 122)):
		return b
	if b >= 48 and b <= 57:
		return 0x1000 + b
	if b >= 97 and b <= 122:
		return 0x2000 + b
	return 0x3000 + b

## localeCompare(…, 'fr') : d'abord les lettres sans accent ni casse, puis les accents, puis les minuscules avant.
static func _comparer_fr(a: String, b: String) -> int:
	for niveau in 3:
		var n := mini(a.length(), b.length())
		for i in n:
			var x := _decomposer(a.unicode_at(i))
			var y := _decomposer(b.unicode_at(i))
			var vp: int
			var vq: int
			if niveau == 0:
				vp = _poids_fr(x[0])
				vq = _poids_fr(y[0])
			elif niveau == 1:
				vp = x[1]
				vq = y[1]
			else:
				vp = x[2]
				vq = y[2]
			if vp != vq:
				return -1 if vp < vq else 1
		if niveau == 0 and a.length() != b.length():
			return -1 if a.length() < b.length() else 1
	return 0

# ─── Les textes ───────────────────────────────────────────────────────────

## Une valeur dans un message d'erreur : un texte tel quel, sinon en JSON ; coupée au-delà de 40.
static func extrait(v) -> String:
	var t: String = v if typeof(v) == TYPE_STRING else json(v, false)
	if _unites(t) <= 40:
		return t
	var r := ""
	var u := 0
	for i in t.length():
		var w := 2 if t.unicode_at(i) >= 0x10000 else 1
		if u + w > 39:
			break
		u += w
		r += t[i]
	return r + "…"

static func _ou_vide(v) -> String:
	return "" if v == null else en_texte(v)

## La longueur en unités UTF-16 (celle de JavaScript).
static func _unites(s: String) -> int:
	var n := s.length()
	for i in s.length():
		if s.unicode_at(i) >= 0x10000:
			n += 1
	return n

static func longueur(v) -> float:
	return float(en_texte(v).length())

static func nombre_de(v):
	if typeof(v) == TYPE_ARRAY:
		return float(v.size())
	if typeof(v) == TYPE_STRING:
		return float(_unites(v))
	if v == null:
		erreur("« length » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».")
	return null

static func initiales(v) -> String:
	var t := _ou_vide(v)
	var r := ""
	var mots := 0
	var dans_mot := false
	for i in t.length():
		if mots >= 2:
			break
		if _espace_js(t.unicode_at(i)):
			dans_mot = false
			continue
		if not dans_mot:
			dans_mot = true
			mots += 1
			r += t[i]
	return majuscules(r)

static func majuscules(v) -> String:
	return en_texte(v).replace("ß", "SS").to_upper()

static func minuscules(v) -> String:
	return en_texte(v).to_lower()

## Ce que « pour chaque » parcourt : une copie de la liste (la changer pendant le parcours ne change rien).
static func parcourir(v) -> Array:
	if e:
		return []
	if typeof(v) == TYPE_ARRAY:
		return v.duplicate(true)
	if typeof(v) == TYPE_STRING:
		return decouper(v, "")
	if v == null:
		erreur("« pour chaque » ne parcourt pas rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».")
	else:
		erreur("« pour chaque » parcourt une liste ; %s n'en est pas une." % extrait(v))
	return []

static func _remplacant(r: String, t: String, debut: int, fin: int) -> String:
	if not r.contains("$"):
		return r
	var s := ""
	var q := 0
	while q < r.length():
		if r[q] == "$" and q + 1 < r.length():
			var c := r[q + 1]
			if c == "$":
				s += "$"
				q += 2
				continue
			if c == "&":
				s += t.substr(debut, fin - debut)
				q += 2
				continue
			if c == String.chr(96):
				s += t.substr(0, debut)
				q += 2
				continue
			if c == "'":
				s += t.substr(fin)
				q += 2
				continue
		s += r[q]
		q += 1
	return s

static func remplacer(cherche, par, texte):
	if typeof(texte) != TYPE_STRING:
		erreur("« remplacer … dans » change un texte ; %s n'en est pas un." % extrait(texte))
		return null
	var c := en_texte(cherche)
	var p := en_texte(par)
	var r := ""
	if c == "":
		for i in texte.length() + 1:
			r += _remplacant(p, texte, i, i)
			if i < texte.length():
				r += texte[i]
		return r
	var i := 0
	while i < texte.length():
		if texte.substr(i, c.length()) == c:
			r += _remplacant(p, texte, i, i + c.length())
			i += c.length()
		else:
			r += texte[i]
			i += 1
	return r

static func decouper(texte, separateur) -> Array:
	var t := _ou_vide(texte)
	var s := _ou_vide(separateur)
	var l := []
	if s == "":
		for i in t.length():
			l.append(t[i])
		return l
	for morceau in t.split(s, true):
		l.append(morceau)
	return l

static func joindre(liste, separateur):
	if typeof(liste) != TYPE_ARRAY:
		erreur("« joindre … avec » joint une liste ; %s n'en est pas une." % extrait(liste))
		return null
	var morceaux := PackedStringArray()
	for v in liste:
		if v == null:
			morceaux.append("")
		elif typeof(v) == TYPE_ARRAY or typeof(v) == TYPE_DICTIONARY:
			morceaux.append(json(v, false))
		else:
			morceaux.append(_ecrit_js(v, false))
	return _ou_vide(separateur).join(morceaux)

static func caracteres(texte, debut, fin, seul: bool):
	var t := _ou_vide(texte)
	var m := t.length()
	var a := nombre_js(float(debut)) if est_nombre(debut) else "NaN"
	var b := nombre_js(float(fin)) if est_nombre(fin) else "NaN"
	var bornes := [debut] if seul else [debut, fin]
	for borne in bornes:
		var p := float(borne) if est_nombre(borne) else NAN
		var entier := is_finite(p) and p == _tronquer(p)
		if not entier or p < 1.0 or p > m:
			var mot := ("caractere %s" % a) if seul else ("caracteres %s a %s" % [a, b])
			if not entier:
				erreur("« %s de … » : la position est un nombre entier." % mot)
			elif m == 0:
				erreur("« %s de … » : le texte est vide." % mot)
			else:
				erreur("« %s de … » : le texte a %d caractère%s, de la position 1 à %d." % [mot, m, "s" if m > 1 else "", m])
			return null
	var i := int(float(debut)) - 1
	var j := i + 1 if seul else int(float(fin))
	if j < i:
		j = i
	return t.substr(i, j - i)

static func place(cherche, texte) -> float:
	return float(_ou_vide(texte).find(_ou_vide(cherche)) + 1)

static func sans_espaces(texte) -> String:
	return _sans_espaces_js(_ou_vide(texte))

static func en_nombre(texte):
	if est_nombre(texte):
		return float(texte)
	var t := _ou_vide(texte)
	var brut := _sans_espaces_js(t)
	var s := ""
	var virgule := false
	for i in brut.length():
		var c := brut.unicode_at(i)
		if _espace_js(c):
			continue
		if c == 44 and not virgule:
			virgule = true
			s += "."
			continue
		s += brut[i]
	var n := NAN if s == "" else _texte_en_double(s)
	if not is_finite(n):
		erreur("« en nombre de » : « %s » n'est pas un nombre." % extrait(t))
		return null
	return n

static func inverse(v):
	if typeof(v) == TYPE_STRING:
		var r := ""
		for i in range(v.length() - 1, -1, -1):
			r += v[i]
		return r
	var l = _liste_lue(v, "inverse de")
	if l == null:
		return null
	var copie_l: Array = l.duplicate()
	copie_l.reverse()
	return copie_l

# ─── Les nombres ──────────────────────────────────────────────────────────

static func _math_round(x: float) -> float:
	if not is_finite(x) or x == _tronquer(x):
		return x
	var r := floorf(x)
	return r + 1.0 if x - r >= 0.5 else r

static func arrondi(v, chiffres: int) -> float:
	# La moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne 1,01, alors que 1,005 × 100 vaut
	# 100,49999999999999 en machine). Loin d'une moitié, la multiplication suffit et va plus vite.
	var n := en_double(v)
	if not is_finite(n) or n == _tronquer(n):
		return n
	var absolu := absf(n)
	var signe := -1.0 if n < 0.0 else 1.0
	if chiffres <= 22:
		var f := _puissance_de_dix(chiffres)
		var p := absolu * f
		if p < 1099511627776.0 and absf(p - floorf(p) - 0.5) > 1e-3:
			var r := _math_round(p) / f
			return 0.0 if r == 0.0 else signe * r
	var c := _chiffres(absolu)
	var suite: String = c[0]
	var garde: int = c[1] + chiffres
	if garde >= suite.length():
		return n
	if garde < 0:
		return 0.0
	var entier := (int(suite.substr(0, garde)) if garde > 0 else 0) + (1 if suite.unicode_at(garde) >= 53 else 0)
	if entier == 0:
		return 0.0
	# Deux nombres exacts : la division rend le nombre le plus proche.
	if chiffres <= 22 and entier <= 9007199254740992:
		return signe * float(entier) / _puissance_de_dix(chiffres)
	# Au-delà, le texte lu par Godot peut tomber sur un voisin : on garde celui qui s'écrit avec ces chiffres-là.
	var proche := (str(entier) + "e-" + str(chiffres)).to_float()
	var voulu := str(entier).rstrip("0")
	for ecart in [0, -1, 1, -2, 2]:
		var voisin := _bits_en_double(_bits_de(proche) + ecart)
		if voisin > 0.0 and _chiffres(voisin)[0] == voulu:
			return signe * voisin
	return signe * proche

## 10 puissance n, exact jusqu'à 22 (un produit de puissances exactes, sans passer par pow).
static func _puissance_de_dix(n: int) -> float:
	var r := 1.0
	for i in n:
		r *= 10.0
	return r

static func hasard(borne_min, borne_max) -> float:
	var a := en_double(borne_min)
	var b := en_double(borne_max)
	return a + floorf(randf() * (b - a + 1.0))

static func _nombre_lu(mot: String, v) -> float:
	var n := en_double(v)
	if not is_finite(n):
		erreur("« %s » calcule avec un nombre ; %s n'en est pas un." % [mot, extrait(v)])
	return n

## Le produit de deux entiers de 32 bits, gardé sur 32 bits (Math.imul).
static func _imul(a: int, b: int) -> int:
	a &= 0xFFFFFFFF
	b &= 0xFFFFFFFF
	return (a * (b & 0xFFFF) + (((a * (b >> 16)) & 0xFFFF) << 16)) & 0xFFFFFFFF

static var _graines := {}

## « hasard entre 1 et 6 avec la graine 42 » : mulberry32, la même suite sur chaque cible.
static func hasard_graine(borne_min, borne_max, graine) -> float:
	var bas := _math_round(_nombre_lu("hasard entre", borne_min))
	var haut := _math_round(_nombre_lu("hasard entre … et", borne_max))
	var g := _tronquer(_nombre_lu("avec la graine", graine))
	if e:
		return 0.0
	var cle := int(fmod(g, 4294967296.0)) & 0xFFFFFFFF
	var etat: int = _graines.get(cle, cle)
	etat = (etat + 0x6d2b79f5) & 0xFFFFFFFF
	_graines[cle] = etat
	var t := etat
	t = _imul(t ^ (t >> 15), t | 1)
	t ^= (t + _imul(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF
	var tirage := float((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0
	return bas if haut < bas else bas + floorf(tirage * (haut - bas + 1.0))

static func racine(v):
	var n := en_double(v)
	if n < 0.0:
		erreur("« racine de %s » : un nombre négatif n'a pas de racine." % nombre_js(n))
		return null
	return sqrt(n)

static func reste(a, b):
	if est_nombre(b) and float(b) == 0.0:
		erreur("« reste de %s par 0 » : on ne divise pas par zéro." % nombre_js(en_double(a)))
		return null
	return fmod(en_double(a), en_double(b))

static func quotient(a, b):
	if est_nombre(b) and float(b) == 0.0:
		erreur("« quotient de %s par 0 » : on ne divise pas par zéro." % nombre_js(en_double(a)))
		return null
	return _tronquer(en_double(a) / en_double(b))

static func puissance(a, b) -> float:
	var x := _nombre_lu("puissance de", a)
	var y := _nombre_lu("puissance de … par", b)
	return puissance_js(x, y)

static func math(mot: String, operation: String, v) -> float:
	var x := _nombre_lu(mot, v)
	match operation:
		"abs":
			return absf(x)
		"plancher":
			return floorf(x)
		"plafond":
			return ceilf(x)
		"sinus":
			return sinus_js(x)
		"cosinus":
			return cosinus_js(x)
		"tangente":
			return tangente_js(x)
		"exp":
			return exp_js(x)
	return x

static func logarithme(v):
	var x := _nombre_lu("logarithme de", v)
	if x <= 0.0 and not e:
		erreur("« logarithme de » se calcule sur un nombre plus grand que 0 ; %s ne l'est pas." % extrait(v))
		return null
	return log_js(x)

# ─── Les listes calculées ─────────────────────────────────────────────────

static func _liste_lue(v, mot: String):
	if typeof(v) != TYPE_ARRAY:
		if v == null:
			erreur("« %s » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : »." % mot)
		else:
			erreur("« %s » lit une liste ou un ensemble ; %s n'en est pas un." % [mot, extrait(v)])
		return null
	return v

static func intervalle(debut, fin) -> Array:
	var d := floorf(en_double(debut))
	var f := floorf(en_double(fin))
	var n := f - d + 1.0
	if not (n > 0.0):
		n = 0.0
	if n > 10000.0:
		n = 10000.0
	var l := []
	for i in int(n):
		l.append(d + i)
	return l

static func liste_repetee(nombre, valeur):
	var n := float(nombre) if est_nombre(nombre) else NAN
	if not (is_finite(n) and n == _tronquer(n) and n >= 0.0):
		var ecrit := nombre_js(float(nombre)) if est_nombre(nombre) else en_texte(nombre)
		erreur("« liste de %s fois … » : le nombre d'éléments est un entier, zéro ou plus." % ecrit)
		return null
	if n > 16777216.0:
		erreur("« liste de %s fois … » : cette liste dépasse la limite de 16 777 216 éléments." % nombre_js(n))
		return null
	var l := []
	for i in int(n):
		l.append(copie(valeur))
	return l

static func premier(liste):
	if typeof(liste) == TYPE_ARRAY:
		return copie(liste[0]) if liste.size() > 0 else null
	if typeof(liste) == TYPE_STRING:
		return liste.substr(0, 1) if liste != "" else null
	return null

static func premiers(nombre, liste):
	var l = _liste_lue(liste, "les … premiers de")
	if l == null:
		return null
	var n := _tronquer(en_double(nombre))
	if is_nan(n):
		n = 0.0
	if n < 0.0:
		n = l.size() + n
	if n < 0.0:
		n = 0.0
	if n > l.size():
		n = l.size()
	return l.slice(0, int(n))

static func somme(liste):
	var l = _liste_lue(liste, "somme de")
	if l == null:
		return null
	var s = 0.0
	for x in l:
		s = plus(s, x)
	return s

static func moyenne(liste):
	var l = _liste_lue(liste, "moyenne de")
	if l == null:
		return null
	if l.is_empty():
		return 0.0
	return divise(somme(l), float(l.size()))

static func _extreme(liste, mot: String, sens: int):
	var l = _liste_lue(liste, mot)
	if l == null:
		return null
	if l.is_empty():
		return 0.0
	var r := INF if sens < 0 else -INF
	for v in l:
		var x := en_double(v)
		if is_nan(x):
			return NAN
		if (x < r) if sens < 0 else (x > r):
			r = x
	return r

static func minimum(liste):
	return _extreme(liste, "minimum de", -1)

static func maximum(liste):
	return _extreme(liste, "maximum de", 1)

## Un tri stable (par fusion), comme celui de JavaScript ; « comparer » rend un entier négatif, nul ou positif.
static func _trier(v: Array, comparer: Callable) -> Array:
	var n := v.size()
	var a := v.duplicate()
	var largeur := 1
	while largeur < n:
		var aide := []
		aide.resize(n)
		var g := 0
		while g < n:
			var m := mini(g + largeur, n)
			var d := mini(g + 2 * largeur, n)
			var i := g
			var j := m
			var k := g
			while i < m and j < d:
				if comparer.call(a[j], a[i]) < 0:
					aide[k] = a[j]
					j += 1
				else:
					aide[k] = a[i]
					i += 1
				k += 1
			while i < m:
				aide[k] = a[i]
				i += 1
				k += 1
			while j < d:
				aide[k] = a[j]
				j += 1
				k += 1
			g += 2 * largeur
		a = aide
		largeur *= 2
	return a

static func _comparer_nombres(a, b, decroissant: bool) -> int:
	var x := en_double(a)
	var y := en_double(b)
	if is_nan(x) or is_nan(y):
		return int(is_nan(x)) - int(is_nan(y))
	var o := -1 if x < y else (1 if x > y else 0)
	return -o if decroissant else o

static func _comparer_textes(a, b, decroissant: bool) -> int:
	var o := _comparer_fr(en_texte(a), en_texte(b))
	return -o if decroissant else o

static func trier_nombres(liste, decroissant: bool):
	var l = _liste_lue(liste, "trier")
	if l == null:
		return null
	return _trier(l, func(a, b): return _comparer_nombres(a, b, decroissant))

static func trier_textes(liste, decroissant: bool):
	var l = _liste_lue(liste, "trier")
	if l == null:
		return null
	return _trier(l, func(a, b): return _comparer_textes(a, b, decroissant))

static func trier_par(liste, nom: String, textes: bool, decroissant: bool):
	var l = _liste_lue(liste, "trier … par")
	if l == null:
		return null
	if textes:
		return _trier(l, func(a, b): return _comparer_textes(champ(a, nom), champ(b, nom), decroissant))
	return _trier(l, func(a, b): return _comparer_nombres(champ(a, nom), champ(b, nom), decroissant))

static func grouper(liste, nom: String):
	var l = _liste_lue(liste, "grouper … par")
	if l == null:
		return null
	var groupes := []
	for x in l:
		var valeur = champ(x, nom)
		var trouve := false
		for g in groupes:
			if egal(g["nom"], valeur):
				g["elements"].append(copie(x))
				trouve = true
				break
		if not trouve:
			groupes.append({"nom": copie(valeur), "elements": [copie(x)]})
	return groupes

static func filtrer_dont(liste, test: Callable):
	var l = _liste_lue(liste, "dont")
	if l == null:
		return null
	var r := []
	for x in l:
		if test.call(x):
			r.append(copie(x))
	return r

static func premier_dont(liste, test: Callable):
	var l = _liste_lue(liste, "premier de … dont")
	if l == null:
		return null
	for x in l:
		if test.call(x):
			return copie(x)
	return null

# ─── Les ensembles ────────────────────────────────────────────────────────

static func _cle_ensemble(v) -> String:
	var genre := "string:" if typeof(v) == TYPE_STRING else ("number:" if est_nombre(v) else ("boolean:" if typeof(v) == TYPE_BOOL else ("object:" if v == null else "o:")))
	return genre + (json(v, false) if typeof(v) == TYPE_ARRAY or typeof(v) == TYPE_DICTIONARY else en_texte(v))

static func _sans_doublons(l: Array) -> Array:
	var vus := {}
	var r := []
	for x in l:
		var cle := _cle_ensemble(x)
		if not vus.has(cle):
			vus[cle] = true
			r.append(copie(x))
	return r

static func ensemble_de(liste, mot: String):
	var l = _liste_lue(liste, mot)
	@warning_ignore("incompatible_ternary")
	return null if l == null else _sans_doublons(l)

static func ajouter_unique(liste, valeur) -> void:
	if e:
		return
	var l = _liste_lue(liste, "ajouter … a …")
	if l == null:
		return
	var cle := _cle_ensemble(valeur)
	for x in l:
		if _cle_ensemble(x) == cle:
			return
	l.append(copie(valeur))

static func union(a, b):
	var x = _liste_lue(a, "union de")
	var y = _liste_lue(b, "union de … et")
	if x == null or y == null:
		return null
	return _sans_doublons(x + y)

static func _filtrer_par_ensemble(mot: String, mot_et: String, a, b, garder: bool):
	var y = _liste_lue(b, mot_et)
	if y == null:
		return null
	var dans_y := {}
	for v in y:
		dans_y[_cle_ensemble(v)] = true
	var x = _liste_lue(a, mot)
	if x == null:
		return null
	var r := []
	for v in x:
		if dans_y.has(_cle_ensemble(v)) == garder:
			r.append(v)
	return _sans_doublons(r)

static func intersection(a, b):
	return _filtrer_par_ensemble("intersection de", "intersection de … et", a, b, true)

static func difference(a, b):
	return _filtrer_par_ensemble("difference de", "difference de … et", a, b, false)

static func tranche(liste, debut, fin):
	var l = _liste_lue(liste, "elements … a … de")
	if l == null:
		return null
	var d := _nombre_lu("elements … a … de", debut)
	var f := _nombre_lu("elements … a … de", fin)
	if e:
		return null
	if d != _tronquer(d) or f != _tronquer(f) or d < 1.0 or f < d - 1.0 or f > l.size():
		var n: int = l.size()
		erreur("« elements %s a %s de … » : la liste a %d élément%s, de la position 1 à %d." % [nombre_js(d), nombre_js(f), n, "s" if n > 1 else "", n])
		return null
	return copie(l.slice(int(d) - 1, int(f)))

static func _nombres_lus(mot: String, liste):
	var l = _liste_lue(liste, mot)
	if l == null:
		return null
	var x := []
	for v in l:
		x.append(_nombre_lu(mot, v))
	if l.is_empty():
		erreur("« %s » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide." % mot)
		return null
	return x

static func mediane(liste):
	var x = _nombres_lus("mediane de", liste)
	if x == null:
		return null
	x.sort()
	var n: int = x.size()
	@warning_ignore("integer_division")
	return x[n / 2] if n % 2 == 1 else (x[n / 2 - 1] + x[n / 2]) / 2.0

static func ecart_type(liste):
	var x = _nombres_lus("ecart type de", liste)
	if x == null:
		return null
	var total := 0.0
	for v in x:
		total += v
	var moy: float = total / x.size()
	var ecarts := 0.0
	for v in x:
		ecarts += (v - moy) * (v - moy)
	return sqrt(ecarts / x.size())

# ─── Les fonctions passées comme valeurs ──────────────────────────────────

## Appelle une fonction avec autant de valeurs qu'elle en attend (les manquantes valent rien, comme en JavaScript).
static func _appel(f: Callable, valeurs: Array):
	var attendus := f.get_argument_count()
	var args := valeurs.slice(0, attendus)
	while args.size() < attendus:
		args.append(null)
	return f.callv(args)

static func appeler(nom: String, f, valeurs: Array):
	if e:
		return null
	if typeof(f) != TYPE_CALLABLE:
		erreur("« %s(…) » : « %s » n'est pas une fonction (%s)." % [nom, nom, extrait(f)])
		return null
	return _appel(f, valeurs)

static func _parcours(mot: String, liste, f) -> bool:
	if typeof(liste) != TYPE_ARRAY:
		erreur("« %s … avec » parcourt une liste ; %s n'en est pas une." % [mot, extrait(liste)])
		return false
	if typeof(f) != TYPE_CALLABLE:
		erreur("« %s … avec » attend une fonction ; %s n'en est pas une." % [mot, extrait(f)])
		return false
	return true

static func transformer(liste, f):
	if e or not _parcours("transformer", liste, f):
		return null
	var r := []
	for x in liste:
		r.append(_appel(f, [x]))
		if e:
			return null
	return r

static func filtrer(liste, f):
	if e or not _parcours("filtrer", liste, f):
		return null
	var r := []
	for x in liste:
		var garde = _appel(f, [x])
		if e:
			return null
		if typeof(garde) != TYPE_BOOL:
			erreur("« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu %s." % extrait(garde))
			return null
		if garde:
			r.append(copie(x))
	return r

static func trier_avec(liste, f, decroissant: bool):
	if e or not _parcours("trier", liste, f):
		return null
	var valeurs_triees := []
	for x in liste:
		valeurs_triees.append(_appel(f, [x]))
		if e:
			return null
	var nombres := true
	var textes := true
	for k in valeurs_triees:
		if not est_nombre(k):
			nombres = false
		if typeof(k) != TYPE_STRING:
			textes = false
	if not nombres and not textes:
		for k in valeurs_triees:
			if not est_nombre(k) and typeof(k) != TYPE_STRING:
				erreur("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu %s." % extrait(k))
				return null
		erreur("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu des nombres et des textes mêlés.")
		return null
	var rangs := range(liste.size())
	var tries := _trier(rangs, func(i, j):
		var o := 0
		if nombres:
			o = -1 if float(valeurs_triees[i]) < float(valeurs_triees[j]) else (1 if float(valeurs_triees[i]) > float(valeurs_triees[j]) else 0)
		else:
			o = _comparer_fr(valeurs_triees[i], valeurs_triees[j])
		return -o if decroissant else o)
	var r := []
	for i in tries:
		r.append(copie(liste[i]))
	return r

static func cumuler(liste, f, depart):
	if e or not _parcours("cumuler", liste, f):
		return null
	var cumul = copie(depart)
	for x in liste:
		cumul = _appel(f, [cumul, x])
		if e:
			return null
	return cumul

# ─── Les listes, les fiches, les dictionnaires ────────────────────────────

static func _position_refusee(position, liste) -> void:
	var p := nombre_js(float(position)) if est_nombre(position) else en_texte(position)
	var taille: int = liste.size() if typeof(liste) == TYPE_ARRAY else 0
	var x := float(position) if est_nombre(position) else NAN
	if not (is_finite(x) and x == _tronquer(x)):
		erreur("« element %s de … » : la position est un nombre entier." % p)
	elif taille == 0:
		erreur("« element %s de … » : la liste est vide." % p)
	else:
		erreur("« element %s de … » : la liste a %d élément%s, de la position 1 à %d." % [p, taille, "s" if taille > 1 else "", taille])

static func _position(position, liste) -> int:
	if typeof(liste) != TYPE_ARRAY or not est_nombre(position):
		return -1
	var x := float(position)
	if x != _tronquer(x) or x < 1.0 or x > liste.size():
		return -1
	return int(x) - 1

static func element(position, liste):
	if e:
		return null
	var i := _position(position, liste)
	if i < 0:
		_position_refusee(position, liste)
		return null
	return liste[i]

static func champ(objet, nom: String):
	if objet == null:
		erreur("« %s » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : »." % nom)
		return null
	if typeof(objet) != TYPE_DICTIONARY:
		return null
	return objet.get(nom)

static func champ_facultatif(objet, nom: String):
	if typeof(objet) != TYPE_DICTIONARY:
		return null
	return objet.get(nom)

static func champs(liste, nom: String):
	if typeof(liste) != TYPE_ARRAY:
		erreur("« .%s » sur une liste : ce n'est pas une liste." % nom)
		return null
	var r := []
	for x in liste:
		r.append(copie(champ(x, nom)))
	return r

## « ajouter v a l » : la liste de la variable, changée sur place (elle n'est partagée avec personne).
static func ajouter(liste, valeur) -> void:
	if e:
		return
	if typeof(liste) != TYPE_ARRAY:
		erreur("« ajouter … à … » change une liste ; ce n'en est pas une.")
		return
	liste.append(copie(valeur))

static func retirer(liste, valeur) -> void:
	if e:
		return
	if typeof(liste) != TYPE_ARRAY:
		erreur("« retirer … de … » enlève une valeur d’une liste ; ce n’en est pas une.")
		return
	for i in liste.size():
		if egal(liste[i], valeur):
			liste.remove_at(i)
			return

static func changer_element(liste, position, valeur) -> void:
	if e:
		return
	var i := _position(position, liste)
	if i < 0:
		_position_refusee(position, liste)
		return
	liste[i] = copie(valeur)

## « changer client.adresse.rue par v ».
static func changer_champ(fiche, chemin: Array, valeur) -> void:
	if e:
		return
	if fiche == null:
		erreur("« %s » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : »." % chemin[0])
		return
	if typeof(fiche) != TYPE_DICTIONARY:
		erreur("« changer ….%s par … » change le champ d'une fiche ; ce n'en est pas une." % chemin[0])
		return
	if chemin.size() == 1:
		fiche[chemin[0]] = copie(valeur)
		return
	if not fiche.has(chemin[0]):
		fiche[chemin[0]] = {}
	changer_champ(fiche[chemin[0]], chemin.slice(1), valeur)

static func _pas_un_dictionnaire(v, mot: String) -> void:
	erreur("« %s » lit un dictionnaire ; %s n'en est pas un (variable compte = dictionnaire vide)." % [mot, extrait(v)])

static func changer_cle(dico, cle, valeur) -> void:
	if e:
		return
	if typeof(dico) != TYPE_DICTIONARY:
		_pas_un_dictionnaire(dico, "changer valeur de … dans")
		return
	dico[en_texte(cle)] = copie(valeur)

static func retirer_cle(dico, cle) -> void:
	if e:
		return
	if typeof(dico) != TYPE_DICTIONARY:
		_pas_un_dictionnaire(dico, "retirer la cle … de")
		return
	dico.erase(en_texte(cle))

static func valeur_dans(cle, dico):
	if typeof(dico) != TYPE_DICTIONARY:
		_pas_un_dictionnaire(dico, "valeur de … dans")
		return null
	return copie(dico.get(en_texte(cle)))

static func cles(dico):
	if typeof(dico) != TYPE_DICTIONARY:
		_pas_un_dictionnaire(dico, "cles de")
		return null
	return _trier(dico.keys(), func(a, b): return _comparer_utf16(a, b))

static func a_la_cle(cle, dico) -> bool:
	if typeof(dico) != TYPE_DICTIONARY:
		_pas_un_dictionnaire(dico, "a la cle")
		return false
	return dico.has(en_texte(cle))

## Un indice de tableau de JavaScript (« 10 ») : entier sans zéro devant, plus petit que 2^32 - 1.
static func _cle_indice(k: String) -> bool:
	if k == "" or k.length() > 10 or not k.is_valid_int() or k[0] == "+" or k[0] == "-":
		return false
	if k.length() > 1 and k[0] == "0":
		return false
	return k.to_int() < 4294967295

## L'ordre des clés d'un objet JavaScript : les indices d'abord (croissants), puis les autres dans leur ordre.
static func _ordre_js(cles_dico: Array) -> Array:
	var indices := []
	var autres := []
	for k in cles_dico:
		if _cle_indice(k):
			indices.append(k)
		else:
			autres.append(k)
	indices = _trier(indices, func(a, b): return a.to_int() - b.to_int())
	return indices + autres

# ─── « afficher » : le texte de console.log de Node ───────────────────────

static func _cite(t: String) -> String:
	var guillemet := "'"
	if t.contains("'"):
		if not t.contains("\""):
			guillemet = "\""
		elif not t.contains(String.chr(96)):
			guillemet = String.chr(96)
	var r := guillemet
	for i in t.length():
		var c := t.unicode_at(i)
		var s := t[i]
		if s == guillemet or s == "\\":
			r += "\\" + s
		elif c == 10:
			r += "\\n"
		elif c == 9:
			r += "\\t"
		elif c == 13:
			r += "\\r"
		elif c == 8:
			r += "\\b"
		elif c == 12:
			r += "\\f"
		elif c == 11:
			r += "\\x0B"
		elif c < 0x20 or c == 0x7F:
			r += "\\x%02X" % c
		else:
			r += s
	return r + guillemet

static func _identifiant_js(k: String) -> bool:
	if k == "":
		return false
	for i in k.length():
		var c := k.unicode_at(i)
		var lettre := (c >= 97 and c <= 122) or (c >= 65 and c <= 90) or c == 95
		if not (lettre or (i > 0 and c >= 48 and c <= 57)):
			return false
	return true

## Les éléments d'une liste de plus de six éléments, rangés en colonnes (groupArrayElements de Node).
static func _grouper_colonnes(sortie: Array, total: int, plus_: bool, source: Array, retrait: int) -> Array:
	var n := total - 1 if plus_ else total
	var somme_l := 0
	var plus_long := 0
	var largeurs := []
	for i in n:
		var l := _unites(sortie[i])
		largeurs.append(l)
		somme_l += l + 2
		if plus_long < l:
			plus_long = l
	var vrai_max := plus_long + 2
	if not (vrai_max * 3 + retrait < 80 and (float(somme_l) / vrai_max > 5.0 or plus_long <= 6)):
		return sortie
	var biais := sqrt(vrai_max - float(somme_l) / total)
	var max_biaise := maxf(vrai_max - 3 - biais, 1.0)
	var colonnes_d := roundf(sqrt(2.5 * max_biaise * n) / max_biaise)
	colonnes_d = minf(colonnes_d, floorf((80.0 - retrait) / vrai_max))
	colonnes_d = minf(colonnes_d, 12.0)
	if colonnes_d <= 1.0:
		return sortie
	var colonnes := int(colonnes_d)
	var max_colonne := []
	for i in colonnes:
		var lg := 0
		var j := i
		while j < total:
			if j < n and largeurs[j] > lg:
				lg = largeurs[j]
			j += colonnes
		max_colonne.append(lg + 2)
	var a_droite := true
	for i in mini(source.size(), total):
		if not est_nombre(source[i]):
			a_droite = false
			break
	var lignes := []
	var i := 0
	while i < n:
		var fin := mini(i + colonnes, n)
		var s := ""
		var j := i
		while j < fin - 1:
			var largeur: int = max_colonne[j - i]
			var ecrit: int = largeurs[j] + 2
			if a_droite:
				s += " ".repeat(maxi(largeur - ecrit, 0))
			s += sortie[j] + ", "
			if not a_droite:
				s += " ".repeat(maxi(largeur - ecrit, 0))
			j += 1
		if a_droite:
			s += " ".repeat(maxi(max_colonne[j - i] - 2 - largeurs[j], 0))
		s += sortie[j]
		lignes.append(s)
		i += colonnes
	if plus_:
		lignes.append(sortie[n])
	return lignes

## reduceToSingleString de Node : une seule ligne si elle tient, sinon une entrée par ligne.
static func _reduire(sortie: Array, ouvre: String, ferme: String, profondeur: int, ctx: Dictionary, source, plus_: bool) -> String:
	var n := sortie.size()
	var lignes := sortie
	if source != null and n > 6:
		lignes = _grouper_colonnes(sortie, n, plus_, source, ctx.retrait)
	if ctx.profondeur - profondeur < 3 and lignes.size() == n:
		var debut: int = n + ctx.retrait + ouvre.length() + 10
		var total := n + debut
		var tient := total + n <= 80
		for s in sortie:
			if not tient:
				break
			total += _unites(s)
			if total > 80:
				tient = false
		for s in sortie:
			if s.contains("\n"):
				tient = false
		if tient:
			return ouvre + " " + ", ".join(PackedStringArray(sortie)) + " " + ferme
	var r := ouvre
	var marge := " ".repeat(ctx.retrait + 2)
	for i in lignes.size():
		r += (",\n" if i > 0 else "\n") + marge + lignes[i]
	return r + "\n" + " ".repeat(ctx.retrait) + ferme

static func _inspecter(v, profondeur: int, ctx: Dictionary, haut: bool) -> String:
	match typeof(v):
		TYPE_NIL:
			return "null"
		TYPE_BOOL:
			return "vrai" if v else "faux"
		TYPE_FLOAT, TYPE_INT:
			return nombre_js(float(v))
		TYPE_STRING:
			return v if haut else _cite(v)
		TYPE_CALLABLE:
			if v.is_custom():
				return "[Function (anonymous)]"
			return "[Function: %s]" % v.get_method()
		TYPE_ARRAY:
			if v.is_empty():
				return "[]"
			if profondeur > 2:
				return "[Array]"
			ctx.profondeur = profondeur + 1
			var n := mini(v.size(), 100)
			var sortie := []
			for i in n:
				ctx.retrait += 2
				sortie.append(_inspecter(v[i], profondeur + 1, ctx, false))
				ctx.retrait -= 2
			if v.size() > 100:
				var r: int = v.size() - 100
				sortie.append("... %d more item%s" % [r, "s" if r > 1 else ""])
			return _reduire(sortie, "[", "]", profondeur + 1, ctx, v, v.size() > 100)
		TYPE_DICTIONARY:
			if v.is_empty():
				return "{}"
			if profondeur > 2:
				return "[Object]"
			ctx.profondeur = profondeur + 1
			var sortie := []
			for k in _ordre_js(v.keys()):
				var cle: String = k if _identifiant_js(k) else _cite(k)
				ctx.retrait += 2
				sortie.append(cle + ": " + _inspecter(v[k], profondeur + 1, ctx, false))
				ctx.retrait -= 2
			return _reduire(sortie, "{", "}", profondeur + 1, ctx, null, false)
	return ""

## Dans un jeu, l'interface montre les messages (en haut, quelques secondes, comme sur le web) : humalis_interface.gd.
static var afficheur := Callable()

## « afficher … » (ou « afficher erreur … » sur la sortie d'erreur).
static func afficher(v, sur_erreur := false) -> void:
	if e:
		return
	var t := _inspecter(v, 0, {"profondeur": 0, "retrait": 0}, true)
	if afficheur.is_valid():
		afficheur.call(en_texte(v) if typeof(v) == TYPE_STRING else t, sur_erreur)
	elif sur_erreur:
		printerr(t)
	else:
		print(t)

# ─── Le JSON ───────────────────────────────────────────────────────────────

const PROFONDEUR_JSON_MAX := 256

static func _json_texte(t: String) -> String:
	var morceaux := PackedStringArray(["\""])
	var debut := 0
	for i in t.length():
		var c := t.unicode_at(i)
		var echappe := ""
		if c == 34:
			echappe = "\\\""
		elif c == 92:
			echappe = "\\\\"
		elif c == 10:
			echappe = "\\n"
		elif c == 13:
			echappe = "\\r"
		elif c == 9:
			echappe = "\\t"
		elif c == 8:
			echappe = "\\b"
		elif c == 12:
			echappe = "\\f"
		elif c < 0x20:
			echappe = "\\u%04x" % c
		if echappe != "":
			if i > debut:
				morceaux.append(t.substr(debut, i - debut))
			morceaux.append(echappe)
			debut = i + 1
	if t.length() > debut:
		morceaux.append(t.substr(debut, t.length() - debut))
	morceaux.append("\"")
	return "".join(morceaux)

## JSON.stringify ; « trier » range les clés (l'ordre de « en json de »).
static func json(v, trier: bool, profondeur := 0) -> String:
	if profondeur > PROFONDEUR_JSON_MAX:
		erreur("« en json » : valeur cyclique ou trop imbriquée (au plus %d niveaux)." % PROFONDEUR_JSON_MAX)
		return "null"
	match typeof(v):
		TYPE_NIL, TYPE_CALLABLE:
			return "null"
		TYPE_BOOL:
			return "true" if v else "false"
		TYPE_FLOAT, TYPE_INT:
			return nombre_js(float(v)) if is_finite(float(v)) else "null"
		TYPE_STRING:
			return _json_texte(v)
		TYPE_ARRAY:
			var morceaux := PackedStringArray()
			for x in v:
				morceaux.append(json(x, trier, profondeur + 1))
				if e:
					return "null"
			return "[" + ",".join(morceaux) + "]"
		TYPE_DICTIONARY:
			var depart: Array = v.keys()
			if trier:
				depart = _trier(depart, func(a, b): return _comparer_utf16(a, b))
			var morceaux := PackedStringArray()
			for k in _ordre_js(depart):
				morceaux.append(_json_texte(str(k)) + ":" + json(v[k], trier, profondeur + 1))
				if e:
					return "null"
			return "{" + ",".join(morceaux) + "}"
	return "null"

static func en_json(v) -> String:
	return json(v, true)

static var _j_texte := ""
static var _j_i := 0
static var _j_source := ""

static func _json_refuse() -> void:
	if _j_i >= _j_texte.length():
		erreur("« lire json » : ce texte n'est pas du JSON valide (fin inattendue).")
		return
	var c := _j_texte.unicode_at(_j_i)
	var car := ("\\x%02X" % c) if c < 0x20 or c == 0x7f else _j_texte[_j_i]
	erreur("« lire json » : ce texte n'est pas du JSON valide (caractère « %s » inattendu dans \"%s\")." % [car, extrait(_j_source)])

static func _json_espaces() -> void:
	while _j_i < _j_texte.length() and _j_texte[_j_i] in [" ", "\t", "\n", "\r"]:
		_j_i += 1

static func _json_chaine():
	_j_i += 1
	var morceaux := PackedStringArray()
	var debut_morceau := _j_i
	while _j_i < _j_texte.length():
		var code_c := _j_texte.unicode_at(_j_i)
		if code_c == 0x22:
			if _j_i > debut_morceau:
				morceaux.append(_j_texte.substr(debut_morceau, _j_i - debut_morceau))
			_j_i += 1
			return "".join(morceaux)
		if code_c < 0x20:
			_json_refuse()
			return null
		if code_c == 0x5c:
			if _j_i > debut_morceau:
				morceaux.append(_j_texte.substr(debut_morceau, _j_i - debut_morceau))
			_j_i += 1
			if _j_i >= _j_texte.length():
				break
			var s := _j_texte[_j_i]
			var simples := {"\"": "\"", "\\": "\\", "/": "/", "b": String.chr(8), "f": String.chr(12), "n": "\n", "r": "\r", "t": "\t"}
			if simples.has(s):
				morceaux.append(simples[s])
				_j_i += 1
				debut_morceau = _j_i
				continue
			if s == "u" and _j_i + 4 < _j_texte.length() and _j_texte.substr(_j_i + 1, 4).is_valid_hex_number():
				var code := _j_texte.substr(_j_i + 1, 4).hex_to_int()
				_j_i += 5
				if code >= 0xD800 and code <= 0xDBFF and _j_texte.substr(_j_i, 2) == "\\u" and _j_texte.substr(_j_i + 2, 4).is_valid_hex_number():
					var bas := _j_texte.substr(_j_i + 2, 4).hex_to_int()
					if bas >= 0xDC00 and bas <= 0xDFFF:
						code = 0x10000 + ((code - 0xD800) << 10) + (bas - 0xDC00)
						_j_i += 6
				morceaux.append(String.chr(code))
				debut_morceau = _j_i
				continue
			_json_refuse()
			return null
		_j_i += 1
	_json_refuse()
	return null

static func _json_valeur(profondeur: int):
	if profondeur > PROFONDEUR_JSON_MAX:
		erreur("« lire json » : ce JSON est trop imbriqué (au plus %d niveaux)." % PROFONDEUR_JSON_MAX)
		return null
	_json_espaces()
	if _j_i >= _j_texte.length():
		_json_refuse()
		return null
	var c := _j_texte[_j_i]
	if c == "{":
		_j_i += 1
		var d := {}
		_json_espaces()
		if _j_i < _j_texte.length() and _j_texte[_j_i] == "}":
			_j_i += 1
			return d
		while true:
			_json_espaces()
			if _j_i >= _j_texte.length() or _j_texte[_j_i] != "\"":
				_json_refuse()
				return null
			var cle = _json_chaine()
			if e:
				return null
			_json_espaces()
			if _j_i >= _j_texte.length() or _j_texte[_j_i] != ":":
				_json_refuse()
				return null
			_j_i += 1
			d[cle] = _json_valeur(profondeur + 1)
			if e:
				return null
			_json_espaces()
			if _j_i < _j_texte.length() and _j_texte[_j_i] == ",":
				_j_i += 1
				continue
			if _j_i < _j_texte.length() and _j_texte[_j_i] == "}":
				_j_i += 1
				return d
			_json_refuse()
			return null
	if c == "[":
		_j_i += 1
		var l := []
		_json_espaces()
		if _j_i < _j_texte.length() and _j_texte[_j_i] == "]":
			_j_i += 1
			return l
		while true:
			l.append(_json_valeur(profondeur + 1))
			if e:
				return null
			_json_espaces()
			if _j_i < _j_texte.length() and _j_texte[_j_i] == ",":
				_j_i += 1
				continue
			if _j_i < _j_texte.length() and _j_texte[_j_i] == "]":
				_j_i += 1
				return l
			_json_refuse()
			return null
	if c == "\"":
		return _json_chaine()
	for mot in [["true", true], ["false", false], ["null", null]]:
		if _j_texte.substr(_j_i, mot[0].length()) == mot[0]:
			_j_i += mot[0].length()
			return mot[1]
	var debut := _j_i
	if _j_i < _j_texte.length() and _j_texte[_j_i] == "-":
		_j_i += 1
	if _j_i >= _j_texte.length() or not (_j_texte[_j_i] >= "0" and _j_texte[_j_i] <= "9"):
		_json_refuse()
		return null
	if _j_texte[_j_i] == "0":
		_j_i += 1
	else:
		while _j_i < _j_texte.length() and _j_texte[_j_i] >= "0" and _j_texte[_j_i] <= "9":
			_j_i += 1
	if _j_i < _j_texte.length() and _j_texte[_j_i] == ".":
		_j_i += 1
		if _j_i >= _j_texte.length() or not (_j_texte[_j_i] >= "0" and _j_texte[_j_i] <= "9"):
			_json_refuse()
			return null
		while _j_i < _j_texte.length() and _j_texte[_j_i] >= "0" and _j_texte[_j_i] <= "9":
			_j_i += 1
	if _j_i < _j_texte.length() and _j_texte[_j_i] in ["e", "E"]:
		_j_i += 1
		if _j_i < _j_texte.length() and _j_texte[_j_i] in ["+", "-"]:
			_j_i += 1
		if _j_i >= _j_texte.length() or not (_j_texte[_j_i] >= "0" and _j_texte[_j_i] <= "9"):
			_json_refuse()
			return null
		while _j_i < _j_texte.length() and _j_texte[_j_i] >= "0" and _j_texte[_j_i] <= "9":
			_j_i += 1
	return lire_decimal(_j_texte.substr(debut, _j_i - debut))

static func lire_json(texte):
	if e:
		return null
	_j_texte = _ou_vide(texte)
	_j_source = _j_texte
	_j_i = 0
	var v = _json_valeur(0)
	if e:
		return null
	_json_espaces()
	if _j_i < _j_texte.length():
		_json_refuse()
		return null
	return v

static func dictionnaire_vide() -> Dictionary:
	return {}

# ─── « noter » ─────────────────────────────────────────────────────────────

static func _apercu(v, profondeur: int) -> String:
	match typeof(v):
		TYPE_NIL:
			return "rien"
		TYPE_BOOL:
			return "vrai" if v else "faux"
		TYPE_FLOAT, TYPE_INT:
			var x := float(v)
			if not is_finite(x):
				return nombre_js(x)
			return _nombre_fr(x, 0, 6, " ")
		TYPE_STRING:
			return _json_texte(v)
		TYPE_ARRAY:
			var n: int = v.size()
			if profondeur > 0:
				return "[%d élément%s]" % [n, "s" if n > 1 else ""]
			var morceaux := PackedStringArray()
			for i in mini(n, 5):
				morceaux.append(_apercu(v[i], profondeur + 1))
			var r := "[" + ", ".join(morceaux)
			if n > 5:
				r += ", … (%d éléments)" % n
			return r + "]"
		TYPE_DICTIONARY:
			if profondeur > 1:
				return "{…}"
			var ordre := _ordre_js(v.keys())
			var morceaux := PackedStringArray()
			for i in mini(ordre.size(), 8):
				morceaux.append(ordre[i] + ": " + _apercu(v[ordre[i]], profondeur + 1))
			return "{ " + ", ".join(morceaux) + (", …" if ordre.size() > 8 else "") + " }"
		TYPE_CALLABLE:
			return "function"
	return "{}"

## « noter a et b » : la sortie d'erreur, avec le lieu ; rien en version publiée ni quand NODE_ENV vaut production.
static func noter(lieu: String, libelles: Array, valeurs: Array, titres: Array) -> void:
	if e or not OS.is_debug_build() or OS.get_environment("NODE_ENV") == "production":
		return
	var r := ("[" + lieu + "] ") if lieu != "" else ""
	var morceaux := PackedStringArray()
	for i in valeurs.size():
		if titres[i]:
			morceaux.append(en_texte(valeurs[i]))
		else:
			morceaux.append(libelles[i] + " = " + _apercu(valeurs[i], 0))
	printerr(r + " ; ".join(morceaux))

# ─── L'empreinte, base64, l'identifiant unique ────────────────────────────

static func empreinte(texte) -> String:
	return _ou_vide(texte).sha256_text()

static func en_base64(texte) -> String:
	return Marshalls.utf8_to_base64(_ou_vide(texte))

static func en_hexadecimal(texte) -> String:
	return _ou_vide(texte).to_utf8_buffer().hex_encode()

static func depuis_base64(texte) -> String:
	return Marshalls.base64_to_utf8(_ou_vide(texte))

static func identifiant_unique() -> String:
	var octets := PackedByteArray()
	for i in 16:
		octets.append(randi() & 0xFF)
	octets[6] = (octets[6] & 0x0F) | 0x40
	octets[8] = (octets[8] & 0x3F) | 0x80
	var h := octets.hex_encode()
	return "%s-%s-%s-%s-%s" % [h.substr(0, 8), h.substr(8, 4), h.substr(12, 4), h.substr(16, 4), h.substr(20, 12)]

# ─── Les dates ─────────────────────────────────────────────────────────────

static func _div(a: int, b: int) -> int:
	return floori(float(a) / float(b))

## Les jours depuis le 1er janvier 1970 (calendrier grégorien, sans fuseau).
static func _jours_depuis_1970(a: int, m: int, j: int) -> int:
	if m <= 2:
		a -= 1
	var ere := _div(a, 400)
	var annee_ere := a - ere * 400
	@warning_ignore("integer_division")
	var jour_annee := (153 * (m + (-3 if m > 2 else 9)) + 2) / 5 + j - 1
	@warning_ignore("integer_division")
	var jour_ere := annee_ere * 365 + annee_ere / 4 - annee_ere / 100 + jour_annee
	return ere * 146097 + jour_ere - 719468

static func _date_de_jours(z: int) -> Array:
	z += 719468
	var ere := _div(z, 146097)
	var jour_ere := z - ere * 146097
	@warning_ignore("integer_division")
	var annee_ere := (jour_ere - jour_ere / 1460 + jour_ere / 36524 - jour_ere / 146096) / 365
	@warning_ignore("integer_division")
	var jour_annee := jour_ere - (365 * annee_ere + annee_ere / 4 - annee_ere / 100)
	@warning_ignore("integer_division")
	var mp := (5 * jour_annee + 2) / 153
	@warning_ignore("integer_division")
	var j := jour_annee - (153 * mp + 2) / 5 + 1
	var m := mp + 3 if mp < 10 else mp - 9
	return [annee_ere + ere * 400 + (1 if m <= 2 else 0), m, j]

static func _jours_du_mois(a: int, m: int) -> int:
	return _jours_depuis_1970(a + 1 if m == 12 else a, 1 if m == 12 else m + 1, 1) - _jours_depuis_1970(a, m, 1)

## « AAAA-MM-JJ » au début du texte : le nombre de jours, ou null.
## Un instant avec son fuseau (« 2026-12-10T23:00:00Z ») : son jour ici, « AAAA-MM-JJ ». Un jour seul, ou une heure sans
## fuseau, reste le jour écrit. Godot ne connaît que le décalage d'aujourd'hui : près de minuit, un instant de l'autre
## saison (heure d'été ou d'hiver) peut tomber la veille ou le lendemain.
static func _jour_local(v: String) -> String:
	var motif := RegEx.create_from_string("^([0-9]{4}-[0-9]{2}-[0-9]{2})[Tt ]([0-9]{2}):([0-9]{2})(?::([0-9]{2})(?:\\.[0-9]+)?)?(?:[Zz]|([+-])([0-9]{2}):?([0-9]{2}))$")
	var m := motif.search(v)
	if m == null:
		return v
	var d = _lire_date(m.get_string(1))
	if d == null:
		return v
	var minutes: int = d * 1440 + m.get_string(2).to_int() * 60 + m.get_string(3).to_int()
	minutes -= (m.get_string(6).to_int() * 60 + m.get_string(7).to_int()) * (-1 if m.get_string(5) == "-" else 1)
	return _date_texte(_div(minutes + int(Time.get_time_zone_from_system().bias), 1440))

static func _lire_date(v):
	if typeof(v) != TYPE_STRING or v.length() < 10:
		return null
	if v.length() > 10:
		v = _jour_local(v)
	for i in 10:
		if i == 4 or i == 7:
			if v[i] != "-":
				return null
		elif not (v[i] >= "0" and v[i] <= "9"):
			return null
	var a: int = v.substr(0, 4).to_int()
	var m: int = v.substr(5, 2).to_int()
	var j: int = v.substr(8, 2).to_int()
	if m < 1 or m > 12 or j < 1 or j > 31:
		return null
	return _jours_depuis_1970(a, m, 1) + j - 1

static func _date_texte(jours: int) -> String:
	var d := _date_de_jours(jours)
	return "%04d-%02d-%02d" % [d[0], d[1], d[2]]

static func formater_date(v) -> String:
	if v == null or (typeof(v) == TYPE_STRING and v == ""):
		return ""
	var jours = _lire_date(v)
	if jours == null:
		return en_texte(v)
	var mois := ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]
	var d := _date_de_jours(jours)
	return "%d %s %d" % [d[2], mois[d[1] - 1], d[0]]

static func date_du_jour() -> String:
	var d := Time.get_date_dict_from_system()
	return "%04d-%02d-%02d" % [d.year, d.month, d.day]

static func maintenant() -> String:
	var ms := int(Time.get_unix_time_from_system() * 1000.0)
	var secondes := _div(ms, 1000)
	var jours := _div(secondes, 86400)
	var r := secondes - jours * 86400
	var d := _date_de_jours(jours)
	@warning_ignore("integer_division")
	return "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ" % [d[0], d[1], d[2], r / 3600, r / 60 % 60, r % 60, ms - secondes * 1000]

static func decaler_date(date, nombre, signe: int, unite: String) -> String:
	if date == null or (typeof(date) == TYPE_STRING and date == ""):
		return ""
	var jours = _lire_date(date)
	if jours == null:
		return ""
	var n := _tronquer(en_double(nombre)) * signe
	if not is_finite(n):
		return ""
	if unite == "mois":
		var d := _date_de_jours(jours)
		var total: int = d[0] * 12 + (d[1] - 1) + int(n)
		var na := _div(total, 12)
		var nm := total - na * 12 + 1
		return _date_texte(_jours_depuis_1970(na, nm, mini(d[2], _jours_du_mois(na, nm))))
	return _date_texte(jours + int(n) * (7 if unite == "semaines" else 1))

static func jours_entre(debut, fin):
	if debut == null or fin == null or (typeof(debut) == TYPE_STRING and debut == "") or (typeof(fin) == TYPE_STRING and fin == ""):
		return 0.0
	var a = _lire_date(debut)
	var b = _lire_date(fin)
	if a == null or b == null:
		return NAN
	return float(b - a)

static func _date_lue(mot: String, date):
	var s := _ou_vide(date)
	var ok := s.length() >= 10
	for i in 10:
		if not ok:
			break
		ok = (s[i] == "-") if (i == 4 or i == 7) else (s[i] >= "0" and s[i] <= "9")
	if not ok:
		erreur("« %s » lit une date (AAAA-MM-JJ) ; %s n'en est pas une." % [mot, extrait(date)])
		return null
	s = _jour_local(s)
	return [s.substr(0, 4).to_int(), s.substr(5, 2).to_int(), s.substr(8, 2).to_int()]

static func partie_date(date, partie: int):
	var d = _date_lue(["annee de", "mois de", "jour du mois de"][partie], date)
	@warning_ignore("incompatible_ternary")
	return null if d == null else float(d[partie])

static func jour_de_la_semaine(date):
	var d = _date_lue("jour de la semaine de", date)
	if d == null:
		return null
	var total: int = d[0] * 12 + (d[1] - 1)
	var na := _div(total, 12)
	var nm := total - na * 12 + 1
	var z: int = _jours_depuis_1970(na, nm, 1) + d[2] - 1
	return ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][((z % 7) + 7 + 4) % 7]

# ─── Les fichiers et le système ───────────────────────────────────────────

static func _chemin(v) -> String:
	var c := en_texte(v)
	if c.is_absolute_path() or dossier == "":
		return c
	return dossier.path_join(c)

static func _raison_fichier(code: int) -> String:
	match code:
		ERR_FILE_NOT_FOUND, ERR_DOES_NOT_EXIST:
			return "il n'existe pas"
		ERR_FILE_NO_PERMISSION, ERR_UNAUTHORIZED:
			return "l'accès est refusé"
	return error_string(code)

static func lire_fichier(chemin):
	if e:
		return null
	var c := en_texte(chemin)
	var f := FileAccess.open(_chemin(chemin), FileAccess.READ)
	if f == null:
		var raison := "c'est un dossier" if DirAccess.dir_exists_absolute(_chemin(chemin)) else _raison_fichier(FileAccess.get_open_error())
		erreur("« lire le fichier » : impossible de lire « %s » (%s)." % [c, raison])
		return null
	var texte := f.get_buffer(f.get_length()).get_string_from_utf8()
	f.close()
	return texte

static func ecrire_fichier(chemin, texte, ajouter_a_la_fin: bool) -> void:
	if e:
		return
	var c := en_texte(chemin)
	var mot := "ajouter … au fichier" if ajouter_a_la_fin else "ecrire … dans le fichier"
	var f: FileAccess
	if ajouter_a_la_fin and FileAccess.file_exists(_chemin(chemin)):
		f = FileAccess.open(_chemin(chemin), FileAccess.READ_WRITE)
		if f != null:
			f.seek_end()
	else:
		f = FileAccess.open(_chemin(chemin), FileAccess.WRITE)
	if f == null:
		erreur("« %s » : impossible d'écrire « %s » (%s)." % [mot, c, _raison_fichier(FileAccess.get_open_error())])
		return
	f.store_buffer(((_ou_vide(texte) + "\n") if ajouter_a_la_fin else en_texte(texte)).to_utf8_buffer())
	f.close()

static func fichiers_du_dossier(chemin):
	var c := en_texte(chemin)
	var d := DirAccess.open(_chemin(chemin))
	if d == null:
		erreur("« fichiers du dossier » : impossible de lire « %s » (%s)." % [c, _raison_fichier(DirAccess.get_open_error())])
		return null
	d.include_hidden = true
	var noms := []
	for n in d.get_files():
		noms.append(n)
	for n in d.get_directories():
		noms.append(n)
	return _trier(noms, func(a, b): return _comparer_utf16(a, b))

static func fichier_existe(chemin) -> bool:
	var c := _chemin(chemin)
	return FileAccess.file_exists(c) or DirAccess.dir_exists_absolute(c)

static func creer_dossier(chemin) -> void:
	if e:
		return
	var code := DirAccess.make_dir_recursive_absolute(_chemin(chemin))
	if code != OK:
		erreur("« creer le dossier » : impossible de créer « %s » (%s)." % [en_texte(chemin), _raison_fichier(code)])

static func supprimer_fichier(chemin) -> void:
	if e:
		return
	var code := DirAccess.remove_absolute(_chemin(chemin)) if FileAccess.file_exists(_chemin(chemin)) else ERR_FILE_NOT_FOUND
	if code != OK:
		erreur("« supprimer le fichier » : impossible de supprimer « %s » (%s)." % [en_texte(chemin), _raison_fichier(code)])

static func environnement(nom):
	var cle := en_texte(nom)
	@warning_ignore("incompatible_ternary")
	return OS.get_environment(cle) if OS.has_environment(cle) else null

static func lignes_du_fichier(chemin):
	var texte = lire_fichier(chemin)
	if texte == null:
		return null
	var lignes := []
	for l in texte.split("\n"):
		lignes.append(l.trim_suffix("\r"))
	if not lignes.is_empty() and lignes[-1] == "":
		lignes.pop_back()
	return lignes

# ─── Les matrices ──────────────────────────────────────────────────────────
# Une matrice est une liste de lignes de nombres, toutes de même longueur ; le déterminant par Bareiss, l'inverse par
# Gauss-Jordan, les résultats à virgule arrondis à 12 chiffres significatifs (comme les autres cibles).

## La matrice lue, vérifiée : [lignes, colonnes, nombres rangés ligne par ligne], ou null après l'erreur.
static func _matrice_lue(mot: String, valeur):
	if e:
		return null
	if typeof(valeur) != TYPE_ARRAY or valeur.is_empty():
		erreur("« %s » lit une matrice : une liste de lignes de nombres (matrice [[1, 2], [3, 4]]) ; %s n'en est pas une." % [mot, extrait(valeur)])
		return null
	for i in valeur.size():
		var ligne_m = valeur[i]
		if typeof(ligne_m) != TYPE_ARRAY or ligne_m.is_empty():
			erreur("« %s » lit une matrice : chaque ligne est une liste d'au moins un nombre ; la ligne %d est %s." % [mot, i + 1, extrait(ligne_m)])
			return null
		for x in ligne_m:
			_nombre_lu(mot, x)
	if e:
		return null
	var colonnes: int = valeur[0].size()
	var nombres := PackedFloat64Array()
	var egales := true
	for ligne_m in valeur:
		if ligne_m.size() != colonnes:
			egales = false
		for x in ligne_m:
			nombres.append(en_double(x))
	if not egales:
		var tailles := PackedStringArray()
		for ligne_m in valeur:
			tailles.append(str(ligne_m.size()))
		erreur("« %s » : chaque ligne d'une matrice a autant de nombres ; ici %s." % [mot, ", ".join(tailles)])
		return null
	return [valeur.size(), colonnes, nombres]

static func _depuis_matrice(lignes: int, colonnes: int, v: PackedFloat64Array) -> Array:
	var r := []
	for i in lignes:
		var ligne_m := []
		for j in colonnes:
			ligne_m.append(v[i * colonnes + j])
		r.append(ligne_m)
	return r

const _PUISS10 := [1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22]

## Arrondi décimal à 12 chiffres significatifs (nettoyage à 14 chiffres puis moitié en s'éloignant de zéro) ; -0 devient 0.
static func _douze_chiffres(x: float) -> float:
	if not is_finite(x) or x == 0.0:
		return 0.0 if x == 0.0 else x
	var ax := absf(x)
	var d: String
	var n: int
	if ax >= 1e-10 and ax < 1e15:
		var exp10 := int(floorf(log(ax) / log(10.0)))
		var dec := maxi(1, 20 - exp10)
		var f := ("%." + str(dec) + "f") % ax
		var point := f.find(".")
		d = f.replace(".", "")
		n = point if point >= 0 else f.length()
		while d.length() > 1 and d[0] == "0":
			d = d.substr(1)
			n -= 1
	else:
		var c := _chiffres(ax)
		d = c[0]
		n = c[1]
	if d.length() <= 12:
		return x
	var chiffres := d.to_utf8_buffer()
	if chiffres.size() > 14 and chiffres[14] >= 53:
		var i14 := 13
		while i14 >= 0 and chiffres[i14] == 57:
			chiffres[i14] = 48
			i14 -= 1
		if i14 >= 0:
			chiffres[i14] += 1
		else:
			chiffres.insert(0, 49)
			n += 1
	var garde := chiffres.slice(0, 12)
	if chiffres[12] >= 53:
		var i := 11
		while i >= 0 and garde[i] == 57:
			garde[i] = 48
			i -= 1
		if i >= 0:
			garde[i] += 1
		else:
			garde.insert(0, 49)
			garde.resize(12)
			n += 1
	var s := garde.get_string_from_utf8()
	var k := 12 - n
	var r: float
	if k >= 0 and k <= 22:
		r = float(s.to_int()) / _PUISS10[k]
	elif k < 0 and -k <= 22:
		r = float(s.to_int()) * _PUISS10[-k]
	else:
		while s.length() > 1 and s[s.length() - 1] == "0":
			s = s.substr(0, s.length() - 1)
		var corps := s[0] if s.length() == 1 else (s[0] + "." + s.substr(1))
		r = (corps + "e" + str(n - 1)).to_float()
	if r == 0.0:
		return 0.0
	return -r if x < 0.0 else r

static func _tous_entiers(v: PackedFloat64Array) -> bool:
	for x in v:
		if not is_finite(x) or x != _tronquer(x):
			return false
	return true

static func _arrondi_resultat_matrice(x: float, entiers: bool) -> float:
	if not is_finite(x) or x == 0.0:
		return 0.0 if x == 0.0 else x
	if entiers and x == _tronquer(x) and absf(x) <= 9007199254740991.0:
		return x
	return _douze_chiffres(x)

static func _s(n: int) -> String:
	return "s" if n > 1 else ""

static func matrice(valeur):
	var m = _matrice_lue("matrice", valeur)
	@warning_ignore("incompatible_ternary")
	return null if m == null else _depuis_matrice(m[0], m[1], m[2])

static func produit_matrices(a, b):
	var x = _matrice_lue("fois", a)
	var y = _matrice_lue("fois", b)
	if x == null or y == null:
		return null
	if x[1] != y[0]:
		erreur("« a fois b » : la première matrice a %d colonne%s, la seconde %d ligne%s ; il en faut autant." % [x[1], _s(x[1]), y[0], _s(y[0])])
		return null
	var entiers := _tous_entiers(x[2]) and _tous_entiers(y[2])
	var r := PackedFloat64Array()
	r.resize(x[0] * y[1])
	for i in x[0]:
		for j in y[1]:
			var total := 0.0
			for k in y[0]:
				total += x[2][i * x[1] + k] * y[2][k * y[1] + j]
			r[i * y[1] + j] = _arrondi_resultat_matrice(total, entiers)
	return _depuis_matrice(x[0], y[1], r)

static func _ajout_matrices(mot: String, a, b, signe: float):
	var x = _matrice_lue(mot, a)
	var y = _matrice_lue(mot, b)
	if x == null or y == null:
		return null
	if x[0] != y[0] or x[1] != y[1]:
		erreur("« %s » réunit deux matrices de même taille ; ici %d × %d et %d × %d." % [mot, x[0], x[1], y[0], y[1]])
		return null
	var r := PackedFloat64Array()
	for i in x[2].size():
		r.append(x[2][i] + signe * y[2][i])
	return _depuis_matrice(x[0], x[1], r)

static func addition_matrices(a, b):
	return _ajout_matrices("+", a, b, 1.0)

static func soustraction_matrices(a, b):
	return _ajout_matrices("-", a, b, -1.0)

static func echelle_matrice(k, a):
	var n := _nombre_lu("*", k)
	var x = _matrice_lue("*", a)
	if x == null:
		return null
	var r := PackedFloat64Array()
	for v in x[2]:
		r.append(n * v)
	return _depuis_matrice(x[0], x[1], r)

static func transposee(a):
	var x = _matrice_lue("transposee de", a)
	if x == null:
		return null
	var r := PackedFloat64Array()
	r.resize(x[2].size())
	for i in x[0]:
		for j in x[1]:
			r[j * x[0] + i] = x[2][i * x[1] + j]
	return _depuis_matrice(x[1], x[0], r)

static func _matrice_carree(mot: String, a):
	var x = _matrice_lue(mot, a)
	if x == null:
		return null
	if x[0] != x[1]:
		erreur("« %s » se calcule sur une matrice carrée ; celle-ci a %d ligne%s et %d colonne%s." % [mot, x[0], _s(x[0]), x[1], _s(x[1])])
		return null
	return x

## a·d − b·c pour des entiers : les restes des deux multiplications sont repris, la différence ne se perd pas.
static func _mineur_entier(a: float, b: float, c: float, d: float) -> float:
	return (a * d - b * c) + (_reste_produit(a, d) - _reste_produit(b, c))

## Ce que l'arrondi de x × y a perdu, exactement (produit de Dekker).
static func _reste_produit(x: float, y: float) -> float:
	var p := x * y
	var tx := 134217729.0 * x
	var xh := tx - (tx - x)
	var xl := x - xh
	var ty := 134217729.0 * y
	var yh := ty - (ty - y)
	var yl := y - yh
	return ((xh * yh - p) + xh * yl + xl * yh) + xl * yl

## Le déterminant par la méthode de Bareiss (les nombres sont changés sur place).
static func _bareiss(n: int, m: PackedFloat64Array, entiers: bool) -> float:
	var signe := 1.0
	var precedent := 1.0
	for k in n - 1:
		if m[k * n + k] == 0.0:
			var r := k + 1
			while r < n and m[r * n + k] == 0.0:
				r += 1
			if r == n:
				return 0.0
			for j in n:
				var t := m[k * n + j]
				m[k * n + j] = m[r * n + j]
				m[r * n + j] = t
			signe = -signe
		for i in range(k + 1, n):
			for j in range(k + 1, n):
				m[i * n + j] = (m[i * n + j] * m[k * n + k] - m[i * n + k] * m[k * n + j]) / precedent
		precedent = m[k * n + k]
	var d := signe * m[(n - 1) * n + n - 1]
	return _arrondi_resultat_matrice(d, entiers)

static func determinant(a):
	var x = _matrice_carree("determinant de", a)
	if x == null:
		return null
	var entiers := _tous_entiers(x[2])
	if x[0] == 2 and entiers:
		var d := _mineur_entier(x[2][0], x[2][1], x[2][2], x[2][3])
		if is_finite(d):
			return _arrondi_resultat_matrice(d, true)
	var nombres: PackedFloat64Array = x[2].duplicate()
	return _bareiss(x[0], nombres, entiers)

static func inverse_matrice(a):
	var x = _matrice_carree("matrice inverse de", a)
	if x == null:
		return null
	var n: int = x[0]
	if n == 2 and _tous_entiers(x[2]):
		var det := _mineur_entier(x[2][0], x[2][1], x[2][2], x[2][3])
		if det == 0.0:
			erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
			return null
		if is_finite(det):
			return [
				[_douze_chiffres(x[2][3] / det), _douze_chiffres(-x[2][1] / det)],
				[_douze_chiffres(-x[2][2] / det), _douze_chiffres(x[2][0] / det)],
			]
	var copie_m: PackedFloat64Array = x[2].duplicate()
	if _bareiss(n, copie_m, _tous_entiers(x[2])) == 0.0:
		erreur("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).")
		return null
	var l := 2 * n
	var m := PackedFloat64Array()
	m.resize(n * l)
	for i in n:
		for j in n:
			m[i * l + j] = x[2][i * n + j]
		m[i * l + n + i] = 1.0
	for k in n:
		var pivot := k
		for i in range(k + 1, n):
			if absf(m[i * l + k]) > absf(m[pivot * l + k]):
				pivot = i
		for j in l:
			var t := m[k * l + j]
			m[k * l + j] = m[pivot * l + j]
			m[pivot * l + j] = t
		var p := m[k * l + k]
		for j in l:
			m[k * l + j] /= p
		for i in n:
			if i == k or m[i * l + k] == 0.0:
				continue
			var f := m[i * l + k]
			for j in l:
				m[i * l + j] -= f * m[k * l + j]
	var r := PackedFloat64Array()
	r.resize(n * n)
	var max_ligne := PackedFloat64Array()
	max_ligne.resize(n)
	max_ligne.fill(0.0)
	var max_colonne := PackedFloat64Array()
	max_colonne.resize(n)
	max_colonne.fill(0.0)
	for i in n:
		var ml := 0.0
		for j in n:
			var v := m[i * l + n + j]
			r[i * n + j] = v
			var ax := absf(v)
			if ax > ml:
				ml = ax
			if ax > max_colonne[j]:
				max_colonne[j] = ax
		max_ligne[i] = ml
	for i in n:
		var ml := max_ligne[i]
		for j in n:
			var idx := i * n + j
			var ref := minf(ml, max_colonne[j])
			r[idx] = 0.0 if absf(r[idx]) <= ref * 1e-13 else _douze_chiffres(r[idx])
	return _depuis_matrice(n, n, r)

static func identite(taille):
	var n := _nombre_lu("identite de", taille)
	if e:
		return null
	if n != _tronquer(n) or n < 1.0:
		erreur("« identite de » : la taille est un nombre entier, au moins 1 ; %s n'en est pas un." % nombre_js(n))
		return null
	if n > 4096.0:
		erreur("« identite de » : une matrice identité mesure au plus 4 096 × 4 096 (%s demandé)." % nombre_js(n))
		return null
	var r := PackedFloat64Array()
	r.resize(int(n) * int(n))
	for i in int(n):
		r[i * int(n) + i] = 1.0
	return _depuis_matrice(int(n), int(n), r)

static func produit_scalaire(u, v):
	var x = _liste_lue(u, "produit scalaire de")
	var y = _liste_lue(v, "produit scalaire de … et")
	if x == null or y == null:
		return null
	if x.size() != y.size():
		erreur("« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici %d et %d." % [x.size(), y.size()])
		return null
	var entiers := true
	var total := 0.0
	for i in x.size():
		var xi := _nombre_lu("produit scalaire de", x[i])
		var yi := _nombre_lu("produit scalaire de", y[i])
		if entiers and (xi != _tronquer(xi) or yi != _tronquer(yi)):
			entiers = false
		total += xi * yi
	return _arrondi_resultat_matrice(total, entiers)

static func element_matrice(a, ligne_m, colonne):
	var x = _matrice_lue("element … , … de", a)
	if x == null:
		return null
	var i := _nombre_lu("element … , … de", ligne_m)
	var j := _nombre_lu("element … , … de", colonne)
	if e:
		return null
	if i != _tronquer(i) or j != _tronquer(j) or i < 1.0 or j < 1.0 or i > x[0] or j > x[1]:
		erreur("« element %s, %s de … » : la matrice a %d ligne%s et %d colonne%s, à partir de 1." % [nombre_js(i), nombre_js(j), x[0], _s(x[0]), x[1], _s(x[1])])
		return null
	return x[2][(int(i) - 1) * x[1] + int(j) - 1]
` + ALGEBRE_GD + STATISTIQUES_GD + FOURIER_GD + EDO_GD + String.raw`
# ─── Le lancement ─────────────────────────────────────────────────────────

## Lance « programme : » (la méthode programme_humalis de l'objet) avec les arguments donnés après « -- » ; rend le code
## de sortie, et dit l'erreur qui n'a pas été rattrapée, avec sa ligne.
## Le programme (« programme : ») : il part, puis les tâches qu'il lance avancent chaque fois qu'il attend ; à la fin,
## celles qui travaillent encore finissent, et l'erreur d'une tâche que personne n'a attendue est dite.
static func lancer(programme: Object) -> int:
	dossier = OS.get_environment("HUMALIS_DOSSIER")
	var arguments := []
	for a in OS.get_cmdline_user_args():
		arguments.append(a)
	_ordonnanceur_debut(false)
	_contexte_neuf()
	# Les parties et les succès d'un programme : dans le dossier « sauvegardes » à côté de lui (comme le programme Node).
	_dossier_parties = ProjectSettings.globalize_path("res://").path_join("sauvegardes")
	_principal_fini = false
	_vie_principale(programme, arguments)
	if not _principal_fini:
		_principale.contexte = _sauver_contexte()
		_piloter()
	return _ordonnanceur_fin(_code_principal)

static var _principal_fini := false
static var _code_principal := 0

## La partie principale : le programme, puis son code de sortie (son erreur est dite aussitôt, avant que les autres
## tâches finissent, comme dans Node).
static func _vie_principale(programme: Object, arguments: Array) -> void:
	await programme.programme_humalis(arguments)
	var code := 0
	if e:
		if quitte:
			code = code_quitter
		elif arret:
			# Il attendait ce qui n'arrivera jamais : la fin le dit.
			code = 1
		else:
			if e_ligne > 0:
				printerr("Erreur, ligne %d : %s" % [e_ligne, e_raison])
			else:
				printerr("Erreur : %s" % e_raison)
			code = 1
	_code_principal = code
	_contexte_neuf()
	_principale.etat = _T_CALME
	_principal_fini = true
` + TACHES_GD + PERSISTANCE_GD + MATHS_EXACTES_GD;
