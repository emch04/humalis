/**
 * Le moteur d'exécution de la logique Humalis en C++ (cible Unreal) : `HumalisValeur.h` et
 * `HumalisExecution.cpp`, en C++20 standard, sans aucun type d'Unreal Engine.
 *
 * Chaque outil suit celui de la cible « programme » (JavaScript), de la cible C et de la cible Godot (execution.ts de
 * src/cibles/godot) : même résultat, même texte, même message d'erreur. Les valeurs Humalis sont des `hm::Valeur` :
 * rien, booléen, nombre (un double, comme en JavaScript), texte (UTF-8), liste, fiche (dans l'ordre d'insertion),
 * fonction. Les listes et les fiches sont des valeurs : une copie partage le contenu jusqu'à ce que l'une des deux
 * change (copie à l'écriture), si bien qu'une liste rangée ailleurs n'est jamais changée par une autre.
 *
 * Une erreur est une exception C++ (`hm::Erreur`, avec sa raison et sa ligne) ; « quitter avec le code … » en est une
 * autre (`hm::Quitter`), qu'aucun « essayer » n'arrête. Le module Unreal produit active les exceptions
 * (`bEnableExceptions`) ; le reste du moteur n'en voit aucune : la boucle du jeu les arrête toutes.
 *
 * Les mathématiques sont celles des autres cibles : sinus, cosinus, tangente, exponentielle, logarithme et puissance
 * passent par CORE-MATH (arrondi exact, les mêmes fichiers C que la cible C), et le code est compilé sans contraction
 * des multiplications-additions (`#pragma clang fp contract(off)`), pour que chaque calcul rende le même nombre de 64
 * bits que Node.
 *
 * Ce fichier est séparé du reste du projet Unreal pour être essayé sans Unreal : les essais le compilent avec le
 * compilateur C++ de la machine et comparent sa sortie à celle de Node (tests/cibles/unreal-logique.test.ts).
 */

export const VALEUR_H = String.raw`// Produit par Humalis : les valeurs de la logique Humalis en C++ (rien, booléen, nombre, texte, liste, fiche,
// fonction) et les outils du moteur d'exécution. C++20 standard, sans type d'Unreal Engine.
#pragma once

#include <cstdint>
#include <exception>
#include <functional>
#include <initializer_list>
#include <memory>
#include <optional>
#include <string>
#include <utility>
#include <vector>

namespace hm {

class Valeur;
using Liste = std::vector<Valeur>;
struct Fiche;
struct Fonction;

/** Une valeur Humalis. Les listes et les fiches sont partagées tant qu'aucune copie ne change (copie à l'écriture). */
class Valeur {
public:
	enum class Genre : std::uint8_t { Rien, Booleen, Nombre, Texte, Liste, Fiche, Fonction };

	Valeur() = default;
	Valeur(const Valeur&) = default;
	Valeur(Valeur&&) noexcept = default;
	Valeur& operator=(const Valeur&) = default;
	Valeur& operator=(Valeur&&) noexcept = default;
	~Valeur();
	Valeur(std::nullptr_t) {}
	Valeur(bool b) : g_(Genre::Booleen), b_(b) {}
	Valeur(double n) : g_(Genre::Nombre), n_(n) {}
	Valeur(int n) : g_(Genre::Nombre), n_(static_cast<double>(n)) {}
	Valeur(const char* t);
	Valeur(std::string t);
	Valeur(Liste l);
	Valeur(Fiche f);
	static Valeur fonction(std::string nom, int arite, std::function<Valeur(const Liste&)> appel, bool anonyme = false);

	Genre genre() const { return g_; }
	bool estRien() const { return g_ == Genre::Rien; }
	bool estBooleen() const { return g_ == Genre::Booleen; }
	bool estNombre() const { return g_ == Genre::Nombre; }
	bool estTexte() const { return g_ == Genre::Texte; }
	bool estListe() const { return g_ == Genre::Liste; }
	bool estFiche() const { return g_ == Genre::Fiche; }
	bool estFonction() const { return g_ == Genre::Fonction; }

	bool booleen() const { return b_; }
	double nombre() const { return n_; }
	const std::string& texte() const;
	const Liste& liste() const;
	const Fiche& fiche() const;
	const Fonction& fonctionLue() const;
	/** La liste ou la fiche de cette valeur, à changer sur place (recopiée d'abord si elle est partagée). */
	Liste& listeAChanger();
	Fiche& ficheAChanger();

private:
	Genre g_ = Genre::Rien;
	bool b_ = false;
	double n_ = 0.0;
	std::shared_ptr<const std::string> t_;
	std::shared_ptr<Liste> l_;
	std::shared_ptr<Fiche> f_;
	std::shared_ptr<const Fonction> fn_;
};

/** Une fiche (ou un dictionnaire) : ses champs dans l'ordre où ils ont été écrits. */
struct Fiche {
	std::vector<std::pair<std::string, Valeur>> champs;
	Fiche() = default;
	Fiche(std::initializer_list<std::pair<std::string, Valeur>> l);
	const Valeur* trouver(const std::string& nom) const;
	Valeur* trouver(const std::string& nom);
	/** Le champ, créé (rien) à la fin s'il manque. */
	Valeur& place(const std::string& nom);
	void retirer(const std::string& nom);
};

/** Une fonction passée comme valeur : son nom, le nombre de valeurs qu'elle attend, et son appel. */
struct Fonction {
	std::string nom;
	int arite = 0;
	bool anonyme = false;
	std::function<Valeur(const Liste&)> appel;
};

/** Une erreur Humalis : sa raison et la ligne du fichier Humalis où elle est arrivée. */
struct Erreur {
	std::string raison;
	int ligne = 0;
};

/** « quitter avec le code … » : remonte comme une erreur, mais aucun « essayer » ne l'arrête. */
struct Quitter {
	int code = 0;
};

/** La ligne Humalis en cours, posée par le code produit devant chaque instruction. */
extern thread_local int ligne;
/** Le nom du fichier Humalis (pour « noter »). */
extern std::string source;

[[noreturn]] void erreur(const std::string& raison);
/** La mémoire qui manque (std::bad_alloc, std::length_error) devenue une erreur Humalis, avec la ligne en cours. */
Erreur erreur_memoire();
/** Une autre exception du C++ devenue une erreur Humalis, avec la ligne en cours. */
Erreur erreur_de(const std::exception& e);
void refuser(const Valeur& message);
[[noreturn]] void quitter(const Valeur& code);
Valeur verifier_entier(const Valeur& v, const std::string& ou);
Valeur verifier_bornes(const Valeur& v, double min, double max, const std::string& ou, const std::string& bornes);

// ─── Nombres et textes ─────────────────────────────────────────────────────
double en_double(const Valeur& v);
std::string nombre_js(double x);
std::string en_texte(const Valeur& v);
std::string texte_calcul(const Valeur& v);
std::string texte_booleen(const Valeur& v);
std::string texte_liste(const Valeur& v);
std::string formater_nombre(const Valeur& v);
std::string formater_argent(const Valeur& v, const std::string& devise);
std::string formater_taille(const Valeur& v, const std::string& unite);
std::string accorder(const Valeur& v, const std::string& mot);
std::string avec_majuscule(const Valeur& v);
std::string extrait(const Valeur& v);

// ─── Calculs et comparaisons ───────────────────────────────────────────────
Valeur plus(const Valeur& a, const Valeur& b);
double moins(const Valeur& a, const Valeur& b);
double fois(const Valeur& a, const Valeur& b);
double divise(const Valeur& a, const Valeur& b);
bool egal(const Valeur& a, const Valeur& b);
bool inferieur(const Valeur& a, const Valeur& b);
bool superieur(const Valeur& a, const Valeur& b);
bool inferieur_ou_egal(const Valeur& a, const Valeur& b);
bool superieur_ou_egal(const Valeur& a, const Valeur& b);
bool est_vrai(const Valeur& v);
bool est_faux(const Valeur& v);
bool verite(const Valeur& v);
bool est_rien(const Valeur& v);
bool est_vide(const Valeur& v);
bool contient(const Valeur& ou, const Valeur& cherche);
bool dans(const Valeur& cherche, const Valeur& liste);
bool commence_par(const Valeur& texte, const Valeur& debut);
bool finit_par(const Valeur& texte, const Valeur& fin);

// ─── Textes ────────────────────────────────────────────────────────────────
double longueur(const Valeur& v);
Valeur nombre_de(const Valeur& v);
std::string initiales(const Valeur& v);
std::string majuscules(const Valeur& v);
std::string minuscules(const Valeur& v);
Liste parcourir(const Valeur& v);
Valeur remplacer(const Valeur& cherche, const Valeur& par, const Valeur& texte);
Liste decouper(const Valeur& texte, const Valeur& separateur);
Valeur joindre(const Valeur& liste, const Valeur& separateur);
Valeur caracteres(const Valeur& texte, const Valeur& debut, const Valeur& fin, bool seul);
double place(const Valeur& cherche, const Valeur& texte);
std::string sans_espaces(const Valeur& texte);
Valeur en_nombre(const Valeur& texte);
Valeur inverse(const Valeur& v);
std::string empreinte(const Valeur& texte);
std::string en_base64(const Valeur& texte);
std::string en_hexadecimal(const Valeur& texte);
std::string depuis_base64(const Valeur& texte);
std::string identifiant_unique();

// ─── Nombres ───────────────────────────────────────────────────────────────
double arrondi(const Valeur& v, int chiffres);
double hasard(const Valeur& min, const Valeur& max);
double hasard_graine(const Valeur& min, const Valeur& max, const Valeur& graine);
Valeur racine(const Valeur& v);
Valeur reste(const Valeur& a, const Valeur& b);
Valeur quotient(const Valeur& a, const Valeur& b);
double puissance(const Valeur& a, const Valeur& b);
double math(const std::string& mot, const std::string& operation, const Valeur& v);
Valeur logarithme(const Valeur& v);
double pi();
/** Les fonctions exactes (CORE-MATH), pour le moteur du jeu. */
double sinus_exact(double x);
double cosinus_exact(double x);
double atan2_exact(double y, double x);

// ─── Listes ────────────────────────────────────────────────────────────────
Liste intervalle(const Valeur& debut, const Valeur& fin);
Valeur liste_repetee(const Valeur& nombre, const Valeur& valeur);
Valeur premier(const Valeur& liste);
Valeur premiers(const Valeur& nombre, const Valeur& liste);
Valeur somme(const Valeur& liste);
Valeur moyenne(const Valeur& liste);
Valeur minimum(const Valeur& liste);
Valeur maximum(const Valeur& liste);
Valeur trier_nombres(const Valeur& liste, bool decroissant);
Valeur trier_textes(const Valeur& liste, bool decroissant);
Valeur trier_par(const Valeur& liste, const std::string& nom, bool textes, bool decroissant);
Valeur grouper(const Valeur& liste, const std::string& nom);
Valeur filtrer_dont(const Valeur& liste, const std::function<bool(const Valeur&)>& test);
Valeur premier_dont(const Valeur& liste, const std::function<bool(const Valeur&)>& test);
Valeur ensemble_de(const Valeur& liste, const std::string& mot);
void ajouter_unique(Valeur& liste, Valeur valeur);
Valeur union_(const Valeur& a, const Valeur& b);
Valeur intersection(const Valeur& a, const Valeur& b);
Valeur difference(const Valeur& a, const Valeur& b);
Valeur tranche(const Valeur& liste, const Valeur& debut, const Valeur& fin);
Valeur mediane(const Valeur& liste);
Valeur ecart_type(const Valeur& liste);

// ─── Fonctions passées comme valeurs ───────────────────────────────────────
Valeur appeler(const std::string& nom, const Valeur& f, const Liste& valeurs);
Valeur transformer(const Valeur& liste, const Valeur& f);
Valeur filtrer(const Valeur& liste, const Valeur& f);
Valeur trier_avec(const Valeur& liste, const Valeur& f, bool decroissant);
Valeur cumuler(const Valeur& liste, const Valeur& f, const Valeur& depart);

// ─── Listes, fiches, dictionnaires ─────────────────────────────────────────
Valeur element(const Valeur& position, const Valeur& liste);
Valeur champ(const Valeur& objet, const std::string& nom);
Valeur champ_facultatif(const Valeur& objet, const std::string& nom);
Valeur champs(const Valeur& liste, const std::string& nom);
void ajouter(Valeur& liste, Valeur valeur);
void retirer(Valeur& liste, const Valeur& valeur);
void changer_element(Valeur& liste, const Valeur& position, Valeur valeur);
void changer_champ(Valeur& fiche, const std::vector<std::string>& chemin, Valeur valeur);
void changer_cle(Valeur& dico, const Valeur& cle, Valeur valeur);
void retirer_cle(Valeur& dico, const Valeur& cle);
Valeur valeur_dans(const Valeur& cle, const Valeur& dico);
Valeur cles(const Valeur& dico);
bool a_la_cle(const Valeur& cle, const Valeur& dico);
Valeur dictionnaire_vide();

// ─── Afficher, noter, JSON ─────────────────────────────────────────────────
/** Dans un jeu, l'interface montre les messages : le moteur du jeu remplace l'afficheur. */
extern std::function<void(const std::string&, bool)> afficheur;
void afficher(const Valeur& v, bool sur_erreur = false);
std::string inspecter(const Valeur& v);
void noter(const std::string& lieu, const std::vector<std::string>& libelles, const Liste& valeurs, const std::vector<bool>& titres);
std::string json(const Valeur& v, bool trier);
std::string en_json(const Valeur& v);
Valeur lire_json(const Valeur& texte);

// ─── Fichiers ──────────────────────────────────────────────────────────────
/** Le dossier des chemins relatifs (HUMALIS_DOSSIER, sinon le dossier courant). */
extern std::string dossier;
std::string lire_fichier(const Valeur& chemin);
void ecrire_fichier(const Valeur& chemin, const Valeur& valeur, bool ajouter);
bool fichier_existe(const Valeur& chemin);
/** « fichiers du dossier », « supprimer le fichier », « creer le dossier », « environnement » (comme la cible programme). */
Valeur fichiers_du_dossier(const Valeur& chemin);
void supprimer_fichier(const Valeur& chemin);
void creer_dossier(const Valeur& chemin);
Valeur environnement(const Valeur& nom);

// ─── Les parties et les succès ─────────────────────────────────────────────
/** Où les parties sont gardées : des fichiers dans un dossier (programme) ou les sauvegardes du moteur (jeu). */
struct Stockage {
	virtual ~Stockage() = default;
	virtual bool ecrire(const std::string& cle, const std::string& contenu) = 0;
	virtual std::optional<std::string> lire(const std::string& cle) = 0;
	virtual bool supprimer(const std::string& cle) = 0;
	virtual std::vector<std::string> lister() = 0;
};
/** Le stockage en fichiers, dans un dossier (« sauvegardes » à côté d'un programme). */
std::unique_ptr<Stockage> stockage_fichiers(const std::string& dossier);
extern std::unique_ptr<Stockage> stockage;
std::string maintenant();
void enregistrer_partie(const Valeur& etat, const Valeur& nom, const Valeur& version);
bool verifier_modele_partie(const Valeur& v, const Valeur& modele, int profondeur = 0);
bool valider_partie_chargee(const Valeur& v, const Valeur& modele);
Valeur lire_partie(const Valeur& nom);
Valeur version_partie(const Valeur& nom);
bool partie_existe(const Valeur& nom);
void supprimer_partie(const Valeur& nom);
Valeur parties_sauvegardees();
void declarer_succes(const Valeur& nom, const Valeur& titre, const Valeur& description);
void debloquer_succes(const Valeur& nom);
bool succes_est_debloque(const Valeur& nom);
Valeur succes_debloques();

/** Lance « programme : » : rend le code de sortie et dit l'erreur qui n'a pas été rattrapée, avec sa ligne. */
int lancer(const std::function<void(const Valeur&)>& programme, int argc, char** argv);

} // namespace hm
`;

