/**
 * Ce que la logique d'un jeu demande au moteur (cible Unreal, étapes U6 et U7) : `HumalisJeuInterface.h`, une interface
 * C++ pure (`hm::Jeu`) que le code produit appelle pour les touches, la manette, la souris, le doigt, les sons, la
 * caméra, les séquences, la physique, les champs de l'interface et les variables mémorisées.
 *
 * Le moteur du jeu d'Unreal (`AHumalisJeu`, cpp-moteur.ts) l'implémente ; les essais en écrivent une autre, sans
 * Unreal, pour faire tourner la logique produite avec le compilateur C++ de la machine. Les collisions des boîtes
 * (« si caisse touche mur » sans physique) sont calculées ici, en C++ pur, comme dans le moteur de Humalis.
 */

export const JEU_INTERFACE_H = String.raw`// Produit par Humalis : ce que la logique d'un jeu demande au moteur (touches, manette, souris, doigt, sons, caméra,
// séquences, physique, interface). C++20 standard, sans type d'Unreal Engine : le moteur du jeu l'implémente.
#pragma once

#include "HumalisValeur.h"

#include <cmath>
#include <string>
#include <vector>

namespace hm {

struct Jeu {
	virtual ~Jeu() = default;

	// ─── Les touches, les manettes, la souris, le doigt ───
	virtual bool touche(const std::string& nom) = 0;
	virtual bool bouton(const std::string& nom, int manette) = 0;
	virtual double axe(const std::string& nom, int manette) = 0;
	virtual double souris(const std::string& nom) = 0;
	virtual bool scene_touchee() = 0;
	virtual Valeur point() = 0;
	virtual Valeur doigts() = 0;
	virtual bool objet_touche(const Valeur& fiche) = 0;
	virtual Valeur mesures() = 0;

	// ─── Les sons, la caméra, les séquences ───
	virtual void jouer_son(const std::string& fichier, const Valeur& volume) = 0;
	virtual void jouer_son_3d(const std::string& fichier, const Valeur& volume, const Valeur& depuis) = 0;
	virtual void jouer_musique(const std::string& fichier, bool boucle, const Valeur& volume) = 0;
	virtual void arreter_musique() = 0;
	virtual void vibrer(const Valeur& duree, int manette) = 0;
	virtual void tourner_camera(const Valeur& degres) = 0;
	virtual void jouer_sequence(const std::string& nom) = 0;

	// ─── La physique (U7) ───
	virtual void avancer_physique() = 0;
	virtual Valeur relire(const Valeur& fiche, const std::vector<std::string>& champs) = 0;
	virtual Valeur relire_liste(const Valeur& liste, const std::vector<std::string>& champs) = 0;
	virtual void pousser(const Valeur& fiche, const Valeur& x, const Valeur& y, const Valeur& z) = 0;
	virtual void appliquer_force(const Valeur& fiche, const Valeur& x, const Valeur& y, const Valeur& z) = 0;
	virtual void conduire(const Valeur& fiche, const Valeur& acceleration, const Valeur& direction, const Valeur& frein) = 0;
	virtual void deplacer_personnage(const Valeur& fiche, const Valeur& x, const Valeur& y, const Valeur& z) = 0;
	virtual double vitesse_de(const Valeur& fiche) = 0;
	virtual Valeur rayon(const Valeur& fiche, const Valeur& dx, const Valeur& dy, const Valeur& dz, const Valeur& longueur) = 0;
	/** Un vrai contact quand les deux fiches sont des corps ; sinon -1 (le moteur ne sait pas : les boîtes décident). */
	virtual int contact(const Valeur& a, const Valeur& b) = 0;
	/** L'altitude du terrain (le maillage importé dont le chemin commence par « prefixe ») sous x, z ; 0 hors du terrain. */
	virtual double hauteur_terrain(const std::string& prefixe, const Valeur& x, const Valeur& z) = 0;

	// ─── L'interface ───
	virtual Valeur champ(const std::string& id) = 0;
	virtual void remplir_champ(const std::string& id, const Valeur& valeur) = 0;
	virtual Valeur lire_memoire(const std::string& cle, const Valeur& defaut) = 0;
	virtual void garder_memoire(const std::string& cle, const Valeur& valeur) = 0;
	virtual std::string texte_mesures() = 0;

	// ─── Les salons du multijoueur (le serveur Humalis, par WebSocket) ───
	/** Entrer dans un salon (mode « creer », « ouvert » ou « code ») : attend la réponse ; un refus lève une hm::Erreur. */
	virtual void salon_entrer(const std::string& nom, const std::string& mode, const Valeur& code) = 0;
	virtual void salon_quitter() = 0;
	virtual void salon_partager(const Valeur& fiche) = 0;
	virtual void salon_envoyer(const std::string& evenement, const Valeur& valeur) = 0;
	virtual Valeur salon_joueurs() = 0;
	virtual bool salon_connecte() = 0;
	virtual std::string salon_code() = 0;
	virtual Valeur salon_evenement() = 0;
	virtual std::string salon_expediteur() = 0;
};

/** La boîte d'une fiche 3d : son centre, et ses demi-tailles ou son rayon (boite3d du moteur de Humalis). */
struct Boite {
	bool sphere = false;
	double c[3] = {0, 0, 0};
	double d[3] = {0, 0, 0};
	double r = 0;
};

inline double nombre_ou(const Valeur& v, double defaut) {
	if (!v.estNombre() || !std::isfinite(v.nombre())) return defaut;
	return v.nombre();
}

inline bool boite_de(const Valeur& f, Boite& b) {
	if (!f.estFiche()) return false;
	auto lu = [&](const char* nom, double defaut) { const Valeur* v = f.fiche().trouver(nom); return v ? nombre_ou(*v, defaut) : defaut; };
	b.c[0] = lu("x", 0); b.c[1] = lu("y", 0); b.c[2] = lu("z", 0);
	const Valeur* r = f.fiche().trouver("rayon");
	if (r && r->estNombre() && std::isfinite(r->nombre())) { b.sphere = true; b.r = r->nombre(); return true; }
	b.d[0] = lu("largeur", 0) / 2.0; b.d[1] = lu("hauteur", 0) / 2.0; b.d[2] = lu("profondeur", 0) / 2.0;
	return true;
}

/** « si caisse touche mur » sans corps : deux boîtes (ou sphères) qui se chevauchent. */
inline bool boites_se_touchent(const Valeur& a, const Valeur& b) {
	Boite x, y;
	if (!boite_de(a, x) || !boite_de(b, y)) return false;
	if (x.sphere && y.sphere) {
		double dx = x.c[0] - y.c[0], dy = x.c[1] - y.c[1], dz = x.c[2] - y.c[2];
		return dx * dx + dy * dy + dz * dz <= (x.r + y.r) * (x.r + y.r);
	}
	if (x.sphere != y.sphere) {
		const Boite& s = x.sphere ? x : y;
		const Boite& o = x.sphere ? y : x;
		double d2 = 0;
		for (int k = 0; k < 3; k++) {
			double p = std::fmax(o.c[k] - o.d[k], std::fmin(s.c[k], o.c[k] + o.d[k]));
			d2 += (s.c[k] - p) * (s.c[k] - p);
		}
		return d2 <= s.r * s.r;
	}
	for (int k = 0; k < 3; k++) if (std::fabs(x.c[k] - y.c[k]) > x.d[k] + y.d[k]) return false;
	return true;
}

inline bool collision(Jeu& jeu, const Valeur& a, const Valeur& b) {
	if (a.estRien() || b.estRien()) return false;
	int c = jeu.contact(a, b);
	if (c >= 0) return c == 1;
	return boites_se_touchent(a, b);
}

inline Valeur collisions(Jeu& jeu, const Valeur& liste, const Valeur& autre, bool contraire) {
	Liste r;
	for (const auto& f : parcourir(liste)) if (collision(jeu, f, autre) != contraire) r.push_back(f);
	return Valeur(r);
}

} // namespace hm
`;
