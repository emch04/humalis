import { describe, expect, it } from 'vitest';
import { compilerEtJouerMoteurUnreal } from './aide-unreal-cpp.js';

describe('revue 4.1.0 — Unreal, constat 3 : validation des sauvegardes USaveGame, parties chargées et bornes de persistance', () => {
  it('normalise lire_memoire depuis UHumalisSauvegarde (rejette mauvais type, 1e400, > 64 niveaux, > 4 Mio) tout en gardant les anciens champs', () => {
    const code = [
      'page "scène [1] été" :',
      '    variable meilleur = 10 avec memorisee',
      '    variable profil = fiche avec score 0 et titre "Départ" et bonus 5 avec memorisee',
      '    variable profond = rien avec memorisee',
      '    scene 3d "sc" de 800 par 500 avec description "Mémoire" :',
      '        plan a 0, 0, 0 de 10 par 10',
      '    quand la page se charge :',
      '        afficher "MEILLEUR={meilleur}"',
      '        afficher "PROFIL={profil.score}|{profil.titre}|{profil.bonus}"',
      '        si profond est rien :',
      '            afficher "PROFOND_RIEN"',
    ].join('\n');

    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include "HumalisValeur.h"
#include <iostream>

int main() {
	// 1. UHumalisSauvegarde piégée (mauvais type pour meilleur, Inf/1e400 pour profil).
	{
		UHumalisSauvegarde* Sav = NewObject<UHumalisSauvegarde>();
		Sav->Entrees.Add("memoire:scène [1] été:meilleur", "\"pirate\"");
		Sav->Entrees.Add("memoire:scène [1] été:profil", "{\"score\":1e400,\"titre\":123,\"bonus\":true}");
		std::string ProfondMemo = "1";
		for (int i = 0; i < 70; ++i) ProfondMemo = "{\"k\":" + ProfondMemo + "}";
		Sav->Entrees.Add("memoire:scène [1] été:profond", FString(ProfondMemo));
		HumalisFaux::EmplacementSauvegarde = Sav;

		AHumalisJeu* Jeu = new AHumalisJeu();
		Jeu->Monde = &HumalisFaux::MondeDefaut;
		Jeu->BeginPlay();
		Jeu->Tick(1.0f / 60.0f);
		Jeu->EndPlay(EEndPlayReason::Quit);
		delete Jeu;
	}
	// 2. Ancienne sauvegarde où un champ ajouté depuis (« bonus ») est absent : les anciens champs doivent être gardés.
	{
		UHumalisSauvegarde* Sav2 = NewObject<UHumalisSauvegarde>();
		Sav2->Entrees.Add("memoire:scène [1] été:meilleur", "99");
		Sav2->Entrees.Add("memoire:scène [1] été:profil", "{\"score\":77,\"titre\":\"scène [1] été\"}");
		HumalisFaux::EmplacementSauvegarde = Sav2;

		AHumalisJeu* Jeu = new AHumalisJeu();
		Jeu->Monde = &HumalisFaux::MondeDefaut;
		Jeu->BeginPlay();
		Jeu->Tick(1.0f / 60.0f);
		Jeu->EndPlay(EEndPlayReason::Quit);
		delete Jeu;
	}
	for (const auto& L : HumalisFaux::Journaux) std::cout << L << "\n";
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(code, pilote, { nom: 'sav_memoire' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    // Run 1 : valeurs corrompues rejetées -> valeurs de départ intactes.
    expect(r.stdout).toContain('MEILLEUR=10');
    expect(r.stdout).toContain('PROFIL=0|Départ|5');
    expect(r.stdout).toContain('PROFOND_RIEN');
    // Run 2 (essai négatif) : ancienne sauvegarde restaurée + nouveau champ complété par défaut.
    expect(r.stdout).toContain('MEILLEUR=99');
    expect(r.stdout).toContain('PROFIL=77|scène [1] été|5');
  }, 120_000);

  it('une variable mémorisée de plus de 4 Mio : le dernier état gardé reste, et le jeu le dit une seule fois', () => {
    const code = [
      'page "scène" :',
      '    variable journal = "petit" avec memorisee',
      '    scene 3d "sc" de 800 par 500 avec description "Mémoire" :',
      '        plan a 0, 0, 0 de 10 par 10',
      '    bouton "Grossir"',
      '    quand l\'utilisateur clique sur "Grossir" :',
      '        repeter 23 fois :',
      '            changer journal par "{journal}{journal}"',
    ].join('\n');
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>

int main() {
	UHumalisSauvegarde* Sav = NewObject<UHumalisSauvegarde>();
	HumalisFaux::EmplacementSauvegarde = Sav;
	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);
	Jeu->Cliquer("bouton_grossir");
	for (int i = 0; i < 3; ++i) Jeu->Tick(1.0f / 60.0f);
	const FString* Garde = Sav->Entrees.Find("memoire:scène:journal");
	std::cout << "GARDE=" << (Garde ? std::string(**Garde) : std::string("aucune")).substr(0, 40) << "\n";
	for (const auto& L : HumalisFaux::Journaux) std::cout << L << "\n";
	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(code, pilote, { nom: 'sav_trop_grande' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toContain('GARDE="petit"');
    expect(r.stdout.match(/dépasse 4 Mio/g) ?? []).toHaveLength(1);
  }, 120_000);

  it('rejette dans charger la partie les champs de mauvais type, les nombres non entiers/hors bornes et limite taille/profondeur/nombre/succès', () => {
    const code = [
      'page "sauvegardes" :',
      '    variable etat = fiche avec niveau 1 et nom "scène [1] été" et sacs ["a"]',
      '    scene 3d "sc" de 800 par 500 avec description "Parties" :',
      '        plan a 0, 0, 0 de 10 par 10',
      '    quand la page se charge :',
      '        sauvegarder etat dans la partie "legitime [été] 1" avec version 1',
      '        essayer :',
      '            charger la partie "type_invalide" dans etat',
      '            afficher "TYPE_INVALIDE_ACCEPTE"',
      '        si erreur :',
      '            afficher "TYPE_INVALIDE_REFUSE"',
      '        essayer :',
      '            charger la partie "liste_invalide" dans etat',
      '            afficher "LISTE_INVALIDE_ACCEPTE"',
      '        si erreur :',
      '            afficher "LISTE_INVALIDE_REFUSE"',
      '        essayer :',
      '            charger la partie "ancienne" dans etat',
      '            afficher "ANCIENNE={etat.niveau}|{etat.nom}"',
      '        si erreur :',
      '            afficher "ANCIENNE_REFUSEE:{raison}"',
      '        pour chaque s dans succes debloques :',
      '            variable j = en json de s',
      '            afficher "S={j}"',
      '        variable np = 0',
      '        pour chaque p dans parties sauvegardees :',
      '            changer np par np + 1',
      '        afficher "COUNT={np}"',
    ].join('\n');

    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include "HumalisValeur.h"
#include <iostream>

static FString Cle(const std::string& genre, const std::string& nom) {
	return FString(genre + "-" + hm::empreinte(hm::Valeur(nom)) + ".json");
}
static FString Signer(const std::string& corps) {
	return FString(hm::empreinte(hm::Valeur(corps)) + "\n" + corps);
}

int main() {
	UHumalisSauvegarde* Sav = NewObject<UHumalisSauvegarde>();
	// 1. Mauvais type dans etat ("niveau":"pirate").
	Sav->Entrees.Add(Cle("partie", "type_invalide"), Signer("{\"nom\":\"type_invalide\",\"date\":\"2026\",\"version\":1,\"etat\":{\"niveau\":\"pirate\",\"nom\":\"x\",\"sacs\":[\"a\"]}}"));
	// 2. Mauvais type d'élément de liste ("sacs":[123] pour liste de textes).
	Sav->Entrees.Add(Cle("partie", "liste_invalide"), Signer("{\"nom\":\"liste_invalide\",\"date\":\"2026\",\"version\":1,\"etat\":{\"niveau\":2,\"nom\":\"x\",\"sacs\":[123]}}"));
	// 3. Ancienne sauvegarde valide sans le champ « sacs » ajouté depuis.
	Sav->Entrees.Add(Cle("partie", "ancienne"), Signer("{\"nom\":\"ancienne\",\"date\":\"2026\",\"version\":1,\"etat\":{\"niveau\":7,\"nom\":\"scène [1] été\"}}"));
	// 4. Succès avec champ injecté supplémentaire ("pirate":"oui").
	Sav->Entrees.Add(Cle("succes", "s1"), Signer("{\"nom\":\"s1\",\"titre\":\"OK\",\"description\":\"D\",\"pirate\":\"oui\"}"));
	// 5. Plus de 512 parties : toutes se retrouvent, aucune n'est cachée sans le dire (comme sur le web).
	for (int i = 0; i < 560; ++i) {
		const std::string Nom = "p_" + std::to_string(i);
		Sav->Entrees.Add(Cle("partie", Nom), Signer("{\"nom\":\"" + Nom + "\",\"date\":\"2026\",\"version\":1,\"etat\":{\"niveau\":1,\"nom\":\"ok\"}}"));
	}
	HumalisFaux::EmplacementSauvegarde = Sav;

	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);

	// 6. Vérifie entier & bornes min/max sur valider_partie_chargee.
	const hm::Valeur SchemaStrict(hm::Fiche{
		{"g", hm::Valeur("fiche")},
		{"c", hm::Valeur(hm::Fiche{
			{"vie", hm::Valeur(hm::Fiche{{"g", hm::Valeur("nombre")}, {"e", hm::Valeur(true)}, {"min", hm::Valeur(0)}, {"max", hm::Valeur(10)}})}
		})}
	});
	bool FlottantRefuse = false;
	try {
		hm::valider_partie_chargee(hm::Valeur(hm::Fiche{{"vie", hm::Valeur(1.5)}}), SchemaStrict);
	} catch (const hm::Erreur&) {
		FlottantRefuse = true;
	}
	bool HorsBornesRefuse = false;
	try {
		hm::valider_partie_chargee(hm::Valeur(hm::Fiche{{"vie", hm::Valeur(99)}}), SchemaStrict);
	} catch (const hm::Erreur&) {
		HorsBornesRefuse = true;
	}

	// 7. Refus de sauvegarder > 4 Mio ou > 64 niveaux dans hm::enregistrer_partie.
	bool TropGrosRefuse = false;
	try {
		hm::enregistrer_partie(hm::Valeur(hm::Fiche{{"gros", hm::Valeur(std::string(5 * 1024 * 1024, 'a'))}}), hm::Valeur("gros"), hm::Valeur(1));
	} catch (const hm::Erreur&) {
		TropGrosRefuse = true;
	}
	hm::Valeur Profond(1);
	for (int i = 0; i < 70; ++i) Profond = hm::Valeur(hm::Fiche{{"k", Profond}});
	bool TropProfondRefuse = false;
	try {
		hm::enregistrer_partie(Profond, hm::Valeur("profond"), hm::Valeur(1));
	} catch (const hm::Erreur&) {
		TropProfondRefuse = true;
	}
	// 8. Essai négatif : grand état légitime (~200 Kio).
	bool GrandOk = true;
	try {
		hm::Liste Items;
		for (int i = 0; i < 4000; ++i) Items.emplace_back("objet_été_[1]_" + std::to_string(i));
		hm::enregistrer_partie(hm::Valeur(hm::Fiche{{"niveau", hm::Valeur(3)}, {"nom", hm::Valeur("scène [1] été")}, {"sacs", hm::Valeur(Items)}}), hm::Valeur("grand [été]"), hm::Valeur(2));
	} catch (const hm::Erreur&) {
		GrandOk = false;
	}

	std::cout << "FLOTTANT_REFUSE=" << (FlottantRefuse ? 1 : 0) << "\n";
	std::cout << "HORS_BORNES_REFUSE=" << (HorsBornesRefuse ? 1 : 0) << "\n";
	std::cout << "GROS_REFUSE=" << (TropGrosRefuse ? 1 : 0) << "\n";
	std::cout << "PROFOND_REFUSE=" << (TropProfondRefuse ? 1 : 0) << "\n";
	std::cout << "GRAND_OK=" << (GrandOk ? 1 : 0) << "\n";
	for (const auto& L : HumalisFaux::Journaux) std::cout << L << "\n";

	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(code, pilote, { nom: 'sav_parties' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toContain('TYPE_INVALIDE_REFUSE');
    expect(r.stdout).not.toContain('TYPE_INVALIDE_ACCEPTE');
    expect(r.stdout).toContain('LISTE_INVALIDE_REFUSE');
    expect(r.stdout).not.toContain('LISTE_INVALIDE_ACCEPTE');
    expect(r.stdout).toContain('ANCIENNE=7|scène [1] été');
    expect(r.stdout).not.toContain('pirate');
    expect(r.stdout).toContain('COUNT=564');
    expect(r.stdout).toContain('FLOTTANT_REFUSE=1');
    expect(r.stdout).toContain('HORS_BORNES_REFUSE=1');
    expect(r.stdout).toContain('GROS_REFUSE=1');
    expect(r.stdout).toContain('PROFOND_REFUSE=1');
    expect(r.stdout).toContain('GRAND_OK=1');
  }, 120_000);
});
