import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { origineWebSocketUnreal } from '../../src/cibles/unreal/jeu-projet.js';
import { ARENE_3D } from '../aide-unreal.js';

// Zone 8, étapes U6 et U7 : le module C++ d'un jeu interactif. Le projet produit (module, cibles, mode de jeu, Enhanced
// Input, pas fixe, script d'import des modèles et des sons), le profil sans C++ d'une scène sans interaction, puis la
// logique produite compilée et jouée sans Unreal, contre un moteur factice qui implémente hm::Jeu (le compilateur C++ de
// la machine, avec les avertissements en erreurs) : c'est le même code que celui qu'Unreal compile dans le module.

const EXEMPLES = new URL('../../exemples/jeux/', import.meta.url).pathname;
const lire = (chemin: string) => readFileSync(join(EXEMPLES, chemin), 'utf8');
const compilateur = process.env.CXX || 'c++';
const compilateurC = process.env.CC || 'cc';
const avecCpp = spawnSync(compilateur, ['--version'], { encoding: 'utf8' }).status === 0;
const dossierEssais = mkdtempSync(join(tmpdir(), 'humalis-unreal-jeux-'));
const propre = (s: string) => s.split('\n').filter((l) => !/xcrun_db|couldn't create cache file/.test(l)).join('\n');

const projet = (source: string, nom = 'jeu') => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetUnreal(r.application!, { nom, source: `${nom}.humalis` });
};

/** Un moteur factice : les touches tenues à chaque pas, rien d'autre (ni physique, ni sons). */
const MOTEUR_FACTICE = String.raw`#include "HumalisLogique.h"
#include <iostream>
#include <set>

struct Factice final : hm::Jeu {
	std::set<std::string> tenues;
	int sons = 0, sequences = 0, pas = 0;
	bool touche(const std::string& n) override { return tenues.count(n) > 0; }
	bool bouton(const std::string&, int) override { return false; }
	double axe(const std::string&, int) override { return 0; }
	double souris(const std::string&) override { return 0; }
	bool scene_touchee() override { return false; }
	hm::Valeur point() override { return hm::Valeur(); }
	hm::Valeur doigts() override { return hm::Valeur(hm::Liste{}); }
	bool objet_touche(const hm::Valeur&) override { return false; }
	hm::Valeur mesures() override { return hm::Valeur(hm::Fiche{}); }
	void jouer_son(const std::string&, const hm::Valeur&) override { sons++; }
	void jouer_son_3d(const std::string&, const hm::Valeur&, const hm::Valeur&) override { sons++; }
	void jouer_musique(const std::string&, bool, const hm::Valeur&) override { sons++; }
	void arreter_musique() override {}
	void vibrer(const hm::Valeur&, int) override {}
	void tourner_camera(const hm::Valeur&) override {}
	void jouer_sequence(const std::string&) override { sequences++; }
	void avancer_physique() override { pas++; }
	hm::Valeur relire(const hm::Valeur& f, const std::vector<std::string>&) override { return f; }
	hm::Valeur relire_liste(const hm::Valeur& l, const std::vector<std::string>&) override { return l; }
	void pousser(const hm::Valeur&, const hm::Valeur&, const hm::Valeur&, const hm::Valeur&) override {}
	void appliquer_force(const hm::Valeur&, const hm::Valeur&, const hm::Valeur&, const hm::Valeur&) override {}
	void conduire(const hm::Valeur&, const hm::Valeur&, const hm::Valeur&, const hm::Valeur&) override {}
	void deplacer_personnage(const hm::Valeur&, const hm::Valeur&, const hm::Valeur&, const hm::Valeur&) override {}
	double vitesse_de(const hm::Valeur&) override { return 0; }
	hm::Valeur rayon(const hm::Valeur&, const hm::Valeur&, const hm::Valeur&, const hm::Valeur&, const hm::Valeur&) override { return hm::Valeur(hm::Fiche{{"touche", hm::Valeur(false)}, {"distance", hm::Valeur(5.0)}}); }
	int contact(const hm::Valeur&, const hm::Valeur&) override { return -1; }
	double hauteur_terrain(const std::string&, const hm::Valeur&, const hm::Valeur&) override { return 0; }
	hm::Valeur champ(const std::string&) override { return hm::Valeur(""); }
	void remplir_champ(const std::string&, const hm::Valeur&) override {}
	hm::Valeur lire_memoire(const std::string&, const hm::Valeur& d) override { return d; }
	void garder_memoire(const std::string&, const hm::Valeur&) override {}
	std::string texte_mesures() override { return ""; }
	void salon_entrer(const std::string&, const std::string&, const hm::Valeur&) override {}
	void salon_quitter() override {}
	void salon_partager(const hm::Valeur&) override {}
	void salon_envoyer(const std::string&, const hm::Valeur&) override {}
	hm::Valeur salon_joueurs() override { return hm::Valeur(hm::Liste{}); }
	bool salon_connecte() override { return false; }
	std::string salon_code() override { return ""; }
	hm::Valeur salon_evenement() override { return hm::Valeur(hm::Fiche{}); }
	std::string salon_expediteur() override { return ""; }
};

int main(int argc, char** argv) {
	Factice jeu;
	HumalisLogique logique(jeu);
	const int images = argc > 1 ? std::atoi(argv[1]) : 60;
	try {
		logique.etat_de_depart();
		logique.calculer();
		logique.au_chargement();
		logique.calculer();
		for (int i = 0; i < images; i++) {
			jeu.tenues.clear();
			if (i % 2 == 0) jeu.tenues.insert("haut");
			if (i % 3 == 0) jeu.tenues.insert("droite");
			logique.a_chaque_image();
			logique.calculer();
			hm::Liste formes = logique.formes();
			hm::Liste ui = logique.interface_humalis();
			if (i == images - 1) std::cout << "formes " << formes.size() << " interface " << ui.size() << " pas " << jeu.pas << " gravite " << hm::en_texte(logique.gravite()) << "\n";
		}
	} catch (const hm::Erreur& e) {
		std::cerr << "Erreur, ligne " << e.ligne << " : " << e.raison << "\n";
		return 1;
	}
	return 0;
}
`;