export const EXECUTION_CPP = String.raw`// Produit par Humalis : le moteur d'exécution de la logique Humalis en C++ (valeurs, calculs, textes, listes,
// fiches, dictionnaires, JSON, fichiers, parties, erreurs). Chaque outil rend le même résultat que les autres cibles.
#if defined(__clang__)
#pragma clang fp contract(off)
#endif

#include "HumalisValeur.h"

#include <algorithm>
#include <cerrno>
#include <charconv>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <iostream>
#include <map>
#include <new>
#include <random>
#include <set>
#include <sstream>
#include <stdexcept>

extern "C" {
double h_sinus_exact(double x);
double h_cosinus_exact(double x);
double h_tangente_exact(double x);
double h_atan2_exact(double y, double x);
double h_exp_exact(double x);
double h_log_exact(double x);
double h_puissance_exact(double x, double y);
}

namespace hm {

thread_local int ligne = 0;
std::string source;
std::string dossier;
std::function<void(const std::string&, bool)> afficheur;
std::unique_ptr<Stockage> stockage;

static const std::string VIDE;
static const Liste LISTE_VIDE;
static const Fiche FICHE_VIDE;
static const char* ESPACE_FINE = "\xE2\x80\xAF";
static const char* ESPACE_INSECABLE = "\xC2\xA0";
static const std::string RIEN_LU = " ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».";

// ─── Les valeurs ───────────────────────────────────────────────────────────

Valeur::Valeur(const char* t) : g_(Genre::Texte), t_(std::make_shared<const std::string>(t)) {}
Valeur::Valeur(std::string t) : g_(Genre::Texte), t_(std::make_shared<const std::string>(std::move(t))) {}
Valeur::Valeur(Liste l) : g_(Genre::Liste), l_(std::make_shared<Liste>(std::move(l))) {}
Valeur::Valeur(Fiche f) : g_(Genre::Fiche), f_(std::make_shared<Fiche>(std::move(f))) {}

Valeur::~Valeur() {
	if (g_ != Genre::Liste && g_ != Genre::Fiche) return;
	if ((g_ == Genre::Liste && l_.use_count() != 1) || (g_ == Genre::Fiche && f_.use_count() != 1)) return;
	std::vector<std::shared_ptr<Liste>> listes;
	std::vector<std::shared_ptr<Fiche>> fiches;
	if (g_ == Genre::Liste) listes.push_back(std::move(l_));
	else fiches.push_back(std::move(f_));
	auto emmener = [&](Valeur& enfant) {
		if (enfant.g_ == Genre::Liste && enfant.l_) listes.push_back(std::move(enfant.l_));
		else if (enfant.g_ == Genre::Fiche && enfant.f_) fiches.push_back(std::move(enfant.f_));
	};
	while (!listes.empty() || !fiches.empty()) {
		if (!listes.empty()) {
			auto p = std::move(listes.back());
			listes.pop_back();
			if (p.use_count() != 1) continue;
			for (auto& el : *p) emmener(el);
			p->clear();
		} else {
			auto p = std::move(fiches.back());
			fiches.pop_back();
			if (p.use_count() != 1) continue;
			for (auto& kv : p->champs) emmener(kv.second);
			p->champs.clear();
		}
	}
}

Valeur Valeur::fonction(std::string nom, int arite, std::function<Valeur(const Liste&)> appel, bool anonyme) {
	Valeur v;
	v.g_ = Genre::Fonction;
	auto f = std::make_shared<Fonction>();
	f->nom = std::move(nom);
	f->arite = arite;
	f->anonyme = anonyme;
	f->appel = std::move(appel);
	v.fn_ = f;
	return v;
}

const std::string& Valeur::texte() const { return t_ ? *t_ : VIDE; }
const Liste& Valeur::liste() const { return l_ ? *l_ : LISTE_VIDE; }
const Fiche& Valeur::fiche() const { return f_ ? *f_ : FICHE_VIDE; }
const Fonction& Valeur::fonctionLue() const { return *fn_; }

Liste& Valeur::listeAChanger() {
	if (!l_) l_ = std::make_shared<Liste>();
	else if (l_.use_count() > 1) l_ = std::make_shared<Liste>(*l_);
	return *l_;
}

Fiche& Valeur::ficheAChanger() {
	if (!f_) f_ = std::make_shared<Fiche>();
	else if (f_.use_count() > 1) f_ = std::make_shared<Fiche>(*f_);
	return *f_;
}

Fiche::Fiche(std::initializer_list<std::pair<std::string, Valeur>> l) {
	for (const auto& [nom, v] : l) place(nom) = v;
}

const Valeur* Fiche::trouver(const std::string& nom) const {
	for (const auto& c : champs) if (c.first == nom) return &c.second;
	return nullptr;
}

Valeur* Fiche::trouver(const std::string& nom) {
	for (auto& c : champs) if (c.first == nom) return &c.second;
	return nullptr;
}

Valeur& Fiche::place(const std::string& nom) {
	if (Valeur* v = trouver(nom)) return *v;
	champs.emplace_back(nom, Valeur());
	return champs.back().second;
}

void Fiche::retirer(const std::string& nom) {
	champs.erase(std::remove_if(champs.begin(), champs.end(), [&](const auto& c) { return c.first == nom; }), champs.end());
}

// ─── L'erreur ──────────────────────────────────────────────────────────────

void erreur(const std::string& raison) { throw Erreur{raison, ligne}; }

static const char* const MEMOIRE_INSUFFISANTE = "la mémoire ne suffit pas pour ce calcul (une liste ou un texte trop grand).";

Erreur erreur_memoire() { return Erreur{MEMOIRE_INSUFFISANTE, ligne}; }

Erreur erreur_de(const std::exception& e) { return Erreur{e.what(), ligne}; }

void refuser(const Valeur& message) { erreur(en_texte(message)); }

static double tronquer(double x) { return x >= 0.0 ? std::floor(x) : std::ceil(x); }

void quitter(const Valeur& code) {
	double c = en_double(code);
	if (!std::isfinite(c)) throw Quitter{0};
	double m = std::fmod(tronquer(c), 4294967296.0);
	if (m < 0.0) m += 4294967296.0;
	throw Quitter{static_cast<int>(static_cast<std::int32_t>(static_cast<std::uint32_t>(m)))};
}

static std::string virgule(std::string t) {
	std::replace(t.begin(), t.end(), '.', ',');
	return t;
}

Valeur verifier_entier(const Valeur& v, const std::string& ou) {
	if (v.estNombre() && std::isfinite(v.nombre()) && v.nombre() == tronquer(v.nombre())) return v;
	erreur(ou + " attend un nombre entier ; " + virgule(en_texte(v)) + " n'en est pas un.");
}

Valeur verifier_bornes(const Valeur& v, double min, double max, const std::string& ou, const std::string& bornes) {
	double n = en_double(v);
	if (n >= min && n <= max) return v;
	erreur(ou + " un nombre entre " + bornes + " ; " + virgule(en_texte(v)) + " n'y est pas.");
}

// ─── UTF-8 ─────────────────────────────────────────────────────────────────

static std::u32string decoder(const std::string& s) {
	std::u32string r;
	r.reserve(s.size());
	for (size_t i = 0; i < s.size();) {
		unsigned char c = static_cast<unsigned char>(s[i]);
		char32_t cp;
		int n;
		if (c < 0x80) { cp = c; n = 1; }
		else if ((c >> 5) == 0x6) { cp = c & 0x1F; n = 2; }
		else if ((c >> 4) == 0xE) { cp = c & 0x0F; n = 3; }
		else if ((c >> 3) == 0x1E) { cp = c & 0x07; n = 4; }
		else { r.push_back(0xFFFD); i++; continue; }
		if (i + n > s.size()) { r.push_back(0xFFFD); break; }
		for (int k = 1; k < n; k++) cp = (cp << 6) | (static_cast<unsigned char>(s[i + k]) & 0x3F);
		r.push_back(cp);
		i += n;
	}
	return r;
}

static void ajouter_cp(std::string& r, char32_t cp) {
	if (cp < 0x80) r += static_cast<char>(cp);
	else if (cp < 0x800) { r += static_cast<char>(0xC0 | (cp >> 6)); r += static_cast<char>(0x80 | (cp & 0x3F)); }
	else if (cp < 0x10000) { r += static_cast<char>(0xE0 | (cp >> 12)); r += static_cast<char>(0x80 | ((cp >> 6) & 0x3F)); r += static_cast<char>(0x80 | (cp & 0x3F)); }
	else { r += static_cast<char>(0xF0 | (cp >> 18)); r += static_cast<char>(0x80 | ((cp >> 12) & 0x3F)); r += static_cast<char>(0x80 | ((cp >> 6) & 0x3F)); r += static_cast<char>(0x80 | (cp & 0x3F)); }
}

static std::string encoder(const std::u32string& s) {
	std::string r;
	r.reserve(s.size());
	for (char32_t cp : s) ajouter_cp(r, cp);
	return r;
}

/** La longueur en unités UTF-16 (celle de JavaScript). */
static size_t unites(const std::string& s) {
	size_t n = 0;
	for (char32_t c : decoder(s)) n += c >= 0x10000 ? 2 : 1;
	return n;
}

// ─── Number() et String() de JavaScript ────────────────────────────────────

static bool espace_js(char32_t c) {
	return c == 9 || c == 10 || c == 11 || c == 12 || c == 13 || c == 32 || c == 0xA0 || c == 0x1680 || (c >= 0x2000 && c <= 0x200A) || c == 0x2028 || c == 0x2029 || c == 0x202F || c == 0x205F || c == 0x3000 || c == 0xFEFF;
}

static std::string sans_espaces_js(const std::string& s) {
	std::u32string t = decoder(s);
	size_t a = 0, b = t.size();
	while (a < b && espace_js(t[a])) a++;
	while (b > a && espace_js(t[b - 1])) b--;
	return encoder(t.substr(a, b - a));
}

static double lire_decimal(const std::string& t) {
	// strtod de la bibliothèque C lit le nombre de 64 bits le plus proche (la moitié vers la mantisse paire), comme JavaScript.
	return std::strtod(t.c_str(), nullptr);
}

static double texte_en_double(const std::string& s) {
	std::string t = sans_espaces_js(s);
	if (t.empty()) return 0.0;
	if (t == "Infinity" || t == "+Infinity") return INFINITY;
	if (t == "-Infinity") return -INFINITY;
	if (t.size() > 2 && t[0] == '0' && std::strchr("xXoObB", t[1])) {
		int base = (t[1] == 'x' || t[1] == 'X') ? 16 : ((t[1] == 'o' || t[1] == 'O') ? 8 : 2);
		double v = 0.0;
		for (size_t i = 2; i < t.size(); i++) {
			char c = static_cast<char>(std::tolower(static_cast<unsigned char>(t[i])));
			const char* p = std::strchr("0123456789abcdef", c);
			if (!p || c == 0 || p - "0123456789abcdef" >= base) return NAN;
			v = v * base + static_cast<double>(p - "0123456789abcdef");
		}
		return v;
	}
	size_t i = 0;
	bool chiffres = false;
	if (t[0] == '+' || t[0] == '-') i++;
	while (i < t.size() && t[i] >= '0' && t[i] <= '9') { i++; chiffres = true; }
	if (i < t.size() && t[i] == '.') {
		i++;
		while (i < t.size() && t[i] >= '0' && t[i] <= '9') { i++; chiffres = true; }
	}
	if (!chiffres) return NAN;
	if (i < t.size() && (t[i] == 'e' || t[i] == 'E')) {
		i++;
		if (i < t.size() && (t[i] == '+' || t[i] == '-')) i++;
		if (!(i < t.size() && t[i] >= '0' && t[i] <= '9')) return NAN;
		while (i < t.size() && t[i] >= '0' && t[i] <= '9') i++;
	}
	if (i != t.size()) return NAN;
	return lire_decimal(t);
}

double en_double(const Valeur& v) {
	switch (v.genre()) {
		case Valeur::Genre::Rien: return 0.0;
		case Valeur::Genre::Booleen: return v.booleen() ? 1.0 : 0.0;
		case Valeur::Genre::Nombre: return v.nombre();
		case Valeur::Genre::Texte: return texte_en_double(v.texte());
		case Valeur::Genre::Liste: return texte_en_double(en_texte(v));
		default: return NAN;
	}
}

/** Les chiffres les plus courts d'un nombre positif fini (ceux qui le relisent), et n (la place de la virgule). */
static void chiffres_de(double x, std::string& d, int& n) {
	char tampon[64];
	auto r = std::to_chars(tampon, tampon + sizeof tampon, x, std::chars_format::scientific);
	std::string s(tampon, r.ptr);
	size_t e = s.find('e');
	std::string mantisse = s.substr(0, e);
	int exposant = std::atoi(s.c_str() + e + 1);
	d.clear();
	for (char c : mantisse) if (c != '.') d += c;
	while (d.size() > 1 && d.back() == '0') d.pop_back();
	n = exposant + 1;
}

std::string nombre_js(double x) {
	if (std::isnan(x)) return "NaN";
	if (x == 0.0) return "0";
	if (std::isinf(x)) return x < 0 ? "-Infinity" : "Infinity";
	std::string signe;
	if (x < 0) { signe = "-"; x = -x; }
	std::string d;
	int n;
	chiffres_de(x, d, n);
	int k = static_cast<int>(d.size());
	if (k <= n && n <= 21) return signe + d + std::string(n - k, '0');
	if (0 < n && n <= 21) return signe + d.substr(0, n) + "." + d.substr(n);
	if (-6 < n && n <= 0) return signe + "0." + std::string(-n, '0') + d;
	int p = n - 1;
	std::string e = (p >= 0 ? "e+" : "e-") + std::to_string(std::abs(p));
	if (k == 1) return signe + d + e;
	return signe + d.substr(0, 1) + "." + d.substr(1) + e;
}

static std::string ecrit_js(const Valeur& v, bool dans_liste, int niveau = 0) {
	if ((v.estListe() || v.estFiche()) && niveau >= 512) erreur("la valeur dépasse 512 niveaux imbriqués.");
	switch (v.genre()) {
		case Valeur::Genre::Rien: return dans_liste ? "" : "null";
		case Valeur::Genre::Booleen: return v.booleen() ? "true" : "false";
		case Valeur::Genre::Nombre: return nombre_js(v.nombre());
		case Valeur::Genre::Texte: return v.texte();
		case Valeur::Genre::Liste: {
			std::string r;
			bool premier_ = true;
			for (const auto& x : v.liste()) {
				if (!premier_) r += ",";
				premier_ = false;
				r += ecrit_js(x, true, niveau + 1);
			}
			return r;
		}
		case Valeur::Genre::Fonction: return "function () { [native code] }";
		default: return "[object Object]";
	}
}

std::string en_texte(const Valeur& v) { return v.estTexte() ? v.texte() : ecrit_js(v, false); }
std::string texte_calcul(const Valeur& v) { return v.estRien() ? "" : en_texte(v); }
std::string texte_booleen(const Valeur& v) {
	if (v.estBooleen()) return v.booleen() ? "vrai" : "faux";
	return en_texte(v);
}
std::string texte_liste(const Valeur& v) {
	if (!v.estListe()) return en_texte(v);
	std::string r;
	bool premier_ = true;
	for (const auto& x : v.liste()) {
		if (!premier_) r += ", ";
		premier_ = false;
		r += ecrit_js(x, true);
	}
	return r;
}

// ─── Le format français ────────────────────────────────────────────────────

static std::string nombre_fr(double x, int min_decimales, int max_decimales, const std::string& groupe) {
	if (std::isnan(x)) return "NaN";
	if (std::isfinite(x) && std::fabs(x) < 0.5 * std::pow(10.0, -max_decimales)) x = 0.0;
	std::string r;
	if (x < 0.0) r = "-";
	if (std::isinf(x)) return r + "\xE2\x88\x9E";
	x = std::fabs(x);
	std::string d = "0";
	int n = 1;
	if (x != 0.0) chiffres_de(x, d, n);
	std::string chiffres;
	if (n <= 0) chiffres = "0" + std::string(-n, '0');
	chiffres += d;
	if (static_cast<int>(d.size()) < n) chiffres += std::string(n - d.size(), '0');
	int entiers = n > 0 ? n : 1;
	int garde = entiers + max_decimales;
	if (static_cast<int>(chiffres.size()) > garde) {
		bool monter = chiffres[garde] >= '5';
		chiffres = chiffres.substr(0, garde);
		if (monter) {
			int i = static_cast<int>(chiffres.size()) - 1;
			while (i >= 0 && chiffres[i] == '9') { chiffres[i] = '0'; i--; }
			if (i >= 0) chiffres[i]++;
			else { chiffres = "1" + chiffres; entiers++; }
		}
	}
	while (static_cast<int>(chiffres.size()) < entiers + min_decimales) chiffres += "0";
	int decimales = static_cast<int>(chiffres.size()) - entiers;
	while (decimales > min_decimales && chiffres[entiers + decimales - 1] == '0') decimales--;
	for (int i = 0; i < entiers; i++) {
		if (i > 0 && (entiers - i) % 3 == 0) r += groupe;
		r += chiffres[i];
	}
	if (decimales > 0) r += "," + chiffres.substr(entiers, decimales);
	return r;
}

std::string formater_nombre(const Valeur& v) {
	if (!v.estNombre()) return "";
	return nombre_fr(v.nombre(), 0, 3, ESPACE_FINE);
}

std::string formater_argent(const Valeur& v, const std::string& devise) {
	if (!v.estNombre()) return "";
	double x = v.nombre();
	if (devise == "EUR") return nombre_fr(x, 2, 2, ESPACE_FINE) + ESPACE_INSECABLE + "\xE2\x82\xAC";
	if (devise == "USD") {
		int d = std::isfinite(x) && x == tronquer(x) ? 0 : 2;
		return nombre_fr(x, d, 2, ESPACE_INSECABLE) + " $";
	}
	return nombre_fr(x, 0, 3, ESPACE_FINE) + " FC";
}

std::string formater_taille(const Valeur& v, const std::string& unite) {
	if (!v.estNombre()) return "";
	double x = v.nombre() / (unite == "Mo" ? 1048576.0 : 1024.0);
	return nombre_fr(x, 0, 1, ESPACE_FINE) + " " + unite;
}

static bool finit_par_texte(const std::string& s, const std::string& fin) {
	return s.size() >= fin.size() && s.compare(s.size() - fin.size(), fin.size(), fin) == 0;
}

std::string accorder(const Valeur& v, const std::string& mot) {
	if (!v.estNombre()) return "";
	double x = v.nombre();
	std::string r = nombre_fr(x, 0, 3, ESPACE_FINE) + " ";
	if (std::fabs(x) < 2.0 || finit_par_texte(mot, "s") || finit_par_texte(mot, "x") || finit_par_texte(mot, "z")) return r + mot;
	if (finit_par_texte(mot, "al")) return r + mot.substr(0, mot.size() - 2) + "aux";
	if (finit_par_texte(mot, "eau") || finit_par_texte(mot, "au") || finit_par_texte(mot, "eu")) return r + mot + "x";
	return r + mot + "s";
}

std::string avec_majuscule(const Valeur& v) {
	if (v.estRien() || (v.estTexte() && v.texte().empty())) return "";
	std::u32string t = decoder(en_texte(v));
	return majuscules(encoder(t.substr(0, 1))) + encoder(t.substr(1));
}

// ─── Les quatre opérations ─────────────────────────────────────────────────

static bool vers_texte(const Valeur& v) { return v.estTexte() || v.estListe() || v.estFiche() || v.estFonction(); }

Valeur plus(const Valeur& a, const Valeur& b) {
	if (vers_texte(a) || vers_texte(b)) return Valeur(en_texte(a) + en_texte(b));
	return Valeur(en_double(a) + en_double(b));
}
double moins(const Valeur& a, const Valeur& b) { return en_double(a) - en_double(b); }
double fois(const Valeur& a, const Valeur& b) { return en_double(a) * en_double(b); }
double divise(const Valeur& a, const Valeur& b) { return en_double(a) / en_double(b); }

// ─── Les comparaisons ──────────────────────────────────────────────────────

bool egal(const Valeur& a, const Valeur& b) {
	std::vector<std::pair<const Valeur*, const Valeur*>> pile;
	pile.emplace_back(&a, &b);
	while (!pile.empty()) {
		const auto [pa, pb] = pile.back();
		pile.pop_back();
		const Valeur& x = *pa;
		const Valeur& y = *pb;
		if (x.estNombre() && y.estNombre()) {
			if (x.nombre() != y.nombre()) return false;
			continue;
		}
		if (x.genre() != y.genre()) return false;
		switch (x.genre()) {
			case Valeur::Genre::Rien: break;
			case Valeur::Genre::Booleen:
				if (x.booleen() != y.booleen()) return false;
				break;
			case Valeur::Genre::Texte:
				if (x.texte() != y.texte()) return false;
				break;
			case Valeur::Genre::Liste: {
				const Liste& lx = x.liste();
				const Liste& ly = y.liste();
				if (&lx == &ly) break;
				if (lx.size() != ly.size()) return false;
				for (size_t i = lx.size(); i > 0; i--) pile.emplace_back(&lx[i - 1], &ly[i - 1]);
				break;
			}
			case Valeur::Genre::Fiche: {
				const Fiche& fx = x.fiche();
				const Fiche& fy = y.fiche();
				if (&fx == &fy) break;
				if (fx.champs.size() != fy.champs.size()) return false;
				for (const auto& [k, v] : fx.champs) {
					const Valeur* w = fy.trouver(k);
					if (!w) return false;
					pile.emplace_back(&v, w);
				}
				break;
			}
			case Valeur::Genre::Fonction:
				if (&x.fonctionLue() != &y.fonctionLue()) return false;
				break;
			default: return false;
		}
	}
	return true;
}

static bool meme_valeur(const Valeur& a, const Valeur& b) {
	if (a.estNombre() && b.estNombre() && std::isnan(a.nombre()) && std::isnan(b.nombre())) return true;
	return egal(a, b);
}

/** L'ordre de JavaScript sur deux textes : par unités UTF-16. */
static int comparer_utf16(const std::string& sa, const std::string& sb) {
	std::u32string a = decoder(sa), b = decoder(sb);
	size_t n = std::min(a.size(), b.size());
	for (size_t i = 0; i < n; i++) {
		char32_t p = a[i], q = b[i];
		if (p == q) continue;
		char32_t pp = p >= 0x10000 ? 0xD800 + ((p - 0x10000) >> 10) : p;
		char32_t qq = q >= 0x10000 ? 0xD800 + ((q - 0x10000) >> 10) : q;
		if (pp != qq) return pp < qq ? -1 : 1;
		return p < q ? -1 : 1;
	}
	return a.size() < b.size() ? -1 : (a.size() > b.size() ? 1 : 0);
}

static int ordre(const Valeur& a, const Valeur& b) {
	if (a.estTexte() && b.estTexte()) return comparer_utf16(a.texte(), b.texte());
	double x = en_double(a), y = en_double(b);
	if (std::isnan(x) || std::isnan(y)) return 2;
	return x < y ? -1 : (x > y ? 1 : 0);
}

bool inferieur(const Valeur& a, const Valeur& b) { return ordre(a, b) == -1; }
bool superieur(const Valeur& a, const Valeur& b) { return ordre(a, b) == 1; }
bool inferieur_ou_egal(const Valeur& a, const Valeur& b) { int o = ordre(a, b); return o == -1 || o == 0; }
bool superieur_ou_egal(const Valeur& a, const Valeur& b) { int o = ordre(a, b); return o == 1 || o == 0; }
bool est_vrai(const Valeur& v) { return v.estBooleen() && v.booleen(); }
bool est_faux(const Valeur& v) { return v.estBooleen() && !v.booleen(); }

bool verite(const Valeur& v) {
	switch (v.genre()) {
		case Valeur::Genre::Rien: return false;
		case Valeur::Genre::Booleen: return v.booleen();
		case Valeur::Genre::Nombre: return v.nombre() != 0.0 && !std::isnan(v.nombre());
		case Valeur::Genre::Texte: return !v.texte().empty();
		default: return true;
	}
}

bool est_rien(const Valeur& v) { return v.estRien(); }
bool est_vide(const Valeur& v) {
	if (v.estTexte()) return v.texte().empty();
	if (v.estListe()) return v.liste().empty();
	return true;
}

bool contient(const Valeur& ou, const Valeur& cherche) {
	if (ou.estTexte()) return ou.texte().find(en_texte(cherche)) != std::string::npos;
	if (ou.estListe()) {
		for (const auto& x : ou.liste()) if (meme_valeur(x, cherche)) return true;
	}
	return false;
}
bool dans(const Valeur& cherche, const Valeur& liste) { return contient(liste, cherche); }
bool commence_par(const Valeur& texte, const Valeur& debut) {
	if (!texte.estTexte()) return false;
	std::string d = en_texte(debut);
	return texte.texte().compare(0, d.size(), d) == 0 && texte.texte().size() >= d.size();
}
bool finit_par(const Valeur& texte, const Valeur& fin) { return texte.estTexte() && finit_par_texte(texte.texte(), en_texte(fin)); }

// ─── L'ordre du français ───────────────────────────────────────────────────

static const char* LATIN1 = "AAAAAAACEEEEIIIIDNOOOOO*OUUUUYTsaaaaaaaceeeeiiiidnooooo/ouuuuyty";
static const char* LATIN_A = "AaAaAaCcCcCcCcDdDdEeEeEeEeEeGgGgGgGgHhHhIiIiIiIiIiJjJjKkkLlLlLlLlLlNnNnNnnNnOoOoOoOoRrRrRrSsSsSsSsTtTtTtUuUuUuUuUuUuWwYyYZzZzZzs";

struct Decompose { char32_t base, accent; int casse; };

static Decompose decomposer(char32_t cp) {
	if (cp >= 65 && cp <= 90) return {cp + 32, 0, 1};
	if (cp >= 0xC0 && cp <= 0xFF && cp != 0xD7 && cp != 0xF7) {
		char32_t b = static_cast<unsigned char>(LATIN1[cp - 0xC0]);
		int casse = b >= 65 && b <= 90 ? 1 : 0;
		char32_t base = casse ? b + 32 : b;
		if (cp == 0xC6 || cp == 0xE6) return {97, 0xE6, casse};
		if (cp == 0xDF) return {115, 0xDF, 0};
		return {base, cp, casse};
	}
	if (cp >= 0x100 && cp <= 0x17F) {
		char32_t b = static_cast<unsigned char>(LATIN_A[cp - 0x100]);
		int casse = b >= 65 && b <= 90 ? 1 : 0;
		return {casse ? b + 32 : b, cp, casse};
	}
	return {cp, 0, 0};
}

static char32_t poids_fr(char32_t b) {
	if (b < 0x80 && !((b >= 48 && b <= 57) || (b >= 97 && b <= 122))) return b;
	if (b >= 48 && b <= 57) return 0x1000 + b;
	if (b >= 97 && b <= 122) return 0x2000 + b;
	return 0x3000 + b;
}

static int comparer_fr(const std::string& sa, const std::string& sb) {
	std::u32string a = decoder(sa), b = decoder(sb);
	for (int niveau = 0; niveau < 3; niveau++) {
		size_t n = std::min(a.size(), b.size());
		for (size_t i = 0; i < n; i++) {
			Decompose x = decomposer(a[i]), y = decomposer(b[i]);
			long vp, vq;
			if (niveau == 0) { vp = poids_fr(x.base); vq = poids_fr(y.base); }
			else if (niveau == 1) { vp = x.accent; vq = y.accent; }
			else { vp = x.casse; vq = y.casse; }
			if (vp != vq) return vp < vq ? -1 : 1;
		}
		if (niveau == 0 && a.size() != b.size()) return a.size() < b.size() ? -1 : 1;
	}
	return 0;
}

// ─── Les textes ────────────────────────────────────────────────────────────

std::string extrait(const Valeur& v) {
	std::string t = v.estTexte() ? v.texte() : json(v, false);
	if (unites(t) <= 40) return t;
	std::u32string s = decoder(t);
	std::u32string r;
	size_t u = 0;
	for (char32_t c : s) {
		size_t w = c >= 0x10000 ? 2 : 1;
		if (u + w > 39) break;
		u += w;
		r += c;
	}
	return encoder(r) + "\xE2\x80\xA6";
}

static std::string ou_vide(const Valeur& v) { return v.estRien() ? "" : en_texte(v); }

double longueur(const Valeur& v) { return static_cast<double>(decoder(en_texte(v)).size()); }

Valeur nombre_de(const Valeur& v) {
	if (v.estListe()) return Valeur(static_cast<double>(v.liste().size()));
	if (v.estTexte()) return Valeur(static_cast<double>(unites(v.texte())));
	if (v.estRien()) erreur("« length »" + RIEN_LU);
	return Valeur();
}

static char32_t majuscule_cp(char32_t c) {
	if (c >= 'a' && c <= 'z') return c - 32;
	if ((c >= 0xE0 && c <= 0xFE && c != 0xF7)) return c - 32;
	if (c == 0xFF) return 0x178;
	if (c >= 0x100 && c <= 0x17F) {
		if (c == 0x131) return 'I';
		if (c == 0x17F) return 'S';
		bool impair_minuscule = (c >= 0x139 && c <= 0x148) || (c >= 0x179 && c <= 0x17E);
		if (impair_minuscule) return (c % 2 == 0) ? c - 1 : c;
		if (c == 0x138 || c == 0x149) return c;
		return (c % 2 == 1) ? c - 1 : c;
	}
	if (c >= 0x3B1 && c <= 0x3C9 && c != 0x3C2) return c - 32;
	if (c >= 0x430 && c <= 0x44F) return c - 32;
	if (c >= 0x450 && c <= 0x45F) return c - 80;
	return c;
}

static char32_t minuscule_cp(char32_t c) {
	if (c >= 'A' && c <= 'Z') return c + 32;
	if (c >= 0xC0 && c <= 0xDE && c != 0xD7) return c + 32;
	if (c == 0x178) return 0xFF;
	if (c >= 0x100 && c <= 0x17F) {
		if (c == 0x130) return 'i';
		bool impair_minuscule = (c >= 0x139 && c <= 0x148) || (c >= 0x179 && c <= 0x17E);
		if (impair_minuscule) return (c % 2 == 1) ? c + 1 : c;
		if (c == 0x138 || c == 0x149 || c == 0x17F) return c;
		return (c % 2 == 0) ? c + 1 : c;
	}
	if (c >= 0x391 && c <= 0x3A9 && c != 0x3A2) return c + 32;
	if (c >= 0x410 && c <= 0x42F) return c + 32;
	if (c >= 0x400 && c <= 0x40F) return c + 80;
	return c;
}

std::string majuscules(const Valeur& v) {
	std::u32string r;
	for (char32_t c : decoder(en_texte(v))) {
		if (c == 0xDF) { r += U"SS"; continue; }
		r += majuscule_cp(c);
	}
	return encoder(r);
}

std::string minuscules(const Valeur& v) {
	std::u32string r;
	for (char32_t c : decoder(en_texte(v))) r += minuscule_cp(c);
	return encoder(r);
}

std::string initiales(const Valeur& v) {
	std::u32string t = decoder(ou_vide(v));
	std::u32string r;
	int mots = 0;
	bool dans_mot = false;
	for (char32_t c : t) {
		if (mots >= 2) break;
		if (espace_js(c)) { dans_mot = false; continue; }
		if (!dans_mot) { dans_mot = true; mots++; r += c; }
	}
	return majuscules(Valeur(encoder(r)));
}

Liste parcourir(const Valeur& v) {
	if (v.estListe()) return v.liste();
	if (v.estTexte()) return decouper(v, Valeur(""));
	if (v.estRien()) erreur("« pour chaque » ne parcourt pas rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».");
	erreur("« pour chaque » parcourt une liste ; " + extrait(v) + " n'en est pas une.");
}

static std::u32string remplacant(const std::u32string& r, const std::u32string& t, size_t debut, size_t fin) {
	if (r.find(U'$') == std::u32string::npos) return r;
	std::u32string s;
	size_t q = 0;
	while (q < r.size()) {
		if (r[q] == U'$' && q + 1 < r.size()) {
			char32_t c = r[q + 1];
			if (c == U'$') { s += U'$'; q += 2; continue; }
			if (c == U'&') { s += t.substr(debut, fin - debut); q += 2; continue; }
			if (c == 0x60) { s += t.substr(0, debut); q += 2; continue; }
			if (c == U'\'') { s += t.substr(fin); q += 2; continue; }
		}
		s += r[q];
		q++;
	}
	return s;
}

Valeur remplacer(const Valeur& cherche, const Valeur& par, const Valeur& texte) {
	if (!texte.estTexte()) erreur("« remplacer … dans » change un texte ; " + extrait(texte) + " n'en est pas un.");
	std::u32string t = decoder(texte.texte()), c = decoder(en_texte(cherche)), p = decoder(en_texte(par));
	std::u32string r;
	if (c.empty()) {
		for (size_t i = 0; i <= t.size(); i++) {
			r += remplacant(p, t, i, i);
			if (i < t.size()) r += t[i];
		}
		return Valeur(encoder(r));
	}
	size_t i = 0;
	while (i < t.size()) {
		if (t.compare(i, c.size(), c) == 0) {
			r += remplacant(p, t, i, i + c.size());
			i += c.size();
		} else {
			r += t[i];
			i++;
		}
	}
	return Valeur(encoder(r));
}

Liste decouper(const Valeur& texte, const Valeur& separateur) {
	std::string t = ou_vide(texte), s = ou_vide(separateur);
	Liste l;
	if (s.empty()) {
		for (char32_t c : decoder(t)) {
			std::string un;
			ajouter_cp(un, c);
			l.emplace_back(un);
		}
		return l;
	}
	size_t debut = 0;
	while (true) {
		size_t p = t.find(s, debut);
		if (p == std::string::npos) { l.emplace_back(t.substr(debut)); break; }
		l.emplace_back(t.substr(debut, p - debut));
		debut = p + s.size();
	}
	return l;
}

Valeur joindre(const Valeur& liste, const Valeur& separateur) {
	if (!liste.estListe()) erreur("« joindre … avec » joint une liste ; " + extrait(liste) + " n'en est pas une.");
	std::string sep = ou_vide(separateur), r;
	bool premier_ = true;
	for (const auto& v : liste.liste()) {
		if (!premier_) r += sep;
		premier_ = false;
		if (v.estRien()) continue;
		if (v.estListe() || v.estFiche()) r += json(v, false);
		else r += ecrit_js(v, false);
	}
	return Valeur(r);
}

Valeur caracteres(const Valeur& texte, const Valeur& debut, const Valeur& fin, bool seul) {
	std::u32string t = decoder(ou_vide(texte));
	long m = static_cast<long>(t.size());
	std::string a = debut.estNombre() ? nombre_js(debut.nombre()) : "NaN";
	std::string b = fin.estNombre() ? nombre_js(fin.nombre()) : "NaN";
	std::vector<const Valeur*> bornes = seul ? std::vector<const Valeur*>{&debut} : std::vector<const Valeur*>{&debut, &fin};
	for (const Valeur* borne : bornes) {
		double p = borne->estNombre() ? borne->nombre() : NAN;
		bool entier = std::isfinite(p) && p == tronquer(p);
		if (!entier || p < 1.0 || p > m) {
			std::string mot = seul ? "caractere " + a : "caracteres " + a + " a " + b;
			if (!entier) erreur("« " + mot + " de … » : la position est un nombre entier.");
			if (m == 0) erreur("« " + mot + " de … » : le texte est vide.");
			erreur("« " + mot + " de … » : le texte a " + std::to_string(m) + " caractère" + (m > 1 ? "s" : "") + ", de la position 1 à " + std::to_string(m) + ".");
		}
	}
	long i = static_cast<long>(debut.nombre()) - 1;
	long j = seul ? i + 1 : static_cast<long>(fin.nombre());
	if (j < i) j = i;
	return Valeur(encoder(t.substr(i, j - i)));
}

double place(const Valeur& cherche, const Valeur& texte) {
	std::u32string t = decoder(ou_vide(texte)), c = decoder(ou_vide(cherche));
	size_t p = t.find(c);
	return p == std::u32string::npos ? 0.0 : static_cast<double>(p + 1);
}

std::string sans_espaces(const Valeur& texte) { return sans_espaces_js(ou_vide(texte)); }

Valeur en_nombre(const Valeur& texte) {
	if (texte.estNombre()) return texte;
	std::string t = ou_vide(texte);
	std::u32string brut = decoder(sans_espaces_js(t));
	std::string s;
	bool virgule_vue = false;
	for (char32_t c : brut) {
		if (espace_js(c)) continue;
		if (c == U',' && !virgule_vue) { virgule_vue = true; s += '.'; continue; }
		ajouter_cp(s, c);
	}
	double n = s.empty() ? NAN : texte_en_double(s);
	if (!std::isfinite(n)) erreur("« en nombre de » : « " + extrait(Valeur(t)) + " » n'est pas un nombre.");
	return Valeur(n);
}

static const Liste& liste_lue(const Valeur& v, const std::string& mot) {
	if (!v.estListe()) {
		if (v.estRien()) erreur("« " + mot + " »" + RIEN_LU);
		erreur("« " + mot + " » lit une liste ou un ensemble ; " + extrait(v) + " n'en est pas un.");
	}
	return v.liste();
}

Valeur inverse(const Valeur& v) {
	if (v.estTexte()) {
		std::u32string t = decoder(v.texte());
		std::reverse(t.begin(), t.end());
		return Valeur(encoder(t));
	}
	Liste l = liste_lue(v, "inverse de");
	std::reverse(l.begin(), l.end());
	return Valeur(l);
}

// ─── SHA-256 et base64 ─────────────────────────────────────────────────────

static std::string sha256_hex(const std::string& message) {
	static const std::uint32_t K[64] = {
		0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
		0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
		0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
		0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
		0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
		0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2};
	std::uint32_t h[8] = {0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19};
	std::vector<unsigned char> m(message.begin(), message.end());
	std::uint64_t bits = static_cast<std::uint64_t>(m.size()) * 8;
	m.push_back(0x80);
	while (m.size() % 64 != 56) m.push_back(0);
	for (int i = 7; i >= 0; i--) m.push_back(static_cast<unsigned char>(bits >> (i * 8)));
	auto rotr = [](std::uint32_t x, int n) { return (x >> n) | (x << (32 - n)); };
	for (size_t bloc = 0; bloc < m.size(); bloc += 64) {
		std::uint32_t w[64];
		for (int i = 0; i < 16; i++) w[i] = (std::uint32_t(m[bloc + 4 * i]) << 24) | (std::uint32_t(m[bloc + 4 * i + 1]) << 16) | (std::uint32_t(m[bloc + 4 * i + 2]) << 8) | std::uint32_t(m[bloc + 4 * i + 3]);
		for (int i = 16; i < 64; i++) {
			std::uint32_t s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >> 3);
			std::uint32_t s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >> 10);
			w[i] = w[i - 16] + s0 + w[i - 7] + s1;
		}
		std::uint32_t a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], hh = h[7];
		for (int i = 0; i < 64; i++) {
			std::uint32_t S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
			std::uint32_t ch = (e & f) ^ (~e & g);
			std::uint32_t t1 = hh + S1 + ch + K[i] + w[i];
			std::uint32_t S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
			std::uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
			std::uint32_t t2 = S0 + maj;
			hh = g; g = f; f = e; e = d + t1; d = c; c = b; b = a; a = t1 + t2;
		}
		h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += hh;
	}
	char sortie[65];
	for (int i = 0; i < 8; i++) std::snprintf(sortie + i * 8, 9, "%08x", h[i]);
	return std::string(sortie, 64);
}

std::string empreinte(const Valeur& texte) { return sha256_hex(ou_vide(texte)); }

static const char* B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

std::string en_hexadecimal(const Valeur& texte) {
	static const char* CHIFFRES = "0123456789abcdef";
	std::string s = ou_vide(texte), r;
	r.reserve(s.size() * 2);
	for (unsigned char c : s) { r += CHIFFRES[c >> 4]; r += CHIFFRES[c & 15]; }
	return r;
}

std::string en_base64(const Valeur& texte) {
	std::string s = ou_vide(texte), r;
	size_t i = 0;
	for (; i + 2 < s.size(); i += 3) {
		std::uint32_t n = (std::uint32_t(static_cast<unsigned char>(s[i])) << 16) | (std::uint32_t(static_cast<unsigned char>(s[i + 1])) << 8) | static_cast<unsigned char>(s[i + 2]);
		r += B64[(n >> 18) & 63]; r += B64[(n >> 12) & 63]; r += B64[(n >> 6) & 63]; r += B64[n & 63];
	}
	if (i + 1 == s.size()) {
		std::uint32_t n = std::uint32_t(static_cast<unsigned char>(s[i])) << 16;
		r += B64[(n >> 18) & 63]; r += B64[(n >> 12) & 63]; r += "==";
	} else if (i + 2 == s.size()) {
		std::uint32_t n = (std::uint32_t(static_cast<unsigned char>(s[i])) << 16) | (std::uint32_t(static_cast<unsigned char>(s[i + 1])) << 8);
		r += B64[(n >> 18) & 63]; r += B64[(n >> 12) & 63]; r += B64[(n >> 6) & 63]; r += '=';
	}
	return r;
}

std::string depuis_base64(const Valeur& texte) {
	std::string s = ou_vide(texte), r;
	std::uint32_t tampon = 0;
	int bits = 0;
	for (char c : s) {
		const char* p = std::strchr(B64, c);
		if (!p || c == 0) continue;
		tampon = (tampon << 6) | static_cast<std::uint32_t>(p - B64);
		bits += 6;
		if (bits >= 8) {
			bits -= 8;
			r += static_cast<char>((tampon >> bits) & 0xFF);
		}
	}
	return r;
}

static std::mt19937_64& generateur() {
	static std::mt19937_64 g{std::random_device{}()};
	return g;
}

std::string identifiant_unique() {
	unsigned char o[16];
	for (auto& x : o) x = static_cast<unsigned char>(generateur()() & 0xFF);
	o[6] = (o[6] & 0x0F) | 0x40;
	o[8] = (o[8] & 0x3F) | 0x80;
	char h[33];
	for (int i = 0; i < 16; i++) std::snprintf(h + 2 * i, 3, "%02x", o[i]);
	std::string x(h, 32);
	return x.substr(0, 8) + "-" + x.substr(8, 4) + "-" + x.substr(12, 4) + "-" + x.substr(16, 4) + "-" + x.substr(20, 12);
}

// ─── Les nombres ───────────────────────────────────────────────────────────

static double math_round(double x) {
	if (!std::isfinite(x) || x == tronquer(x)) return x;
	double r = std::floor(x);
	return x - r >= 0.5 ? r + 1.0 : r;
}

double arrondi(const Valeur& v, int chiffres) {
	// La moitié s'éloigne de zéro, sur le nombre tel qu'il s'écrit (1,005 donne 1,01, alors que 1,005 × 100 vaut
	// 100,49999999999999 en machine). Loin d'une moitié, la multiplication suffit et va plus vite.
	double n = en_double(v);
	if (!std::isfinite(n) || n == std::trunc(n)) return n;
	double absolu = std::fabs(n), signe = n < 0 ? -1.0 : 1.0;
	if (chiffres <= 22) {
		double f = std::pow(10.0, chiffres), p = absolu * f;
		if (p < 1099511627776.0 && std::fabs(p - std::floor(p) - 0.5) > 1e-3) {
			double r = math_round(p) / f;
			return r == 0.0 ? 0.0 : signe * r;
		}
	}
	std::string suite;
	int place = 0;
	chiffres_de(absolu, suite, place);
	int garde = place + chiffres;
	if (garde >= static_cast<int>(suite.size())) return n;
	if (garde < 0) return 0.0;
	unsigned long long entier = std::strtoull(suite.substr(0, garde).c_str(), nullptr, 10) + (suite[garde] >= '5' ? 1 : 0);
	if (entier == 0) return 0.0;
	return signe * std::strtod((std::to_string(entier) + "e-" + std::to_string(chiffres)).c_str(), nullptr);
}

double hasard(const Valeur& min, const Valeur& max) {
	double a = en_double(min), b = en_double(max);
	std::uniform_real_distribution<double> d(0.0, 1.0);
	return a + std::floor(d(generateur()) * (b - a + 1.0));
}

static double nombre_lu(const std::string& mot, const Valeur& v) {
	double n = en_double(v);
	if (!std::isfinite(n)) erreur("« " + mot + " » calcule avec un nombre ; " + extrait(v) + " n'en est pas un.");
	return n;
}

double hasard_graine(const Valeur& min, const Valeur& max, const Valeur& graine) {
	static std::map<std::uint32_t, std::uint32_t> graines;
	double bas = math_round(nombre_lu("hasard entre", min));
	double haut = math_round(nombre_lu("hasard entre … et", max));
	double g = tronquer(nombre_lu("avec la graine", graine));
	std::uint32_t cle = static_cast<std::uint32_t>(static_cast<std::int64_t>(std::fmod(g, 4294967296.0)));
	auto it = graines.find(cle);
	std::uint32_t etat = it == graines.end() ? cle : it->second;
	etat += 0x6d2b79f5u;
	graines[cle] = etat;
	std::uint32_t t = etat;
	t = (t ^ (t >> 15)) * (t | 1u);
	t ^= t + (t ^ (t >> 7)) * (t | 61u);
	double tirage = static_cast<double>(t ^ (t >> 14)) / 4294967296.0;
	return haut < bas ? bas : bas + std::floor(tirage * (haut - bas + 1.0));
}

Valeur racine(const Valeur& v) {
	double n = en_double(v);
	if (n < 0.0) erreur("« racine de " + nombre_js(n) + " » : un nombre négatif n'a pas de racine.");
	return Valeur(std::sqrt(n));
}

Valeur reste(const Valeur& a, const Valeur& b) {
	if (b.estNombre() && b.nombre() == 0.0) erreur("« reste de " + nombre_js(en_double(a)) + " par 0 » : on ne divise pas par zéro.");
	return Valeur(std::fmod(en_double(a), en_double(b)));
}

Valeur quotient(const Valeur& a, const Valeur& b) {
	if (b.estNombre() && b.nombre() == 0.0) erreur("« quotient de " + nombre_js(en_double(a)) + " par 0 » : on ne divise pas par zéro.");
	return Valeur(tronquer(en_double(a) / en_double(b)));
}

double puissance(const Valeur& a, const Valeur& b) {
	double x = nombre_lu("puissance de", a);
	double y = nombre_lu("puissance de … par", b);
	return h_puissance_exact(x, y);
}

double math(const std::string& mot, const std::string& operation, const Valeur& v) {
	double x = nombre_lu(mot, v);
	if (operation == "abs") return std::fabs(x);
	if (operation == "plancher") return std::floor(x);
	if (operation == "plafond") return std::ceil(x);
	if (operation == "sinus") return h_sinus_exact(x);
	if (operation == "cosinus") return h_cosinus_exact(x);
	if (operation == "tangente") return h_tangente_exact(x);
	if (operation == "exp") return h_exp_exact(x);
	return x;
}

Valeur logarithme(const Valeur& v) {
	double x = nombre_lu("logarithme de", v);
	if (x <= 0.0) erreur("« logarithme de » se calcule sur un nombre plus grand que 0 ; " + extrait(v) + " ne l'est pas.");
	return Valeur(h_log_exact(x));
}

double pi() { return 3.141592653589793; }
double sinus_exact(double x) { return h_sinus_exact(x); }
double cosinus_exact(double x) { return h_cosinus_exact(x); }
double atan2_exact(double y, double x) { return h_atan2_exact(y, x); }

// ─── Les listes calculées ──────────────────────────────────────────────────

Liste intervalle(const Valeur& debut, const Valeur& fin) {
	double d = std::floor(en_double(debut)), f = std::floor(en_double(fin));
	double n = f - d + 1.0;
	if (!(n > 0.0)) n = 0.0;
	if (n > 10000.0) n = 10000.0;
	Liste l;
	for (int i = 0; i < static_cast<int>(n); i++) l.emplace_back(d + i);
	return l;
}

Valeur liste_repetee(const Valeur& nombre, const Valeur& valeur) {
	double n = nombre.estNombre() ? nombre.nombre() : NAN;
	if (!(std::isfinite(n) && n == tronquer(n) && n >= 0.0)) {
		std::string ecrit = nombre.estNombre() ? nombre_js(nombre.nombre()) : en_texte(nombre);
		erreur("« liste de " + ecrit + " fois … » : le nombre d'éléments est un entier, zéro ou plus.");
	}
	if (n > 4294967295.0) erreur(MEMOIRE_INSUFFISANTE);
	try {
		return Valeur(Liste(static_cast<size_t>(n), valeur));
	} catch (const std::bad_alloc&) {
		erreur(MEMOIRE_INSUFFISANTE);
	} catch (const std::length_error&) {
		erreur(MEMOIRE_INSUFFISANTE);
	}
}

Valeur premier(const Valeur& liste) {
	if (liste.estListe()) return liste.liste().empty() ? Valeur() : liste.liste()[0];
	if (liste.estTexte()) {
		std::u32string t = decoder(liste.texte());
		return t.empty() ? Valeur() : Valeur(encoder(t.substr(0, 1)));
	}
	return Valeur();
}

Valeur premiers(const Valeur& nombre, const Valeur& liste) {
	const Liste& l = liste_lue(liste, "les … premiers de");
	double n = tronquer(en_double(nombre));
	if (std::isnan(n)) n = 0.0;
	if (n < 0.0) n = static_cast<double>(l.size()) + n;
	if (n < 0.0) n = 0.0;
	if (n > l.size()) n = static_cast<double>(l.size());
	return Valeur(Liste(l.begin(), l.begin() + static_cast<long>(n)));
}

Valeur somme(const Valeur& liste) {
	const Liste& l = liste_lue(liste, "somme de");
	Valeur s(0.0);
	for (const auto& x : l) s = plus(s, x);
	return s;
}

Valeur moyenne(const Valeur& liste) {
	const Liste& l = liste_lue(liste, "moyenne de");
	if (l.empty()) return Valeur(0.0);
	return Valeur(divise(somme(liste), Valeur(static_cast<double>(l.size()))));
}

static Valeur extreme(const Valeur& liste, const std::string& mot, int sens) {
	const Liste& l = liste_lue(liste, mot);
	if (l.empty()) return Valeur(0.0);
	double r = sens < 0 ? INFINITY : -INFINITY;
	for (const auto& v : l) {
		double x = en_double(v);
		if (std::isnan(x)) return Valeur(NAN);
		if (sens < 0 ? x < r : x > r) r = x;
	}
	return Valeur(r);
}

Valeur minimum(const Valeur& liste) { return extreme(liste, "minimum de", -1); }
Valeur maximum(const Valeur& liste) { return extreme(liste, "maximum de", 1); }

/** Un tri stable, comme celui de JavaScript ; « comparer » rend un entier négatif, nul ou positif. */
template <typename T, typename C>
static std::vector<T> trier(std::vector<T> a, C comparer) {
	std::stable_sort(a.begin(), a.end(), [&](const T& x, const T& y) { return comparer(x, y) < 0; });
	return a;
}

static int comparer_nombres(const Valeur& a, const Valeur& b, bool decroissant) {
	double x = en_double(a), y = en_double(b);
	if (std::isnan(x) || std::isnan(y)) return static_cast<int>(std::isnan(x)) - static_cast<int>(std::isnan(y));
	int o = x < y ? -1 : (x > y ? 1 : 0);
	return decroissant ? -o : o;
}

static int comparer_textes(const Valeur& a, const Valeur& b, bool decroissant) {
	int o = comparer_fr(en_texte(a), en_texte(b));
	return decroissant ? -o : o;
}

Valeur trier_nombres(const Valeur& liste, bool decroissant) {
	return Valeur(trier(liste_lue(liste, "trier"), [&](const Valeur& a, const Valeur& b) { return comparer_nombres(a, b, decroissant); }));
}

Valeur trier_textes(const Valeur& liste, bool decroissant) {
	return Valeur(trier(liste_lue(liste, "trier"), [&](const Valeur& a, const Valeur& b) { return comparer_textes(a, b, decroissant); }));
}

Valeur trier_par(const Valeur& liste, const std::string& nom, bool textes, bool decroissant) {
	const Liste& l = liste_lue(liste, "trier … par");
	if (textes) return Valeur(trier(l, [&](const Valeur& a, const Valeur& b) { return comparer_textes(champ(a, nom), champ(b, nom), decroissant); }));
	return Valeur(trier(l, [&](const Valeur& a, const Valeur& b) { return comparer_nombres(champ(a, nom), champ(b, nom), decroissant); }));
}

Valeur grouper(const Valeur& liste, const std::string& nom) {
	const Liste& l = liste_lue(liste, "grouper … par");
	Liste groupes;
	for (const auto& x : l) {
		Valeur valeur = champ(x, nom);
		bool trouve = false;
		for (auto& g : groupes) {
			if (egal(*g.fiche().trouver("nom"), valeur)) {
				ajouter(g.ficheAChanger().place("elements"), x);
				trouve = true;
				break;
			}
		}
		if (!trouve) groupes.emplace_back(Fiche{{"nom", valeur}, {"elements", Valeur(Liste{x})}});
	}
	return Valeur(groupes);
}

Valeur filtrer_dont(const Valeur& liste, const std::function<bool(const Valeur&)>& test) {
	const Liste& l = liste_lue(liste, "dont");
	Liste r;
	for (const auto& x : l) if (test(x)) r.push_back(x);
	return Valeur(r);
}

Valeur premier_dont(const Valeur& liste, const std::function<bool(const Valeur&)>& test) {
	const Liste& l = liste_lue(liste, "premier de … dont");
	for (const auto& x : l) if (test(x)) return x;
	return Valeur();
}

// ─── Les ensembles ─────────────────────────────────────────────────────────

static std::string cle_ensemble(const Valeur& v) {
	std::string genre = v.estTexte() ? "string:" : (v.estNombre() ? "number:" : (v.estBooleen() ? "boolean:" : (v.estRien() ? "object:" : "o:")));
	return genre + ((v.estListe() || v.estFiche()) ? json(v, false) : en_texte(v));
}

static Liste sans_doublons(const Liste& l) {
	std::set<std::string> vus;
	Liste r;
	for (const auto& x : l) if (vus.insert(cle_ensemble(x)).second) r.push_back(x);
	return r;
}

Valeur ensemble_de(const Valeur& liste, const std::string& mot) { return Valeur(sans_doublons(liste_lue(liste, mot))); }

void ajouter_unique(Valeur& liste, Valeur valeur) {
	liste_lue(liste, "ajouter … a …");
	std::string cle = cle_ensemble(valeur);
	for (const auto& x : liste.liste()) if (cle_ensemble(x) == cle) return;
	liste.listeAChanger().push_back(valeur);
}

Valeur union_(const Valeur& a, const Valeur& b) {
	Liste x = liste_lue(a, "union de");
	const Liste& y = liste_lue(b, "union de … et");
	x.insert(x.end(), y.begin(), y.end());
	return Valeur(sans_doublons(x));
}

static Valeur filtrer_par_ensemble(const std::string& mot, const std::string& mot_et, const Valeur& a, const Valeur& b, bool garder) {
	const Liste& y = liste_lue(b, mot_et);
	std::set<std::string> dans_y;
	for (const auto& v : y) dans_y.insert(cle_ensemble(v));
	const Liste& x = liste_lue(a, mot);
	Liste r;
	for (const auto& v : x) if ((dans_y.count(cle_ensemble(v)) > 0) == garder) r.push_back(v);
	return Valeur(sans_doublons(r));
}

Valeur intersection(const Valeur& a, const Valeur& b) { return filtrer_par_ensemble("intersection de", "intersection de … et", a, b, true); }
Valeur difference(const Valeur& a, const Valeur& b) { return filtrer_par_ensemble("difference de", "difference de … et", a, b, false); }

Valeur tranche(const Valeur& liste, const Valeur& debut, const Valeur& fin) {
	const Liste& l = liste_lue(liste, "elements … a … de");
	double d = nombre_lu("elements … a … de", debut);
	double f = nombre_lu("elements … a … de", fin);
	if (d != tronquer(d) || f != tronquer(f) || d < 1.0 || f < d - 1.0 || f > l.size()) {
		size_t n = l.size();
		erreur("« elements " + nombre_js(d) + " a " + nombre_js(f) + " de … » : la liste a " + std::to_string(n) + " élément" + (n > 1 ? "s" : "") + ", de la position 1 à " + std::to_string(n) + ".");
	}
	return Valeur(Liste(l.begin() + static_cast<long>(d) - 1, l.begin() + static_cast<long>(f)));
}

static std::vector<double> nombres_lus(const std::string& mot, const Valeur& liste) {
	const Liste& l = liste_lue(liste, mot);
	std::vector<double> x;
	for (const auto& v : l) x.push_back(nombre_lu(mot, v));
	if (l.empty()) erreur("« " + mot + " » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.");
	return x;
}

Valeur mediane(const Valeur& liste) {
	std::vector<double> x = nombres_lus("mediane de", liste);
	std::sort(x.begin(), x.end());
	size_t n = x.size();
	return Valeur(n % 2 == 1 ? x[n / 2] : (x[n / 2 - 1] + x[n / 2]) / 2.0);
}

Valeur ecart_type(const Valeur& liste) {
	std::vector<double> x = nombres_lus("ecart type de", liste);
	double total = 0.0;
	for (double v : x) total += v;
	double moy = total / x.size();
	double ecarts = 0.0;
	for (double v : x) ecarts += (v - moy) * (v - moy);
	return Valeur(std::sqrt(ecarts / x.size()));
}

// ─── Les fonctions passées comme valeurs ───────────────────────────────────

static Valeur appel(const Valeur& f, const Liste& valeurs) {
	const Fonction& fn = f.fonctionLue();
	Liste args(valeurs.begin(), valeurs.begin() + std::min<long>(fn.arite, static_cast<long>(valeurs.size())));
	while (static_cast<int>(args.size()) < fn.arite) args.emplace_back();
	return fn.appel(args);
}

Valeur appeler(const std::string& nom, const Valeur& f, const Liste& valeurs) {
	if (!f.estFonction()) erreur("« " + nom + "(…) » : « " + nom + " » n'est pas une fonction (" + extrait(f) + ").");
	return appel(f, valeurs);
}

static void parcours(const std::string& mot, const Valeur& liste, const Valeur& f) {
	if (!liste.estListe()) erreur("« " + mot + " … avec » parcourt une liste ; " + extrait(liste) + " n'en est pas une.");
	if (!f.estFonction()) erreur("« " + mot + " … avec » attend une fonction ; " + extrait(f) + " n'en est pas une.");
}

Valeur transformer(const Valeur& liste, const Valeur& f) {
	parcours("transformer", liste, f);
	Liste r;
	for (const auto& x : liste.liste()) r.push_back(appel(f, {x}));
	return Valeur(r);
}

Valeur filtrer(const Valeur& liste, const Valeur& f) {
	parcours("filtrer", liste, f);
	Liste r;
	for (const auto& x : liste.liste()) {
		Valeur garde = appel(f, {x});
		if (!garde.estBooleen()) erreur("« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu " + extrait(garde) + ".");
		if (garde.booleen()) r.push_back(x);
	}
	return Valeur(r);
}

Valeur trier_avec(const Valeur& liste, const Valeur& f, bool decroissant) {
	parcours("trier", liste, f);
	const Liste& l = liste.liste();
	Liste valeurs;
	for (const auto& x : l) valeurs.push_back(appel(f, {x}));
	bool nombres = true, textes = true;
	for (const auto& k : valeurs) {
		if (!k.estNombre()) nombres = false;
		if (!k.estTexte()) textes = false;
	}
	if (!nombres && !textes) {
		for (const auto& k : valeurs) {
			if (!k.estNombre() && !k.estTexte()) erreur("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu " + extrait(k) + ".");
		}
		erreur("« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu des nombres et des textes mêlés.");
	}
	std::vector<size_t> rangs(l.size());
	for (size_t i = 0; i < rangs.size(); i++) rangs[i] = i;
	rangs = trier(rangs, [&](size_t i, size_t j) {
		int o;
		if (nombres) o = valeurs[i].nombre() < valeurs[j].nombre() ? -1 : (valeurs[i].nombre() > valeurs[j].nombre() ? 1 : 0);
		else o = comparer_fr(valeurs[i].texte(), valeurs[j].texte());
		return decroissant ? -o : o;
	});
	Liste r;
	for (size_t i : rangs) r.push_back(l[i]);
	return Valeur(r);
}

Valeur cumuler(const Valeur& liste, const Valeur& f, const Valeur& depart) {
	parcours("cumuler", liste, f);
	Valeur cumul = depart;
	for (const auto& x : liste.liste()) cumul = appel(f, {cumul, x});
	return cumul;
}

// ─── Les listes, les fiches, les dictionnaires ─────────────────────────────

[[noreturn]] static void position_refusee(const Valeur& position, const Valeur& liste) {
	std::string p = position.estNombre() ? nombre_js(position.nombre()) : en_texte(position);
	size_t taille = liste.estListe() ? liste.liste().size() : 0;
	double x = position.estNombre() ? position.nombre() : NAN;
	if (!(std::isfinite(x) && x == tronquer(x))) erreur("« element " + p + " de … » : la position est un nombre entier.");
	if (taille == 0) erreur("« element " + p + " de … » : la liste est vide.");
	erreur("« element " + p + " de … » : la liste a " + std::to_string(taille) + " élément" + (taille > 1 ? "s" : "") + ", de la position 1 à " + std::to_string(taille) + ".");
}

static long position_dans(const Valeur& position, const Valeur& liste) {
	if (!liste.estListe() || !position.estNombre()) return -1;
	double x = position.nombre();
	if (x != tronquer(x) || x < 1.0 || x > liste.liste().size()) return -1;
	return static_cast<long>(x) - 1;
}

Valeur element(const Valeur& position, const Valeur& liste) {
	long i = position_dans(position, liste);
	if (i < 0) position_refusee(position, liste);
	return liste.liste()[i];
}

Valeur champ(const Valeur& objet, const std::string& nom) {
	if (objet.estRien()) erreur("« " + nom + " »" + RIEN_LU);
	if (!objet.estFiche()) return Valeur();
	const Valeur* v = objet.fiche().trouver(nom);
	return v ? *v : Valeur();
}

Valeur champ_facultatif(const Valeur& objet, const std::string& nom) {
	if (!objet.estFiche()) return Valeur();
	const Valeur* v = objet.fiche().trouver(nom);
	return v ? *v : Valeur();
}

Valeur champs(const Valeur& liste, const std::string& nom) {
	if (!liste.estListe()) erreur("« ." + nom + " » sur une liste : ce n'est pas une liste.");
	Liste r;
	for (const auto& x : liste.liste()) r.push_back(champ(x, nom));
	return Valeur(r);
}

void ajouter(Valeur& liste, Valeur valeur) {
	if (!liste.estListe()) erreur("« ajouter … à … » change une liste ; ce n'en est pas une.");
	liste.listeAChanger().push_back(valeur);
}

void retirer(Valeur& liste, const Valeur& valeur) {
	if (!liste.estListe()) erreur("« retirer … de … » enlève une valeur d’une liste ; ce n’en est pas une.");
	const Liste& l = liste.liste();
	for (size_t i = 0; i < l.size(); i++) {
		if (egal(l[i], valeur)) {
			Liste& m = liste.listeAChanger();
			m.erase(m.begin() + static_cast<long>(i));
			return;
		}
	}
}

void changer_element(Valeur& liste, const Valeur& position, Valeur valeur) {
	long i = position_dans(position, liste);
	if (i < 0) position_refusee(position, liste);
	liste.listeAChanger()[i] = valeur;
}

void changer_champ(Valeur& fiche, const std::vector<std::string>& chemin, Valeur valeur) {
	if (fiche.estRien()) erreur("« " + chemin[0] + " »" + RIEN_LU);
	if (!fiche.estFiche()) erreur("« changer …." + chemin[0] + " par … » change le champ d'une fiche ; ce n'en est pas une.");
	Fiche& f = fiche.ficheAChanger();
	if (chemin.size() == 1) {
		f.place(chemin[0]) = valeur;
		return;
	}
	Valeur* suite = f.trouver(chemin[0]);
	if (!suite) {
		f.place(chemin[0]) = Valeur(Fiche{});
		suite = f.trouver(chemin[0]);
	}
	changer_champ(*suite, std::vector<std::string>(chemin.begin() + 1, chemin.end()), valeur);
}

[[noreturn]] static void pas_un_dictionnaire(const Valeur& v, const std::string& mot) {
	erreur("« " + mot + " » lit un dictionnaire ; " + extrait(v) + " n'en est pas un (variable compte = dictionnaire vide).");
}

void changer_cle(Valeur& dico, const Valeur& cle, Valeur valeur) {
	if (!dico.estFiche()) pas_un_dictionnaire(dico, "changer valeur de … dans");
	dico.ficheAChanger().place(en_texte(cle)) = valeur;
}

void retirer_cle(Valeur& dico, const Valeur& cle) {
	if (!dico.estFiche()) pas_un_dictionnaire(dico, "retirer la cle … de");
	dico.ficheAChanger().retirer(en_texte(cle));
}

Valeur valeur_dans(const Valeur& cle, const Valeur& dico) {
	if (!dico.estFiche()) pas_un_dictionnaire(dico, "valeur de … dans");
	const Valeur* v = dico.fiche().trouver(en_texte(cle));
	return v ? *v : Valeur();
}

Valeur cles(const Valeur& dico) {
	if (!dico.estFiche()) pas_un_dictionnaire(dico, "cles de");
	std::vector<std::string> k;
	for (const auto& c : dico.fiche().champs) k.push_back(c.first);
	k = trier(k, [](const std::string& a, const std::string& b) { return comparer_utf16(a, b); });
	Liste r;
	for (auto& s : k) r.emplace_back(s);
	return Valeur(r);
}

bool a_la_cle(const Valeur& cle, const Valeur& dico) {
	if (!dico.estFiche()) pas_un_dictionnaire(dico, "a la cle");
	return dico.fiche().trouver(en_texte(cle)) != nullptr;
}

Valeur dictionnaire_vide() { return Valeur(Fiche{}); }

/** Un indice de tableau de JavaScript (« 10 ») : entier sans zéro devant, plus petit que 2^32 - 1. */
static bool cle_indice(const std::string& k) {
	if (k.empty() || k.size() > 10) return false;
	for (char c : k) if (c < '0' || c > '9') return false;
	if (k.size() > 1 && k[0] == '0') return false;
	return std::stoull(k) < 4294967295ull;
}

/** L'ordre des clés d'un objet JavaScript : les indices d'abord (croissants), puis les autres dans leur ordre. */
static std::vector<std::string> ordre_js(const std::vector<std::string>& cles_dico) {
	std::vector<std::string> indices, autres;
	for (const auto& k : cles_dico) (cle_indice(k) ? indices : autres).push_back(k);
	indices = trier(indices, [](const std::string& a, const std::string& b) {
		unsigned long long x = std::stoull(a), y = std::stoull(b);
		return x < y ? -1 : (x > y ? 1 : 0);
	});
	indices.insert(indices.end(), autres.begin(), autres.end());
	return indices;
}

static std::vector<std::string> cles_de(const Fiche& f) {
	std::vector<std::string> k;
	for (const auto& c : f.champs) k.push_back(c.first);
	return k;
}

// ─── « afficher » : le texte de console.log de Node ────────────────────────

static std::string cite(const std::string& texte) {
	std::string guillemet = "'";
	if (texte.find('\'') != std::string::npos) {
		if (texte.find('"') == std::string::npos) guillemet = "\"";
		else if (texte.find('\x60') == std::string::npos) guillemet = "\x60";
	}
	std::string r = guillemet;
	for (char32_t c : decoder(texte)) {
		std::string s;
		ajouter_cp(s, c);
		if (s == guillemet || c == U'\\') r += "\\" + s;
		else if (c == 10) r += "\\n";
		else if (c == 9) r += "\\t";
		else if (c == 13) r += "\\r";
		else if (c == 8) r += "\\b";
		else if (c == 12) r += "\\f";
		else if (c == 11) r += "\\x0B";
		else if (c < 0x20 || c == 0x7F) {
			char t[8];
			std::snprintf(t, sizeof t, "\\x%02X", static_cast<unsigned>(c));
			r += t;
		} else r += s;
	}
	return r + guillemet;
}

static bool identifiant_js(const std::string& k) {
	if (k.empty()) return false;
	for (size_t i = 0; i < k.size(); i++) {
		unsigned char c = static_cast<unsigned char>(k[i]);
		bool lettre = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c == '_';
		if (!(lettre || (i > 0 && c >= '0' && c <= '9'))) return false;
	}
	return true;
}

struct Contexte { int profondeur = 0; int retrait = 0; };

static std::string joindre_textes(const std::vector<std::string>& l, const std::string& sep) {
	std::string r;
	for (size_t i = 0; i < l.size(); i++) {
		if (i) r += sep;
		r += l[i];
	}
	return r;
}

/** Les éléments d'une liste de plus de six éléments, rangés en colonnes (groupArrayElements de Node). */
static std::vector<std::string> grouper_colonnes(const std::vector<std::string>& sortie, int total, bool plus_, const Liste& source_, int retrait) {
	int n = plus_ ? total - 1 : total;
	int somme_l = 0, plus_long = 0;
	std::vector<int> largeurs;
	for (int i = 0; i < n; i++) {
		int l = static_cast<int>(unites(sortie[i]));
		largeurs.push_back(l);
		somme_l += l + 2;
		if (plus_long < l) plus_long = l;
	}
	int vrai_max = plus_long + 2;
	if (!(vrai_max * 3 + retrait < 80 && (static_cast<double>(somme_l) / vrai_max > 5.0 || plus_long <= 6))) return sortie;
	double biais = std::sqrt(vrai_max - static_cast<double>(somme_l) / total);
	double max_biaise = std::max(vrai_max - 3 - biais, 1.0);
	double colonnes_d = std::round(std::sqrt(2.5 * max_biaise * n) / max_biaise);
	colonnes_d = std::min(colonnes_d, std::floor((80.0 - retrait) / vrai_max));
	colonnes_d = std::min(colonnes_d, 12.0);
	if (colonnes_d <= 1.0) return sortie;
	int colonnes = static_cast<int>(colonnes_d);
	std::vector<int> max_colonne;
	for (int i = 0; i < colonnes; i++) {
		int lg = 0;
		for (int j = i; j < total; j += colonnes) if (j < n && largeurs[j] > lg) lg = largeurs[j];
		max_colonne.push_back(lg + 2);
	}
	bool a_droite = true;
	for (int i = 0; i < std::min(static_cast<int>(source_.size()), total); i++) {
		if (!source_[i].estNombre()) { a_droite = false; break; }
	}
	std::vector<std::string> lignes;
	for (int i = 0; i < n; i += colonnes) {
		int fin = std::min(i + colonnes, n);
		std::string s;
		int j = i;
		for (; j < fin - 1; j++) {
			int largeur = max_colonne[j - i];
			int ecrit = largeurs[j] + 2;
			if (a_droite) s += std::string(std::max(largeur - ecrit, 0), ' ');
			s += sortie[j] + ", ";
			if (!a_droite) s += std::string(std::max(largeur - ecrit, 0), ' ');
		}
		if (a_droite) s += std::string(std::max(max_colonne[j - i] - 2 - largeurs[j], 0), ' ');
		s += sortie[j];
		lignes.push_back(s);
	}
	if (plus_) lignes.push_back(sortie[n]);
	return lignes;
}

/** reduceToSingleString de Node : une seule ligne si elle tient, sinon une entrée par ligne. */
static std::string reduire(const std::vector<std::string>& sortie, const std::string& ouvre, const std::string& ferme, int profondeur, Contexte& ctx, const Liste* source_, bool plus_) {
	int n = static_cast<int>(sortie.size());
	std::vector<std::string> lignes = sortie;
	if (source_ && n > 6) lignes = grouper_colonnes(sortie, n, plus_, *source_, ctx.retrait);
	if (ctx.profondeur - profondeur < 3 && static_cast<int>(lignes.size()) == n) {
		int debut = n + ctx.retrait + static_cast<int>(ouvre.size()) + 10;
		int total = n + debut;
		bool tient = total + n <= 80;
		for (const auto& s : sortie) {
			if (!tient) break;
			total += static_cast<int>(unites(s));
			if (total > 80) tient = false;
		}
		for (const auto& s : sortie) if (s.find('\n') != std::string::npos) tient = false;
		if (tient) return ouvre + " " + joindre_textes(sortie, ", ") + " " + ferme;
	}
	std::string r = ouvre;
	std::string marge(ctx.retrait + 2, ' ');
	for (size_t i = 0; i < lignes.size(); i++) r += (i > 0 ? ",\n" : "\n") + marge + lignes[i];
	return r + "\n" + std::string(ctx.retrait, ' ') + ferme;
}

static std::string inspecter_(const Valeur& v, int profondeur, Contexte& ctx, bool haut) {
	switch (v.genre()) {
		case Valeur::Genre::Rien: return "null";
		case Valeur::Genre::Booleen: return v.booleen() ? "vrai" : "faux";
		case Valeur::Genre::Nombre: return nombre_js(v.nombre());
		case Valeur::Genre::Texte: return haut ? v.texte() : cite(v.texte());
		case Valeur::Genre::Fonction:
			if (v.fonctionLue().anonyme) return "[Function (anonymous)]";
			return "[Function: " + v.fonctionLue().nom + "]";
		case Valeur::Genre::Liste: {
			const Liste& l = v.liste();
			if (l.empty()) return "[]";
			if (profondeur > 2) return "[Array]";
			ctx.profondeur = profondeur + 1;
			size_t n = std::min<size_t>(l.size(), 100);
			std::vector<std::string> sortie;
			for (size_t i = 0; i < n; i++) {
				ctx.retrait += 2;
				sortie.push_back(inspecter_(l[i], profondeur + 1, ctx, false));
				ctx.retrait -= 2;
			}
			if (l.size() > 100) {
				size_t r = l.size() - 100;
				sortie.push_back("... " + std::to_string(r) + " more item" + (r > 1 ? "s" : ""));
			}
			return reduire(sortie, "[", "]", profondeur + 1, ctx, &l, l.size() > 100);
		}
		case Valeur::Genre::Fiche: {
			const Fiche& f = v.fiche();
			if (f.champs.empty()) return "{}";
			if (profondeur > 2) return "[Object]";
			ctx.profondeur = profondeur + 1;
			std::vector<std::string> sortie;
			for (const auto& k : ordre_js(cles_de(f))) {
				std::string cle = identifiant_js(k) ? k : cite(k);
				ctx.retrait += 2;
				sortie.push_back(cle + ": " + inspecter_(*f.trouver(k), profondeur + 1, ctx, false));
				ctx.retrait -= 2;
			}
			return reduire(sortie, "{", "}", profondeur + 1, ctx, nullptr, false);
		}
	}
	return "";
}

std::string inspecter(const Valeur& v) {
	Contexte ctx;
	return inspecter_(v, 0, ctx, true);
}

void afficher(const Valeur& v, bool sur_erreur) {
	std::string t = inspecter(v);
	if (afficheur) {
		afficheur(v.estTexte() ? v.texte() : t, sur_erreur);
		return;
	}
	(sur_erreur ? std::cerr : std::cout) << t << '\n';
}

// ─── « noter » ─────────────────────────────────────────────────────────────

static std::string json_texte(const std::string& t);

static std::string apercu(const Valeur& v, int profondeur) {
	switch (v.genre()) {
		case Valeur::Genre::Rien: return "rien";
		case Valeur::Genre::Booleen: return v.booleen() ? "vrai" : "faux";
		case Valeur::Genre::Nombre:
			if (!std::isfinite(v.nombre())) return nombre_js(v.nombre());
			return nombre_fr(v.nombre(), 0, 6, " ");
		case Valeur::Genre::Texte: return json_texte(v.texte());
		case Valeur::Genre::Liste: {
			size_t n = v.liste().size();
			if (profondeur > 0) return "[" + std::to_string(n) + " élément" + (n > 1 ? "s" : "") + "]";
			std::vector<std::string> m;
			for (size_t i = 0; i < std::min<size_t>(n, 5); i++) m.push_back(apercu(v.liste()[i], profondeur + 1));
			std::string r = "[" + joindre_textes(m, ", ");
			if (n > 5) r += ", … (" + std::to_string(n) + " éléments)";
			return r + "]";
		}
		case Valeur::Genre::Fiche: {
			if (profondeur > 1) return "{…}";
			std::vector<std::string> o = ordre_js(cles_de(v.fiche()));
			std::vector<std::string> m;
			for (size_t i = 0; i < std::min<size_t>(o.size(), 8); i++) m.push_back(o[i] + ": " + apercu(*v.fiche().trouver(o[i]), profondeur + 1));
			return "{ " + joindre_textes(m, ", ") + (o.size() > 8 ? ", …" : "") + " }";
		}
		case Valeur::Genre::Fonction: return "function";
	}
	return "{}";
}

void noter(const std::string& lieu, const std::vector<std::string>& libelles, const Liste& valeurs, const std::vector<bool>& titres) {
#if defined(UE_BUILD_SHIPPING) && UE_BUILD_SHIPPING
	(void)lieu; (void)libelles; (void)valeurs; (void)titres;
	return;
#else
	const char* env = std::getenv("NODE_ENV");
	if (env && std::string(env) == "production") return;
	std::string r = lieu.empty() ? "" : "[" + lieu + "] ";
	std::vector<std::string> m;
	for (size_t i = 0; i < valeurs.size(); i++) {
		if (titres[i]) m.push_back(en_texte(valeurs[i]));
		else m.push_back(libelles[i] + " = " + apercu(valeurs[i], 0));
	}
	std::cerr << r << joindre_textes(m, " ; ") << '\n';
#endif
}

// ─── Le JSON ───────────────────────────────────────────────────────────────

static std::string json_texte(const std::string& t) {
	std::string r = "\"";
	for (unsigned char c : t) {
		if (c == '"') r += "\\\"";
		else if (c == '\\') r += "\\\\";
		else if (c == '\n') r += "\\n";
		else if (c == '\r') r += "\\r";
		else if (c == '\t') r += "\\t";
		else if (c == 8) r += "\\b";
		else if (c == 12) r += "\\f";
		else if (c < 0x20) {
			char x[8];
			std::snprintf(x, sizeof x, "\\u%04x", c);
			r += x;
		} else r += static_cast<char>(c);
	}
	return r + "\"";
}

/** Au plus 512 niveaux imbriqués, en lecture comme en écriture (comme la cible C) : la pile du jeu ne déborde jamais. */
static const int JSON_PROFONDEUR = 512;

static std::string json_niveau(const Valeur& v, bool trier_cles, int niveau) {
	if ((v.estListe() || v.estFiche()) && niveau >= JSON_PROFONDEUR) erreur("« en json de » : la valeur dépasse 512 niveaux imbriqués.");
	switch (v.genre()) {
		case Valeur::Genre::Rien:
		case Valeur::Genre::Fonction: return "null";
		case Valeur::Genre::Booleen: return v.booleen() ? "true" : "false";
		case Valeur::Genre::Nombre: return std::isfinite(v.nombre()) ? nombre_js(v.nombre()) : "null";
		case Valeur::Genre::Texte: return json_texte(v.texte());
		case Valeur::Genre::Liste: {
			std::vector<std::string> m;
			for (const auto& x : v.liste()) m.push_back(json_niveau(x, trier_cles, niveau + 1));
			return "[" + joindre_textes(m, ",") + "]";
		}
		case Valeur::Genre::Fiche: {
			std::vector<std::string> depart = cles_de(v.fiche());
			if (trier_cles) depart = trier(depart, [](const std::string& a, const std::string& b) { return comparer_utf16(a, b); });
			std::vector<std::string> m;
			for (const auto& k : ordre_js(depart)) m.push_back(json_texte(k) + ":" + json_niveau(*v.fiche().trouver(k), trier_cles, niveau + 1));
			return "{" + joindre_textes(m, ",") + "}";
		}
	}
	return "null";
}

std::string json(const Valeur& v, bool trier_cles) { return json_niveau(v, trier_cles, 0); }

std::string en_json(const Valeur& v) { return json(v, true); }

struct LecteurJson {
	std::u32string t;
	size_t i = 0;
	std::string source_;
	int niveau = 0;

	/** Un niveau de plus (un tableau ou un objet ouvert) ; au-delà de 512, le texte est refusé. */
	struct Niveau {
		LecteurJson& j;
		explicit Niveau(LecteurJson& lecteur) : j(lecteur) {
			if (j.niveau >= JSON_PROFONDEUR) erreur("« lire json » : ce texte n'est pas du JSON valide (la profondeur dépasse 512 niveaux imbriqués).");
			j.niveau++;
		}
		~Niveau() { j.niveau--; }
	};

	[[noreturn]] void refuse() {
		if (i >= t.size()) erreur("« lire json » : ce texte n'est pas du JSON valide (fin inattendue).");
		char32_t c = t[i];
		std::string car;
		if (c < 0x20 || c == 0x7f) {
			char x[8];
			std::snprintf(x, sizeof x, "\\x%02X", static_cast<unsigned>(c));
			car = x;
		} else ajouter_cp(car, c);
		erreur("« lire json » : ce texte n'est pas du JSON valide (caractère « " + car + " » inattendu dans \"" + extrait(Valeur(source_)) + "\").");
	}

	void espaces() {
		while (i < t.size() && (t[i] == ' ' || t[i] == '\t' || t[i] == '\n' || t[i] == '\r')) i++;
	}

	static int hexa(char32_t c) {
		if (c >= '0' && c <= '9') return static_cast<int>(c - '0');
		if (c >= 'a' && c <= 'f') return static_cast<int>(c - 'a' + 10);
		if (c >= 'A' && c <= 'F') return static_cast<int>(c - 'A' + 10);
		return -1;
	}

	int quatre(size_t p) {
		if (p + 4 > t.size()) return -1;
		int v = 0;
		for (size_t k = p; k < p + 4; k++) {
			int h = hexa(t[k]);
			if (h < 0) return -1;
			v = v * 16 + h;
		}
		return v;
	}

	std::string chaine() {
		i++;
		std::u32string r;
		while (i < t.size()) {
			char32_t c = t[i];
			if (c == '"') { i++; return encoder(r); }
			if (c < 0x20) refuse();
			if (c == '\\') {
				i++;
				if (i >= t.size()) break;
				char32_t s = t[i];
				switch (s) {
					case '"': r += U'"'; i++; continue;
					case '\\': r += U'\\'; i++; continue;
					case '/': r += U'/'; i++; continue;
					case 'b': r += char32_t(8); i++; continue;
					case 'f': r += char32_t(12); i++; continue;
					case 'n': r += U'\n'; i++; continue;
					case 'r': r += U'\r'; i++; continue;
					case 't': r += U'\t'; i++; continue;
					default: break;
				}
				int code = s == 'u' ? quatre(i + 1) : -1;
				if (code >= 0) {
					i += 5;
					if (code >= 0xD800 && code <= 0xDBFF && i + 1 < t.size() && t[i] == '\\' && t[i + 1] == 'u') {
						int bas = quatre(i + 2);
						if (bas >= 0xDC00 && bas <= 0xDFFF) {
							code = 0x10000 + ((code - 0xD800) << 10) + (bas - 0xDC00);
							i += 6;
						}
					}
					r += static_cast<char32_t>(code);
					continue;
				}
				refuse();
			}
			r += c;
			i++;
		}
		refuse();
	}

	bool chiffre(size_t p) const { return p < t.size() && t[p] >= '0' && t[p] <= '9'; }

	Valeur valeur() {
		espaces();
		if (i >= t.size()) refuse();
		char32_t c = t[i];
		if (c == '{') {
			Niveau n(*this);
			i++;
			Fiche d;
			espaces();
			if (i < t.size() && t[i] == '}') { i++; return Valeur(d); }
			while (true) {
				espaces();
				if (i >= t.size() || t[i] != '"') refuse();
				std::string cle = chaine();
				espaces();
				if (i >= t.size() || t[i] != ':') refuse();
				i++;
				d.place(cle) = valeur();
				espaces();
				if (i < t.size() && t[i] == ',') { i++; continue; }
				if (i < t.size() && t[i] == '}') { i++; return Valeur(d); }
				refuse();
			}
		}
		if (c == '[') {
			Niveau n(*this);
			i++;
			Liste l;
			espaces();
			if (i < t.size() && t[i] == ']') { i++; return Valeur(l); }
			while (true) {
				l.push_back(valeur());
				espaces();
				if (i < t.size() && t[i] == ',') { i++; continue; }
				if (i < t.size() && t[i] == ']') { i++; return Valeur(l); }
				refuse();
			}
		}
		if (c == '"') return Valeur(chaine());
		if (t.compare(i, 4, U"true") == 0) { i += 4; return Valeur(true); }
		if (t.compare(i, 5, U"false") == 0) { i += 5; return Valeur(false); }
		if (t.compare(i, 4, U"null") == 0) { i += 4; return Valeur(); }
		size_t debut = i;
		if (i < t.size() && t[i] == '-') i++;
		if (!chiffre(i)) refuse();
		if (t[i] == '0') i++;
		else while (chiffre(i)) i++;
		if (i < t.size() && t[i] == '.') {
			i++;
			if (!chiffre(i)) refuse();
			while (chiffre(i)) i++;
		}
		if (i < t.size() && (t[i] == 'e' || t[i] == 'E')) {
			i++;
			if (i < t.size() && (t[i] == '+' || t[i] == '-')) i++;
			if (!chiffre(i)) refuse();
			while (chiffre(i)) i++;
		}
		return Valeur(lire_decimal(encoder(t.substr(debut, i - debut))));
	}
};

Valeur lire_json(const Valeur& texte) {
	LecteurJson j;
	j.source_ = ou_vide(texte);
	j.t = decoder(j.source_);
	Valeur v = j.valeur();
	j.espaces();
	if (j.i < j.t.size()) j.refuse();
	return v;
}

// ─── Les fichiers ──────────────────────────────────────────────────────────

/** Le système lit un texte C : un caractère nul le couperait, et désignerait autre chose. */
static void refuser_caractere_nul(const std::string& t, const char* quoi, const char* suite) {
	const size_t n = t.find('\0');
	if (n != std::string::npos) erreur(std::string(quoi) + " « " + t.substr(0, n) + "… » contient un caractère nul (U+0000) : il est refusé, il désignerait " + suite + ".");
}

static std::string chemin_de(const Valeur& chemin) {
	std::string c = en_texte(chemin);
	refuser_caractere_nul(c, "le chemin", "un autre fichier");
	if (!c.empty() && c[0] == '/') return c;
	return dossier.empty() ? c : dossier + "/" + c;
}

/** La raison d'un échec de fichier, dite comme la cible « programme » (Node). */
static std::string raison_fichier(int e) {
	switch (e) {
		case ENOENT: return "il n'existe pas";
		case EACCES: return "l'accès est refusé";
		case EISDIR: return "c'est un dossier";
		case ENOTDIR: return "un dossier du chemin n'existe pas";
		default: return std::strerror(e);
	}
}

/** Le texte écrit dans un fichier : rien s'écrit comme un texte vide. */
static std::string texte_a_ecrire(const Valeur& v) { return v.estRien() ? std::string() : en_texte(v); }

std::string lire_fichier(const Valeur& chemin) {
	std::string c = chemin_de(chemin);
	std::error_code e;
	if (std::filesystem::is_directory(c, e)) erreur("« lire le fichier » : impossible de lire « " + en_texte(chemin) + " » (" + raison_fichier(EISDIR) + ").");
	errno = 0;
	std::ifstream f(c, std::ios::binary);
	if (!f) erreur("« lire le fichier » : impossible de lire « " + en_texte(chemin) + " » (" + raison_fichier(errno ? errno : ENOENT) + ").");
	std::stringstream ss;
	ss << f.rdbuf();
	return ss.str();
}

void ecrire_fichier(const Valeur& chemin, const Valeur& valeur, bool ajouter_) {
	std::string c = chemin_de(chemin);
	std::error_code e;
	const std::string mot = ajouter_ ? "« ajouter … au fichier »" : "« ecrire … dans le fichier »";
	if (std::filesystem::is_directory(c, e)) erreur(mot + " : impossible d'écrire « " + en_texte(chemin) + " » (" + raison_fichier(EISDIR) + ").");
	errno = 0;
	std::ofstream f(c, std::ios::binary | (ajouter_ ? std::ios::app : std::ios::trunc));
	if (!f) erreur(mot + " : impossible d'écrire « " + en_texte(chemin) + " » (" + raison_fichier(errno ? errno : ENOENT) + ").");
	f << texte_a_ecrire(valeur);
	if (ajouter_) f << '\n';
}

bool fichier_existe(const Valeur& chemin) {
	std::error_code e;
	return std::filesystem::exists(chemin_de(chemin), e);
}

Valeur fichiers_du_dossier(const Valeur& chemin) {
	std::error_code e;
	std::filesystem::directory_iterator it(chemin_de(chemin), e);
	if (e) erreur("« fichiers du dossier » : impossible de lire « " + en_texte(chemin) + " » (" + raison_fichier(e.value()) + ").");
	std::vector<std::string> noms;
	for (const auto& entree : it) noms.push_back(entree.path().filename().string());
	std::sort(noms.begin(), noms.end(), [](const std::string& a, const std::string& b) { return comparer_utf16(a, b) < 0; });
	Liste r;
	for (auto& n : noms) r.push_back(Valeur(n));
	return Valeur(r);
}

void supprimer_fichier(const Valeur& chemin) {
	std::string c = chemin_de(chemin);
	std::error_code e;
	if (std::filesystem::is_directory(c, e)) erreur("« supprimer le fichier » : impossible de supprimer « " + en_texte(chemin) + " » (" + raison_fichier(EISDIR) + ").");
	if (!std::filesystem::remove(c, e)) erreur("« supprimer le fichier » : impossible de supprimer « " + en_texte(chemin) + " » (" + raison_fichier(e ? e.value() : ENOENT) + ").");
}

void creer_dossier(const Valeur& chemin) {
	std::error_code e;
	std::filesystem::create_directories(chemin_de(chemin), e);
	if (e) erreur("« creer le dossier » : impossible de créer « " + en_texte(chemin) + " » (" + raison_fichier(e.value()) + ").");
}

Valeur environnement(const Valeur& nom) {
	std::string t = en_texte(nom);
	refuser_caractere_nul(t, "le nom", "une autre variable d'environnement");
	const char* v = std::getenv(t.c_str());
	return v ? Valeur(std::string(v)) : Valeur();
}

// ─── Les parties et les succès ─────────────────────────────────────────────

namespace {
struct StockageFichiers : Stockage {
	std::string d;
	explicit StockageFichiers(std::string dossier_) : d(std::move(dossier_)) {}
	bool ecrire(const std::string& cle, const std::string& contenu) override {
		std::error_code e;
		std::filesystem::create_directories(d, e);
		std::string temporaire = d + "/." + identifiant_unique() + ".tmp";
		{
			std::ofstream f(temporaire, std::ios::binary | std::ios::trunc);
			if (!f) return false;
			f << contenu;
		}
		std::filesystem::rename(temporaire, d + "/" + cle, e);
		if (e) std::filesystem::remove(temporaire, e);
		return !e;
	}
	std::optional<std::string> lire(const std::string& cle) override {
		std::ifstream f(d + "/" + cle, std::ios::binary);
		if (!f) return std::nullopt;
		std::stringstream ss;
		ss << f.rdbuf();
		return ss.str();
	}
	bool supprimer(const std::string& cle) override {
		std::error_code e;
		std::filesystem::remove(d + "/" + cle, e);
		return !e;
	}
	std::vector<std::string> lister() override {
		std::vector<std::string> r;
		std::error_code e;
		if (!std::filesystem::is_directory(d, e)) return r;
		for (const auto& f : std::filesystem::directory_iterator(d, e)) r.push_back(f.path().filename().string());
		return r;
	}
};
}

std::unique_ptr<Stockage> stockage_fichiers(const std::string& d) { return std::make_unique<StockageFichiers>(d); }

static Stockage& le_stockage() {
	if (!stockage) stockage = stockage_fichiers(dossier.empty() ? "sauvegardes" : dossier + "/sauvegardes");
	return *stockage;
}

std::string maintenant() {
	using namespace std::chrono;
	auto t = system_clock::now();
	auto ms = duration_cast<milliseconds>(t.time_since_epoch()).count() % 1000;
	std::time_t s = system_clock::to_time_t(t);
	std::tm u{};
#if defined(_WIN32)
	gmtime_s(&u, &s);
#else
	gmtime_r(&s, &u);
#endif
	char r[40];
	std::snprintf(r, sizeof r, "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ", u.tm_year + 1900, u.tm_mon + 1, u.tm_mday, u.tm_hour, u.tm_min, u.tm_sec, static_cast<int>(ms));
	return r;
}

static std::map<std::string, Valeur> titres_succes;

static constexpr size_t TAILLE_PARTIE_MAX = 4 * 1024 * 1024;
static constexpr size_t TAILLE_SUCCES_MAX = 64 * 1024;
static constexpr int PROFONDEUR_PARTIE_MAX = 64;

static std::string cle_partie(const std::string& genre, const Valeur& nom) { return genre + "-" + empreinte(nom) + ".json"; }

static bool fiche_partie(const Valeur& v, int profondeur = 0) {
	if (profondeur > PROFONDEUR_PARTIE_MAX) return false;
	switch (v.genre()) {
		case Valeur::Genre::Texte:
		case Valeur::Genre::Booleen: return true;
		case Valeur::Genre::Nombre: return std::isfinite(v.nombre());
		case Valeur::Genre::Liste:
			for (const auto& x : v.liste()) if (!fiche_partie(x, profondeur + 1)) return false;
			return true;
		case Valeur::Genre::Fiche:
			for (const auto& c : v.fiche().champs) if (!fiche_partie(c.second, profondeur + 1)) return false;
			return true;
		default: return false;
	}
}

bool verifier_modele_partie(const Valeur& v, const Valeur& modele, int profondeur) {
	if (modele.estRien()) return true;
	if (profondeur > PROFONDEUR_PARTIE_MAX || !modele.estFiche()) return false;
	const Valeur* gv = modele.fiche().trouver("g");
	const std::string g = gv && gv->estTexte() ? gv->texte() : std::string();
	if (g == "nombre") {
		if (!v.estNombre() || !std::isfinite(v.nombre())) return false;
		const double x = v.nombre();
		const Valeur* e = modele.fiche().trouver("e");
		if (e && e->estBooleen() && e->booleen() && x != tronquer(x)) return false;
		const Valeur* mn = modele.fiche().trouver("min");
		if (mn && mn->estNombre() && x < mn->nombre()) return false;
		const Valeur* mx = modele.fiche().trouver("max");
		if (mx && mx->estNombre() && x > mx->nombre()) return false;
		return true;
	}
	if (g == "texte") return v.estTexte();
	if (g == "booleen") return v.estBooleen();
	if (g == "liste") {
		if (!v.estListe()) return false;
		if (const Valeur* sous = modele.fiche().trouver("de")) {
			for (const auto& el : v.liste()) if (!verifier_modele_partie(el, *sous, profondeur + 1)) return false;
		}
		return true;
	}
	if (g == "fiche") {
		if (!v.estFiche()) return false;
		if (const Valeur* cm = modele.fiche().trouver("c"); cm && cm->estFiche()) {
			for (const auto& [k, sub] : cm->fiche().champs) {
				// Un champ absent vient d'un ancien format : le jeu le complète d'après « version de la partie … ».
				if (const Valeur* dv = v.fiche().trouver(k)) {
					if (!verifier_modele_partie(*dv, sub, profondeur + 1)) return false;
				}
			}
		}
		return true;
	}
	return true;
}

bool valider_partie_chargee(const Valeur& v, const Valeur& modele) {
	if (verifier_modele_partie(v, modele, 0)) return true;
	erreur("La partie est illisible.");
}

static void ecrire_partie(const std::string& cle, const Valeur& valeur) {
	std::string texte = json(valeur, false);
	std::string contenu = empreinte(Valeur(texte)) + "\n" + texte;
	size_t plafond = (cle.rfind("partie-", 0) == 0) ? TAILLE_PARTIE_MAX : TAILLE_SUCCES_MAX;
	if (contenu.size() > plafond) erreur("La partie dépasse la taille maximale autorisée.");
	if (!le_stockage().ecrire(cle, contenu)) erreur("Impossible d’écrire dans le stockage local.");
}

static std::optional<Valeur> lire_fichier_partie(const std::string& cle, bool obligatoire) {
	std::optional<std::string> lu = le_stockage().lire(cle);
	if (lu) {
		const std::string& s = *lu;
		bool partie = cle.rfind("partie-", 0) == 0;
		size_t plafond = partie ? TAILLE_PARTIE_MAX : TAILLE_SUCCES_MAX;
		if (s.size() <= plafond && s.size() > 65 && s[64] == '\n') {
			std::string texte = s.substr(65);
			if (empreinte(Valeur(texte)) == s.substr(0, 64)) {
				std::optional<Valeur> v;
				try { v = lire_json(Valeur(texte)); } catch (const Erreur&) {}
				if (v && v->estFiche() && v->fiche().trouver("nom") && v->fiche().trouver("nom")->estTexte()) {
					const Fiche& f = v->fiche();
					const Valeur* nom_s = f.trouver("nom");
					if (cle == cle_partie(partie ? "partie" : "succes", *nom_s)) {
						if (partie) {
							const Valeur* version = f.trouver("version");
							const Valeur* date = f.trouver("date");
							const Valeur* etat = f.trouver("etat");
							if (date && date->estTexte() && version && version->estNombre() && version->nombre() == tronquer(version->nombre()) && version->nombre() > 0 && std::fabs(version->nombre()) <= 9007199254740991.0 && etat && etat->estFiche() && fiche_partie(*etat)) return v;
						} else {
							const Valeur* titre = f.trouver("titre");
							const Valeur* description = f.trouver("description");
							if (titre && titre->estTexte() && description && description->estTexte()
								&& nom_s->texte().size() <= 1024 && titre->texte().size() <= 4096 && description->texte().size() <= 16384) {
								return Valeur(Fiche{{"nom", *nom_s}, {"titre", *titre}, {"description", *description}});
							}
						}
					}
				}
			}
		}
	}
	if (obligatoire) erreur(lu ? "La partie est illisible." : "La partie est absente.");
	return std::nullopt;
}

void enregistrer_partie(const Valeur& etat, const Valeur& nom, const Valeur& version) {
	if (!etat.estFiche() || !fiche_partie(etat)) erreur("La partie doit contenir une fiche sérialisable.");
	if (!version.estNombre() || version.nombre() != tronquer(version.nombre()) || version.nombre() < 1.0 || version.nombre() > 9007199254740991.0) erreur("La version de la partie doit être un entier positif.");
	ecrire_partie(cle_partie("partie", nom), Valeur(Fiche{{"nom", nom}, {"date", Valeur(maintenant())}, {"version", Valeur(version.nombre())}, {"etat", etat}}));
}

Valeur lire_partie(const Valeur& nom) { return *lire_fichier_partie(cle_partie("partie", nom), true)->fiche().trouver("etat"); }
Valeur version_partie(const Valeur& nom) { return *lire_fichier_partie(cle_partie("partie", nom), true)->fiche().trouver("version"); }
bool partie_existe(const Valeur& nom) { return lire_fichier_partie(cle_partie("partie", nom), false).has_value(); }

void supprimer_partie(const Valeur& nom) {
	std::string cle = cle_partie("partie", nom);
	if (le_stockage().lire(cle) && !le_stockage().supprimer(cle)) erreur("Impossible de supprimer la partie.");
}

static Liste enumerer_parties(const std::string& genre) {
	Liste fiches;
	for (const auto& cle : le_stockage().lister()) {
		if (cle.rfind(genre + "-", 0) == 0 && finit_par_texte(cle, ".json")) {
			if (auto f = lire_fichier_partie(cle, false)) fiches.push_back(*f);
		}
	}
	return trier(fiches, [](const Valeur& a, const Valeur& b) { return comparer_utf16(a.fiche().trouver("nom")->texte(), b.fiche().trouver("nom")->texte()); });
}

Valeur parties_sauvegardees() {
	Liste r;
	for (const auto& f : enumerer_parties("partie")) r.emplace_back(Fiche{{"nom", *f.fiche().trouver("nom")}, {"date", *f.fiche().trouver("date")}, {"version", *f.fiche().trouver("version")}});
	return Valeur(r);
}

void declarer_succes(const Valeur& nom, const Valeur& titre, const Valeur& description) {
	titres_succes[en_texte(nom)] = Valeur(Fiche{{"nom", nom}, {"titre", titre}, {"description", description}});
}

void debloquer_succes(const Valeur& nom) {
	if (succes_est_debloque(nom)) return;
	auto it = titres_succes.find(en_texte(nom));
	Valeur s = it != titres_succes.end() ? it->second : Valeur(Fiche{{"nom", nom}, {"titre", nom}, {"description", Valeur("")}});
	ecrire_partie(cle_partie("succes", nom), s);
}

bool succes_est_debloque(const Valeur& nom) { return lire_fichier_partie(cle_partie("succes", nom), false).has_value(); }

Valeur succes_debloques() {
	Liste r;
	for (const auto& f : enumerer_parties("succes")) {
		auto it = titres_succes.find(f.fiche().trouver("nom")->texte());
		r.push_back(it != titres_succes.end() ? it->second : f);
	}
	return Valeur(r);
}

// ─── Lancer un programme ───────────────────────────────────────────────────

int lancer(const std::function<void(const Valeur&)>& programme, int argc, char** argv) {
	const char* d = std::getenv("HUMALIS_DOSSIER");
	if (d) dossier = d;
	// Les parties d'un programme : dans le dossier « sauvegardes » à côté de lui (comme le programme Node).
	if (!stockage && argc > 0) {
		std::error_code e;
		std::filesystem::path ici = std::filesystem::absolute(argv[0], e).parent_path();
		stockage = stockage_fichiers((ici / "sauvegardes").string());
	}
	Liste arguments;
	for (int i = 1; i < argc; i++) arguments.emplace_back(std::string(argv[i]));
	int code = 0;
	const auto dire = [&](const Erreur& e) {
		std::cout.flush();
		if (e.ligne > 0) std::cerr << "Erreur, ligne " << e.ligne << " : " << e.raison << '\n';
		else std::cerr << "Erreur : " << e.raison << '\n';
		code = 1;
	};
	try {
		programme(Valeur(arguments));
	} catch (const Quitter& q) {
		code = q.code;
	} catch (const Erreur& e) {
		dire(e);
	} catch (const std::bad_alloc&) {
		dire(erreur_memoire());
	} catch (const std::length_error&) {
		dire(erreur_memoire());
	} catch (const std::exception& x) {
		dire(erreur_de(x));
	}
	std::cout.flush();
	return code;
}

} // namespace hm
`;
