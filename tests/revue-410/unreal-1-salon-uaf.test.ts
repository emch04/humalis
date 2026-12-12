import { describe, expect, it } from 'vitest';
import { ARENE_3D } from '../aide-unreal.js';
import { compilerEtJouerMoteurUnreal } from './aide-unreal-cpp.js';

describe('revue 4.1.0 — Unreal, constat 1 : Use-After-Free des rappels WebSocket lors d’un changement de niveau ou d’une fermeture', () => {
  it('un rappel WebSocket tardif (OnMessage / OnConnectionError / OnConnected) après EndPlay et destruction de AHumalisJeu provoque un crash mémoire sans garde', () => {
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	HumalisFaux::AuEnvoyerSocket = [](HumalisFaux::SocketFaux& S, const FString& Texte) {
		if (Texte.Contains("\"entrer\"")) {
			S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"code\":\"ABC\",\"cadence\":20,\"s\":0}");
		}
	};
	HumalisFaux::AuConnecterSocket = [](HumalisFaux::SocketFaux& S) {
		S.ConnecteEvt.Broadcast();
	};

	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);

	// Garde une référence sur la socket comme le module WebSockets d'Unreal pendant un changement de niveau.
	TSharedPtr<HumalisFaux::SocketFaux> Socket = HumalisFaux::SocketsCrees.back();
	Jeu->EndPlay(EEndPlayReason::LevelTransition);
	delete Jeu;

	// Le module WebSockets livre un message ou une erreur sur la socket déjà fermée.
	Socket->MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1,\"n\":\"signe\",\"d\":{},\"de\":\"j2\"}");
	Socket->ErreurEvt.Broadcast("fermeture tardive");
	Socket->ConnecteEvt.Broadcast();

	std::cout << "UAF_EVITE\n";
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(ARENE_3D, pilote, { nom: 'arene_uaf', serveur: 'https://jeux.exemple.fr' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|UndefinedBehaviorSanitizer/);
    expect(r.stdout).toContain('UAF_EVITE');
  }, 120_000);

  it('une destruction de AHumalisJeu ou une expiration pendant la boucle d’attente de salon_entrer reste sûre sous ASan', () => {
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	int Ticks = 0;
	HumalisFaux::AuTickCore = [&]() {
		++Ticks;
		if (Ticks == 2 && Jeu) {
			Jeu->EndPlay(EEndPlayReason::LevelTransition);
			delete Jeu;
			Jeu = nullptr;
		}
	};
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);
	if (Jeu) {
		Jeu->EndPlay(EEndPlayReason::Quit);
		delete Jeu;
	}
	if (!HumalisFaux::SocketsCrees.empty()) {
		auto S = HumalisFaux::SocketsCrees.back();
		S->ConnecteEvt.Broadcast();
		S->MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"cadence\":20}");
		S->ErreurEvt.Broadcast("retard");
	}
	std::cout << "ATTENTE_SURE\n";
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(ARENE_3D, pilote, { nom: 'arene_attente', serveur: 'https://jeux.exemple.fr' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|UndefinedBehaviorSanitizer/);
    expect(r.stdout).toContain('ATTENTE_SURE');
  }, 120_000);

  it('essai négatif : un salon normal fonctionne du début à la fin sans fuite ni erreur ASan/UBSan', () => {
    const pilote = String.raw`
#include "HumalisJeu.h"
#include "HumalisSauvegarde.h"
#include <iostream>

int main() {
	HumalisFaux::CreerSauvegardeFaux = []() -> USaveGame* { return NewObject<UHumalisSauvegarde>(); };
	HumalisFaux::AuConnecterSocket = [](HumalisFaux::SocketFaux& S) {
		S.ConnecteEvt.Broadcast();
	};
	HumalisFaux::AuEnvoyerSocket = [](HumalisFaux::SocketFaux& S, const FString& Texte) {
		if (Texte.Contains("\"entrer\"")) {
			S.MessageEvt.Broadcast("{\"t\":\"entre\",\"jeton\":\"j1\",\"code\":\"SALON1\",\"cadence\":20,\"s\":0}");
			S.MessageEvt.Broadcast("{\"t\":\"ev\",\"s\":1,\"n\":\"signe\",\"d\":{\"x\":1},\"de\":\"Alice\"}");
		}
	};
	AHumalisJeu* Jeu = new AHumalisJeu();
	Jeu->Monde = &HumalisFaux::MondeDefaut;
	Jeu->BeginPlay();
	Jeu->Tick(1.0f / 60.0f);
	Jeu->Tick(1.0f / 60.0f);
	Jeu->EndPlay(EEndPlayReason::Quit);
	delete Jeu;
	std::cout << "NOMINAL_OK\n";
	return 0;
}
`;
    const r = compilerEtJouerMoteurUnreal(ARENE_3D, pilote, { nom: 'arene_ok', serveur: 'https://jeux.exemple.fr' });
    expect(r.signal, r.stderr).toBeNull();
    expect(r.code, r.stderr).toBe(0);
    expect(r.stderr).not.toMatch(/AddressSanitizer|UndefinedBehaviorSanitizer/);
    expect(r.stdout).toContain('NOMINAL_OK');
  }, 120_000);
});