const objets: string[] = [];

beforeAll(() => {
  if (!avecCpp) return;
  // Le moteur d'exécution et les maths exactes : compilés une fois, les avertissements en erreurs.
  const { fichiers } = projet(lire('escalier/escalier.humalis'), 'escalier');
  const dossier = join(dossierEssais, 'base');
  for (const [chemin, contenu] of fichiers) {
    if (!chemin.startsWith('Source/Escalier/')) continue;
    const ici = join(dossier, chemin.replace('Source/Escalier/', ''));
    mkdirSync(dirname(ici), { recursive: true });
    writeFileSync(ici, contenu);
  }
  const c = spawnSync(compilateur, ['-std=c++20', '-O1', '-ffp-contract=off', '-Wall', '-Wextra', '-Werror', '-c', 'HumalisExecution.cpp', '-o', 'execution.o'], { cwd: dossier, encoding: 'utf8' });
  expect(propre(c.stderr)).toBe('');
  objets.push(join(dossier, 'execution.o'));
  for (const [chemin] of fichiers) {
    if (!chemin.startsWith('Source/Escalier/Maths/') || !chemin.endsWith('.c')) continue;
    const nom = chemin.split('/').pop()!;
    const o = join(dossier, `${nom}.o`);
    const m = spawnSync(compilateurC, ['-std=c11', '-O1', '-ffp-contract=off', '-c', join('Maths', nom), '-o', o], { cwd: dossier, encoding: 'utf8' });
    expect(m.status, propre(m.stderr)).toBe(0);
    objets.push(o);
  }
}, 240_000);

