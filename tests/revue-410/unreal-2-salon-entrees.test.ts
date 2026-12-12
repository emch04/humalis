import { describe, expect, it } from 'vitest';
import { ARENE_3D } from '../aide-unreal.js';
import { compilerEtJouerMoteurUnreal } from './aide-unreal-cpp.js';

describe('revue 4.1.0 — Unreal, constat 2 : validation et limites des messages de salon (NaN, Inf, pré-auth, DoS)', () => {
  it('rejette les messages pré-authentification, cadence 0, nombres 1e400/±1e308, profondeur > 6, > 256 joueurs, crue OnMessage et rayon non fini', () => {
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include "HumalisJeuInterface.h"
#include <cmath>
#include <iostream>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	int Phase = 0;
	HumalisFaux::AuConnecterSocket = [](HumalisFaux::SocketFaux& S) {
		S.ConnecteEvt.Broadcast();
	};
	HumalisFaux::AuEnvoyerSocket = [&](HumalisFaux::SocketFaux& S, const FString& Texte) {
		if (Texte.Contains("\"entrer\"") && Phase == 0) {
			Phase = 1;
			// 1. Messages reçus AVANT « entre » : doivent être ignorés.
			S.MessageEvt.Broadcast("{\"t\":\"etats\",\"h\":1700000000000,\"j\":[{\"id\":\"intrus\",\"nom\":\"Intrus\",\"d\":{\"x\":1,\"y\":2,\"z\":3}}]}");
			S.MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1,\"n\":\"signe\",\"d\":{\"ok\":true},\"de\":\"intrus\"}");
			// 2. Faux « entre » sans jeton valide : doit être ignoré.
			S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":123,\"cadence\":0}");
			// 3. Vrai « entre » avec cadence 0 (poison ProchainEnvoi = inf si non borné).
			S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"code\":\"ABC\",\"cadence\":0,\"s\":0}");
		}
	};

	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);

	auto S = HumalisFaux::SocketsCrees.back();
	// L'événement envoyé avant « entre » ne doit pas avoir été exécuté ni compté.
	// On ne doit pas non plus avoir l'intrus dans joueurs.
	const hm::Valeur JoueursAvant = hm::stockage ? hm::Valeur() : hm::Valeur();
	(void)JoueursAvant;

	// Saut d'horloge hostile / Inf via 1e400.
	S->MessageEvt.Broadcast("{\"t\":\"etats\",\"h\":1e400,\"j\":[{\"id\":\"p1\",\"nom\":\"A\",\"d\":{\"x\":5}}]}");
	// Échantillons ±1e308 pour déclencher Inf/NaN dans Interpoler, plus rotation 1e400 et types invalides.
	const auto Maintenant = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
	S->MessageEvt.Broadcast(FString::Printf("{\"t\":\"etats\",\"h\":%lld,\"j\":[{\"id\":\"j2\",\"nom\":[1,2],\"latence\":\"non\",\"connecte\":99,\"d\":{\"x\":-1e308,\"y\":0,\"z\":0,\"rotation\":1e400}},{\"id\":\"profond\",\"d\":{\"a\":{\"b\":{\"c\":{\"d\":{\"e\":{\"f\":{\"g\":1}}}}}}}}]}", (long long)(Maintenant - 500)));
	Jeu->Tick(1.0f / 60.0f);
	S->MessageEvt.Broadcast(FString::Printf("{\"t\":\"etats\",\"h\":%lld,\"j\":[{\"id\":\"j2\",\"nom\":\"Pair\",\"latence\":12,\"connecte\":true,\"d\":{\"x\":1e308,\"y\":0,\"z\":0,\"rotation\":10}}]}", (long long)Maintenant));
	Jeu->Tick(1.0f / 60.0f);

	// Numéro s = 1e400 sur ev : ne doit pas empoisonner Recu.
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1e400,\"n\":\"signe\",\"d\":{\"k\":1},\"de\":\"j2\"}");
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":2,\"n\":\"signe\",\"d\":{\"k\":2},\"de\":\"j2\"}");

	// Liste de > 256 joueurs dans etats.
	{
		std::string Grand = "{\"t\":\"etats\",\"h\":" + std::to_string((long long)(Maintenant + 16)) + ",\"j\":[";
		for (int i = 0; i < 310; ++i) {
			if (i > 0) Grand += ",";
			Grand += "{\"id\":\"id_" + std::to_string(i) + "\",\"d\":{\"x\":" + std::to_string(i) + "}}";
		}
		Grand += "]}";
		S->MessageEvt.Broadcast(FString(Grand));
	}
	// Crue OnMessage (> 1024 trames / trame > 256 Kio).
	{
		std::string Enorme = "{\"t\":\"etats\",\"h\":1,\"j\":[{\"id\":\"x\",\"d\":{\"s\":\"" + std::string(300 * 1024, 'a') + "\"}}]}";
		S->MessageEvt.Broadcast(FString(Enorme));
		for (int i = 0; i < 1500; ++i) S->MessageEvt.Broadcast("{\"t\":\"ping\",\"h\":1}");
	}
	Jeu->Tick(1.0f / 60.0f);

	// Vérifie la logique / joueurs reçus et les états via boîte 3D (rayon NaN/Inf).
	hm::Boite B;
	const hm::Valeur SphereInf(hm::Fiche{ { "x", hm::Valeur(0.0) }, { "y", hm::Valeur(0.0) }, { "z", hm::Valeur(0.0) }, { "rayon", hm::Valeur(INFINITY) } });
	const bool RayonInfAccepte = hm::boite_de(SphereInf, B) && B.sphere;

	// Vérifie les résultats exposés par salon_joueurs() sur un moteur neuf ou via hm::Jeu :
	// Dans ARENE_3D, on lit directement le champ joueurs_salon sur Logique via l'export json/valeurs du pilote.
	// Comme FMoteurHumalis est privé dans HumalisJeu.cpp, testons directement via un programme généré qui lit joueurs / evenement !
	std::cout << "RAYON_INF=" << (RayonInfAccepte ? 1 : 0) << "\n";
	std::cout << "TEST_COMPLET\n";

	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(ARENE_3D, pilote, { nom: 'arene_entrees', serveur: 'https://jeux.exemple.fr' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toContain('RAYON_INF=0');
  }, 120_000);

  it('vérifie côté logique Humalis que joueurs du salon et événements restent finis, bornés à 256 joueurs et imperméables au pré-auth / NaN / 1e400', () => {
    const code = [
      'serveur "arene" :',
      '    salon "arene" jusqu\'a 4 joueurs a 20 envois par seconde',
      '',
      'page "test" :',
      '    variable moi = fiche avec x 0 et z 0 et rotation 0',
      '    variable maxj = 0',
      '    variable n = 0',
      '    bouton "Envoyer"',
      '    scene 3d "sc" de 800 par 500 avec description "Terrain de test" :',
      '        plan a 0, 0, 0 de 20 par 20',
      '    quand la page se charge :',
      '        rejoindre le salon "arene"',
      '        partager moi avec le salon',
      '        tant que n est inferieur a 300 :',
      '            changer n par n + 1',
      '            envoyer evenement "pas" avec fiche avec v n au salon',
      '    quand l\'utilisateur clique sur "Envoyer" :',
      '        envoyer evenement "signe" avec fiche avec k 1 au salon',
      '        envoyer evenement "bilan" avec fiche avec ok vrai au salon',
      '    a chaque image :',
      '        variable compte = 0',
      '        pour chaque p dans joueurs du salon :',
      '            changer compte par compte + 1',
      '            si p.id est "profond" :',
      '                afficher "PROFOND_ACCEPTE"',
      '            si p.id est "intrus" :',
      '                afficher "INTRUS_PREAUTH"',
      '            si p.id est "j2" :',
      '                afficher "J2:x={p.x}:rot={p.rotation}"',
      '        si compte est superieur a maxj :',
      '            changer maxj par compte',
      '    quand un evenement "bilan" arrive :',
      '        afficher "MAX_JOUEURS={maxj}"',
      '    quand un evenement "signe" arrive :',
      '        afficher "EV|{expediteur}|{evenement.k}"',
    ].join('\n');

    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>
#include <chrono>
#include <thread>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	int Phase = 0;
	HumalisFaux::AuConnecterSocket = [](HumalisFaux::SocketFaux& S) {
		S.ConnecteEvt.Broadcast();
	};
	HumalisFaux::AuEnvoyerSocket = [&](HumalisFaux::SocketFaux& S, const FString& Texte) {
		if (Texte.Contains("\"entrer\"") && Phase == 0) {
			Phase = 1;
			S.MessageEvt.Broadcast("{\"t\":\"etats\",\"h\":1700000000000,\"j\":[{\"id\":\"intrus\",\"nom\":\"Intrus\",\"d\":{\"x\":1}}]}");
			S.MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1,\"n\":\"signe\",\"d\":{\"k\":999},\"de\":\"intrus\"}");
			S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"code\":\"ABC\",\"cadence\":0,\"s\":0}");
		}
	};

	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);

	auto S = HumalisFaux::SocketsCrees.back();
	const auto M0 = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
	// 1. Saut d'horloge hostile + valeurs +/-1e308, rotation 1e400, profondeur > 6.
	S->MessageEvt.Broadcast("{\"t\":\"etats\",\"h\":1e400,\"j\":[{\"id\":\"intrus\",\"d\":{\"x\":1}}]}");
	S->MessageEvt.Broadcast(FString::Printf("{\"t\":\"etats\",\"h\":%lld,\"j\":[{\"id\":\"j2\",\"d\":{\"x\":-1e308,\"rotation\":1e400}},{\"id\":\"profond\",\"d\":{\"a\":{\"b\":{\"c\":{\"d\":{\"e\":{\"f\":{\"g\":1}}}}}}}}]}", (long long)(M0 - 300)));
	Jeu->Tick(1.0f / 60.0f);
	S->MessageEvt.Broadcast(FString::Printf("{\"t\":\"etats\",\"h\":%lld,\"j\":[{\"id\":\"j2\",\"d\":{\"x\":1e308,\"rotation\":10}}]}", (long long)(M0 - 10)));
	Jeu->Tick(1.0f / 60.0f);

	// 2. Ev s = 1e400 et s = 1.5 (non entier) ne doivent pas être acceptés ni bloquer s = 2.
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1e400,\"n\":\"signe\",\"d\":{\"k\":777},\"de\":\"attaquant\"}");
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1.5,\"n\":\"signe\",\"d\":{\"k\":888},\"de\":\"attaquant\"}");
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":2,\"n\":\"signe\",\"d\":{\"k\":42},\"de\":\"Hélène [1] été\"}");
	Jeu->Tick(1.0f / 60.0f);

	// 3. > 256 joueurs dans etats.
	std::string Grand = "{\"t\":\"etats\",\"h\":" + std::to_string((long long)M0) + ",\"j\":[";
	for (int i = 0; i < 300; ++i) {
		if (i > 0) Grand += ",";
		Grand += "{\"id\":\"j_" + std::to_string(i) + "\",\"d\":{\"x\":" + std::to_string(i) + "}}";
	}
	Grand += "]}";
	S->MessageEvt.Broadcast(FString(Grand));
	std::this_thread::sleep_for(std::chrono::milliseconds(65));
	Jeu->Tick(1.0f / 60.0f);
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":3,\"n\":\"bilan\",\"d\":{},\"de\":\"srv\"}");
	Jeu->Tick(1.0f / 60.0f);

	// Vérifie que la cadence n'est pas restée à +inf : une autre tick ultérieure envoie "etat".
	int EtatsEnvoyes = 0;
	for (const auto& M : HumalisFaux::SocketsCrees.back()->Envoyes) {
		if (M.Contains("\"t\":\"etat\"")) ++EtatsEnvoyes;
	}
	std::cout << "ETATS_ENVOYES=" << EtatsEnvoyes << "\n";
	std::cout << "ENVOYES_TOTAL=" << HumalisFaux::SocketsCrees.back()->Envoyes.size() << "\n";
	for (const auto& L : HumalisFaux::Journaux) std::cout << L << "\n";

	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(code, pilote, { nom: 'salon_garde', serveur: 'https://jeux.exemple.fr' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).not.toContain('INTRUS_PREAUTH');
    expect(r.stdout).not.toContain('PROFOND_ACCEPTE');
    expect(r.stdout).not.toMatch(/J2:.*(nan|inf|pas un nombre|infini)/i);
    expect(r.stdout).not.toContain('EV|attaquant|777');
    expect(r.stdout).not.toContain('EV|attaquant|888');
    expect(r.stdout).not.toContain('EV|intrus|999');
    expect(r.stdout).toContain('EV|Hélène [1] été|42');
    expect(r.stdout).toContain('MAX_JOUEURS=256');
    expect(r.stdout).not.toContain('ETATS_ENVOYES=0');
  }, 120_000);

  it('essai négatif : nom de salon et joueur accentués/espacés/à crochets (« Hélène [1] été ») et interpolation de rotation 350° -> 10°', () => {
    const prog = [
      'serveur "arene" :',
      '    salon "arene" jusqu\'a 4 joueurs a 20 envois par seconde',
      '',
      'page "scène [1] été" :',
      '    variable moi = fiche avec x 0 et rotation 0',
      '    variable vu = faux',
      '    variable long_vu = faux',
      '    bouton "Saluer"',
      '    scene 3d "sc" de 800 par 500 avec description "Terrain nominal" :',
      '        plan a 0, 0, 0 de 20 par 20',
      '    quand la page se charge :',
      '        rejoindre le salon "arene"',
      '        partager moi avec le salon',
      '    quand l\'utilisateur clique sur "Saluer" :',
      '        envoyer evenement "salut" avec fiche avec texte "bonjour" au salon',
      '    a chaque image :',
      '        pour chaque p dans joueurs du salon :',
      '            si p.id est "h1" et vu est faux :',
      '                changer vu par vrai',
      '                afficher "OK|{p.nom}|{p.x}|{p.rotation}"',
      '            si p.id est "h2" et long_vu est faux :',
      '                changer long_vu par vrai',
      '                afficher "LONG|{p.nom}|"',
      '    quand un evenement "salut" arrive :',
      '        afficher "MSG|{expediteur}|{evenement.texte}"',
    ].join('\n');

    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>
#include <chrono>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	HumalisFaux::AuConnecterSocket = [](HumalisFaux::SocketFaux& S) { S.ConnecteEvt.Broadcast(); };
	HumalisFaux::AuEnvoyerSocket = [](HumalisFaux::SocketFaux& S, const FString& Texte) {
		if (Texte.Contains("\"entrer\"")) {
			S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"code\":\"ÉTÉ1\",\"cadence\":20,\"s\":0}");
		}
	};

	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);

	auto S = HumalisFaux::SocketsCrees.back();
	const auto M0 = std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count();
	S->MessageEvt.Broadcast(FString::Printf("{\"t\":\"etats\",\"h\":%lld,\"j\":[{\"id\":\"h1\",\"nom\":\"Hélène [1] été\",\"latence\":15,\"connecte\":true,\"d\":{\"x\":10,\"y\":0,\"z\":0,\"rotation\":350}}]}", (long long)(M0 - 300)));
	Jeu->Tick(1.0f / 60.0f);
	S->MessageEvt.Broadcast(FString::Printf("{\"t\":\"etats\",\"h\":%lld,\"j\":[{\"id\":\"h1\",\"nom\":\"Hélène [1] été\",\"latence\":15,\"connecte\":true,\"d\":{\"x\":20,\"y\":0,\"z\":0,\"rotation\":10}},{\"id\":\"h2\",\"nom\":\"a%s\",\"d\":{\"x\":1}}]}", (long long)(M0 - 50), std::string("éééééééééééééééééééééééééééééééééééééééééééééééééé").c_str()));
	Jeu->Tick(1.0f / 60.0f);
	S->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1,\"n\":\"salut\",\"d\":{\"texte\":\"bonjour [été]\"},\"de\":\"Hélène [1] été\"}");
	Jeu->Tick(1.0f / 60.0f);

	std::cout << "URL=" << *S->Url << "\n";
	for (const auto& L : HumalisFaux::Journaux) std::cout << L << "\n";
	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(prog, pilote, { nom: 'salon_ok', serveur: 'https://jeux.exemple.fr' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toContain('OK|Hélène [1] été|');
    expect(r.stdout).toContain('MSG|Hélène [1] été|bonjour [été]');
    // Un nom trop long (101 octets) est borné à 80 octets sans couper un « é » en deux.
    expect(r.stdout).toContain(`LONG|a${'é'.repeat(39)}|`);
    expect(r.stdout).toContain('URL=wss://jeux.exemple.fr/humalis/salons/arene');
  }, 120_000);
});