/** La logique d'un jeu, compilée avec le moteur factice et jouée `images` fois. */
function jouerSansUnreal(source: string, nom: string, images = 120) {
  const { fichiers, diagnostics } = projet(source, nom);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const dossier = mkdtempSync(join(dossierEssais, `${nom}-`));
  const module = [...fichiers.keys()].find((k) => k.endsWith('.Build.cs'))!.split('/')[1]!;
  for (const fichier of ['HumalisValeur.h', 'HumalisJeuInterface.h', 'HumalisLogique.h', 'HumalisLogique.cpp']) writeFileSync(join(dossier, fichier), fichiers.get(`Source/${module}/${fichier}`)!);
  writeFileSync(join(dossier, 'factice.cpp'), MOTEUR_FACTICE);
  const c = spawnSync(compilateur, ['-std=c++20', '-O1', '-ffp-contract=off', '-Wall', '-Wextra', '-Werror', '-Wno-unused-parameter', '-Wshadow', '-o', 'jeu', 'HumalisLogique.cpp', 'factice.cpp', ...objets], { cwd: dossier, encoding: 'utf8' });
  expect(propre(c.stderr)).toBe('');
  expect(c.status).toBe(0);
  const j = spawnSync(join(dossier, 'jeu'), [String(images)], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
  return { code: j.status, sortie: j.stdout, erreur: j.stderr, fichiers };
}

describe('cible Unreal (U6) : le projet d\'un jeu interactif', () => {
  it('l\'escalier : un module C++, ses cibles, le mode de jeu Humalis, Enhanced Input et le pas fixe de 60 images par seconde', () => {
    const { fichiers, diagnostics } = projet(lire('escalier/escalier.humalis'), 'escalier');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.map((d) => d.message).filter((m) => /U6|a chaque image/.test(m))).toEqual([]);
    const uproject = JSON.parse(fichiers.get('Escalier.uproject')!);
    expect(uproject.Modules).toEqual([{ Name: 'Escalier', Type: 'Runtime', LoadingPhase: 'Default' }]);
    expect(uproject.Plugins.map((p: { Name: string }) => p.Name)).toContain('EnhancedInput');
    expect(uproject.Plugins.map((p: { Name: string }) => p.Name)).not.toContain('ChaosVehiclesPlugin');
    for (const f of ['Source/Escalier.Target.cs', 'Source/EscalierEditor.Target.cs', 'Source/Escalier/Escalier.Build.cs', 'Source/Escalier/Escalier.cpp', 'Source/Escalier/HumalisJeu.cpp', 'Source/Escalier/HumalisJeu.h', 'Source/Escalier/HumalisLogique.cpp', 'Source/Escalier/HumalisModeDeJeu.cpp', 'Source/Escalier/HumalisInterface.cpp', 'Source/Escalier/HumalisSauvegarde.h', 'Source/Escalier/HumalisValeur.h', 'Source/Escalier/HumalisExecution.cpp', 'Scripts/construire_jeu.py', 'Scripts/donnees_jeu.json', 'jouer.sh']) {
      expect(fichiers.has(f), f).toBe(true);
    }
    expect(fichiers.has('Source/Escalier/HumalisVehicule.cpp')).toBe(false);
    const engine = fichiers.get('Config/DefaultEngine.ini')!;
    expect(engine).toContain('GlobalDefaultGameMode=/Script/Escalier.HumalisModeDeJeu');
    expect(engine).toContain('bUseFixedFrameRate=True');
    expect(engine).toContain('FixedFrameRate=60.000000');
    expect(engine).toContain('DefaultPlayerInputClass=/Script/EnhancedInput.EnhancedPlayerInput');
    const build = fichiers.get('Source/Escalier/Escalier.Build.cs')!;
    expect(build).toContain('bEnableExceptions = true;');
    expect(build).toContain('"EnhancedInput"');
    expect(build).not.toContain('"ChaosVehicles"');
    expect(fichiers.get('construire.sh')!).toContain('Build.sh" EscalierEditor "$PLATEFORME" Development');
    expect(fichiers.get('construire.sh')!).toContain('construire_jeu.py');
    expect(fichiers.get('Config/DefaultGame.ini')!).toContain('+DirectoriesToAlwaysCook=(Path="/Game/Modeles")');
    // Le niveau ne reçoit que ce qui est écrit en toutes lettres au premier niveau (le sol, le palier, le mur, la caméra de départ) :
    // les marches (une répétition), le personnage et la balle (qui bougent) sont placés par le jeu.
    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!);
    expect(donnees.formes.map((f: { genre: string }) => f.genre)).toEqual(['plan', 'cube', 'cube']);
    const logique = fichiers.get('Source/Escalier/HumalisLogique.cpp')!;
    expect(logique).toContain('void HumalisLogique::a_chaque_image()');
    expect(logique).toContain('jeu_.avancer_physique()');
    expect(logique).toContain('jeu_.deplacer_personnage(');
    expect(logique).toMatch(/jeu_\.rayon\(/);
    expect(logique).toContain('{"sans_traverser", hm::Valeur(true)}');
    // Aucun chemin de la machine, aucune interpolation d'un texte Humalis dans le code du moteur.
    for (const [chemin, contenu] of fichiers) if (/\.(cpp|h|cs|py|ini|sh)$/.test(chemin)) expect(contenu, chemin).not.toMatch(/\/Volumes\/|\/Users\//);
  });

  it('le garage : les véhicules du greffon ChaosVehiclesPlugin, le son placé, le modèle placé par le jeu', () => {
    const { fichiers } = projet(lire('garage/garage.humalis'), 'garage');
    expect(JSON.parse(fichiers.get('Garage.uproject')!).Plugins.map((p: { Name: string }) => p.Name)).toContain('ChaosVehiclesPlugin');
    expect(fichiers.get('Source/Garage/Garage.Build.cs')!).toContain('"ChaosVehicles"');
    expect(fichiers.get('Source/Garage/HumalisVehicule.h')!).toContain('class UHumalisMouvement : public UChaosWheeledVehicleMovementComponent');
    expect(fichiers.get('Source/Garage/HumalisVehicule.cpp')!).toContain('p.Vehicle.DisableConstraintSuspension');
    expect(fichiers.get('Source/Garage/HumalisReglages.h')!).toContain('#define HUMALIS_RAYON_ROUES 35.0');
    const jeu = JSON.parse(fichiers.get('Scripts/donnees_jeu.json')!);
    expect(jeu.modeles).toContain('Medias/modeles/voiture.glb');
    expect(jeu.sons).toEqual(['Medias/sons/choc.wav']);
    const logique = fichiers.get('Source/Garage/HumalisLogique.cpp')!;
    expect(logique).toContain('jeu_.conduire(');
    expect(logique).toContain('jeu_.jouer_son_3d("/Game/Sons/choc.choc"');
  });

  it('les manettes 2 à 4 : un joueur local par manette lue, sans écran partagé', () => {
    const source = [
      'page "duel" :',
      '    variable gauche = fiche avec x -2 et y 0,5 et z 0',
      '    variable droite = fiche avec x 2 et y 0,5 et z 0',
      '    titre "Duel"',
      '    scene 3d "duel" de 800 par 500 avec description "Deux cubes, un par manette" :',
      '        cube a gauche.x, gauche.y, gauche.z de 1 par 1 par 1',
      '        cube a droite.x, droite.y, droite.z de 1 par 1 par 1',
      '    a chaque image :',
      '        changer gauche.x par gauche.x + axe horizontal de la manette * ecart',
      '        changer droite.x par droite.x + axe horizontal de la manette 2 * ecart',
      '        si le bouton "a" de la manette 3 est enfonce :',
      '            faire vibrer la manette 3 pendant 0,2 seconde',
      '',
    ].join('\n');
    const { fichiers, diagnostics } = projet(source, 'duel');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fichiers.get('Source/Duel/HumalisLogique.h')!).toContain('static constexpr int manettes = 3;');
    const logique = fichiers.get('Source/Duel/HumalisLogique.cpp')!;
    expect(logique).toContain('jeu_.axe("horizontal", 2)');
    expect(logique).toContain('jeu_.bouton("a", 3)');
    expect(logique).toContain('jeu_.vibrer(hm::Valeur(0.2), 3)');
    const moteur = fichiers.get('Source/Duel/HumalisJeu.cpp')!;
    expect(moteur).toContain('UGameplayStatics::CreatePlayer(ActeurJeu, i, true)');
    expect(moteur).toContain('SetForceDisableSplitscreen(true)');
    // Un jeu qui ne lit que la première manette n'a qu'un joueur.
    expect(projet(lire('garage/garage.humalis'), 'garage').fichiers.get('Source/Garage/HumalisLogique.h')!).toContain('static constexpr int manettes = 1;');
  });

  it('les animations des modèles placés par le jeu, le ciel, le brouillard et l\'eau qui changent pendant la partie', () => {
    const source = [
      'page "soir" :',
      '    variable heure = 16',
      '    variable fin_brume = 150',
      '    variable niveau_eau = 0,2',
      '    variable voiture = fiche avec x 0 et y 0 et z 0',
      '    titre "Le soir tombe"',
      '    scene 3d "soir" de 800 par 500 avec description "Le soleil se couche sur un lac, une voiture roule" :',
      '        camera a 0, 4, 12 regardant 0, 0, 0',
      '        ciel avec heure heure et nuages 0,3',
      '        brouillard entre 20 et fin_brume metres avec couleur "#c9d9e8"',
      '        eau a 0, niveau_eau, -10 de 20 par 10 avec couleur "#2f6f73"',
      '        modele "voiture.glb" a voiture.x, voiture.y, voiture.z avec animation "rouler"',
      '        modele "voiture.glb" a 4, 0, 0',
      '    a chaque image :',
      '        changer heure par heure + ecart',
      '        changer fin_brume par fin_brume - ecart',
      '        changer niveau_eau par niveau_eau + ecart / 100',
      '',
    ].join('\n');
    const { fichiers, diagnostics } = projet(source, 'soir');
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(diagnostics.map((d) => d.message).filter((m) => /posé une fois|animation|pas encore suivi/.test(m))).toEqual([]);
    const logique = fichiers.get('Source/Soir/HumalisLogique.cpp')!;
    // Le ciel, le brouillard et l'eau sont posés par le script d'éditeur, et suivis par le jeu (« fixe » : posés dans le niveau).
    expect(logique).toMatch(/\{"forme", hm::Valeur\("ciel"\)\}, \{"heure", v_heure\}, \{"nuages", hm::Valeur\(0\.3\)\}, \{"fixe", hm::Valeur\(true\)\}/);
    expect(logique).toMatch(/\{"forme", hm::Valeur\("brouillard"\)\}, \{"debut", hm::Valeur\(20\.0\)\}, \{"fin", v_fin_brume\}/);
    expect(logique).toMatch(/\{"forme", hm::Valeur\("eau"\)\}[^\n]*\{"y", v_niveau_eau\}/);
    // Le modèle animé est placé par le jeu, avec son animation ; l'autre, immobile et sans animation, reste dans le niveau.
    expect(logique).toMatch(/\{"forme", hm::Valeur\("modele"\)\}, \{"modele", hm::Valeur\("\/Game\/Modeles\/voiture"\)\}[^\n]*\{"animation", hm::Valeur\("rouler"\)\}/);
    const donnees = JSON.parse(fichiers.get('Scripts/donnees_scene.json')!);
    expect(donnees.formes.filter((f: { genre: string }) => f.genre === 'modele')).toHaveLength(1);
    const moteur = fichiers.get('Source/Soir/HumalisJeu.cpp')!;
    expect(moteur).toContain('Peau->PlayAnimation(Choisie, Boucle)');
    expect(moteur).toContain('C->SetFogDensity(');
  });

  it('une scène sans interaction reste sans C++ (profil « mise en scène et vidéo »)', () => {
    const { fichiers } = projet(lire('vitrine/vitrine.humalis'), 'vitrine');
    expect([...fichiers.keys()].some((k) => k.startsWith('Source/'))).toBe(false);
    expect(JSON.parse(fichiers.get('Vitrine.uproject')!).Modules).toEqual([]);
    expect(fichiers.get('Config/DefaultEngine.ini')!).not.toContain('HumalisModeDeJeu');
    expect(fichiers.has('jouer.sh')).toBe(false);
  });

  it('les salons du multijoueur : le client WebSocket vers le serveur Humalis, les événements du salon, --serveur', () => {
    const r = compiler(ARENE_3D);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetUnreal(r.application!, { nom: 'arene', source: 'arene.humalis', serveur: 'https://jeux.exemple.fr' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const logique = fichiers.get('Source/Arene/HumalisLogique.cpp')!;
    expect(logique).toContain('jeu_.salon_entrer("arene", "ouvert", hm::Valeur())');
    expect(logique).toContain('jeu_.salon_envoyer("bonjour", hm::Valeur(hm::Fiche{{"texte", hm::Valeur("Unreal")}}))');
    expect(logique).toContain('jeu_.salon_partager(v_moi)');
    expect(logique).toContain('hm::parcourir(jeu_.salon_joueurs())');
    expect(logique).toContain('void HumalisLogique::evenement_salon(const std::string& nom) {');
    expect(logique).toContain('if (nom == "signe") {');
    expect(logique).toContain('hm::Valeur(jeu_.salon_expediteur())');
    expect(fichiers.get('Source/Arene/HumalisLogique.h')!).toContain('static constexpr bool a_des_salons = true;');
    const reglages = fichiers.get('Source/Arene/HumalisReglages.h')!;
    expect(reglages).toContain('#define HUMALIS_SALONS 1');
    expect(reglages).toContain('#define HUMALIS_SERVEUR "https://jeux.exemple.fr"');
    expect(fichiers.get('Source/Arene/Arene.Build.cs')!).toContain('"WebSockets"');
    const moteur = fichiers.get('Source/Arene/HumalisJeu.cpp')!;
    expect(moteur).toContain('FWebSocketsModule::Get().CreateWebSocket(AdresseSalon(*NomSalon), FString())');
    expect(moteur).toContain('"/humalis/salons/"');
    // Un jeu sans salon n'emporte pas le module WebSockets.
    expect(projet(lire('escalier/escalier.humalis'), 'escalier').fichiers.get('Source/Escalier/Escalier.Build.cs')!).not.toContain('WebSockets');
  });

  it('U9 : l\'origine WebSocket à autoriser sur le serveur est rappelée (la règle du serveur ne change pas), --serveur est vérifié', () => {
    // Le client WebSocket d'Unreal (libwebsockets) envoie « Origin: http://<hôte> », sans le port, même vers wss://.
    expect(origineWebSocketUnreal('https://jeux.exemple.fr')).toBe('http://jeux.exemple.fr');
    expect(origineWebSocketUnreal('http://127.0.0.1:3000/')).toBe('http://127.0.0.1');
    expect(origineWebSocketUnreal()).toBe('http://localhost');
    const r = compiler(ARENE_3D);
    const lisezmoi = genererProjetUnreal(r.application!, { nom: 'arene', source: 'arene.humalis', serveur: 'https://jeux.exemple.fr:8443' }).fichiers.get('LISEZMOI.md')!;
    expect(lisezmoi).toContain('HUMALIS_WEBSOCKET_ORIGINES=http://jeux.exemple.fr');
    // Par la commande : une adresse mal formée est refusée avant tout ; une bonne adresse fait rappeler l'origine.
    const dossier = mkdtempSync(join(dossierEssais, 'serveur-'));
    writeFileSync(join(dossier, 'arene.humalis'), ARENE_3D);
    const cli = new URL('../../src/cli.ts', import.meta.url).pathname;
    const lancer = (serveur: string, sortie: string) => spawnSync('npx', ['tsx', cli, 'compile', join(dossier, 'arene.humalis'), '--cible', 'unreal', '--sortie', join(dossier, sortie), '--sans-importer', '--serveur', serveur], { encoding: 'utf8', timeout: 120_000 });
    for (const [i, mauvais] of ['javascript:alert(1)', 'jeux.exemple.fr', 'http://', 'http://a b'].entries()) {
      const m = lancer(mauvais, `mauvais-${i}`);
      expect(m.status, mauvais).toBe(2);
      expect(m.stderr).toContain('--serveur');
    }
    const bon = lancer('https://jeux.exemple.fr', 'bon');
    expect(bon.status, bon.stderr).toBe(0);
    expect(bon.stderr).toContain('HUMALIS_WEBSOCKET_ORIGINES');
    expect(bon.stderr).toContain('http://jeux.exemple.fr');
  }, 240_000);
});

describe('cible Unreal (U6) : la logique d\'un jeu, compilée et jouée sans Unreal', () => {
  for (const [exemple, nom] of [['escalier/escalier.humalis', 'escalier'], ['garage/garage.humalis', 'garage'], ['interface/interface.humalis', 'interface']] as const) {
    it.skipIf(!avecCpp)(`${exemple} : le C++ produit compile sans avertissement et joue 120 images`, () => {
      const r = jouerSansUnreal(lire(exemple), nom);
      expect(r.erreur).toBe('');
      expect(r.code).toBe(0);
      expect(r.sortie).toMatch(/^formes \d+ interface \d+ pas \d+ gravite [\d.]+\n$/);
    }, 120_000);
  }

  it.skipIf(!avecCpp)('l\'escalier : le pas de la physique est fait à chaque image, la gravité de la scène est 9,81', () => {
    const r = jouerSansUnreal(lire('escalier/escalier.humalis'), 'escalier', 30);
    expect(r.sortie).toContain('pas 30');
    expect(r.sortie).toContain('gravite 9.81');
  }, 120_000);
});

