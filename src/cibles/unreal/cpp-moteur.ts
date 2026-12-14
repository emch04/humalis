/**
 * Le moteur du jeu dans Unreal Engine 5.9 (cible Unreal) : le module C++ d'un jeu interactif, produit
 * seulement quand le programme est interactif (cpp-jeu.ts, `estJeuInteractif`). Une scène et sa vidéo restent sans C++.
 *
 * Le module contient :
 * - `AHumalisModeDeJeu` : le mode de jeu par défaut du projet ; il pose le jeu au début de la partie, sans pion ;
 * - `AHumalisJeu` : l'acteur qui fait tourner la logique (HumalisLogique, cpp-jeu.ts) 60 fois par seconde, au pas fixe,
 *   avant la physique ; il accorde à chaque pas les formes de la scène avec des acteurs d'Unreal (maillages du moteur,
 *   modèles importés par Interchange, lumières, caméra cinéma du niveau), la physique Chaos (corps rigides, matières,
 *   véhicules du greffon ChaosVehiclesPlugin, personnages ACharacter, rayons, caméra qui ne traverse pas les murs), les
 *   entrées (Enhanced Input : clavier, manette, souris), les sons (2d, 3d avec atténuation et murs qui étouffent), les
 *   séquences (ULevelSequencePlayer) et l'interface (UMG) ;
 * - `UHumalisSauvegarde` : les parties, les succès et les variables mémorisées, dans une sauvegarde d'Unreal (USaveGame).
 *
 * Repère : la logique parle en mètres, y vers le haut (comme le moteur de Humalis et Godot) ; le moteur convertit à la
 * frontière, (x, y, z) ↦ (-z, x, y) × 100 cm (repere.ts), et les rotations par la même base.
 *
 * Tout texte venant du programme passe par des valeurs (hm::Valeur), jamais par du code produit : aucun nom ni texte
 * Humalis n'est interpolé dans le C++ (seuls le nom du module, des nombres et des identifiants vérifiés le sont).
 */
import { COULEURS_NOMMEES } from '../../parser/styleHumalis.js';
import { chaineCpp, nombreCpp } from './cpp-logique.js';

/** Ce que le moteur d'un projet demande au générateur : son nom, et ce que le jeu emploie. */
export interface ReglagesMoteurUnreal {
  /** Le nom du module (celui du projet, un identifiant ASCII). */
  module: string;
  physique: boolean;
  vehicules: boolean;
  /** Le rayon des roues de Chaos, en mètres (réglé à la compilation, comme une classe de roue). */
  rayonRoues: number;
  /** Les dessins écrits à la main pour Unreal : le nom du dessin et la classe C++ de son fichier. */
  natifs: { nom: string; classe: string; fichier: string }[];
  /** Les salons du multijoueur, et l'adresse du serveur Humalis qui les sert (--serveur). */
  salons?: boolean;
  serveur?: string;
}

/** Le nom d'une classe C++ jointe : le nom du fichier, s'il est un identifiant sûr. */
export function classeNative(fichier: string): string | undefined {
  const base = (fichier.split('/').pop() ?? fichier).replace(/\.cpp$/i, '');
  return /^[A-Z][A-Za-z0-9]*$/.test(base) ? base : undefined;
}

/** Exige un identifiant Unreal ASCII sûr pour le nom du module ou du projet. */
export function verifierNomModuleUnreal(nom: string): string {
  if (!/^[A-Za-z][A-Za-z0-9]*$/.test(nom)) throw new Error(`Nom de module Unreal invalide : « ${nom} ».`);
  return nom;
}

// ─── Le module : règles de construction, cibles, point d'entrée ─────────────────────

export function fichierBuildCs(r: ReglagesMoteurUnreal): string {
  verifierNomModuleUnreal(r.module);
  const dependances = ['Core', 'CoreUObject', 'Engine', 'InputCore', 'EnhancedInput', 'UMG', 'Slate', 'SlateCore', 'LevelSequence', 'MovieScene', 'PhysicsCore', 'AssetRegistry', 'AudioMixer', 'CinematicCamera'];
  if (r.vehicules) dependances.push('ChaosVehicles');
  if (r.salons) dependances.push('WebSockets');
  return `// Produit par Humalis : les règles de construction du module du jeu (UnrealBuildTool).
using UnrealBuildTool;

public class ${r.module} : ModuleRules
{
	public ${r.module}(ReadOnlyTargetRules Target) : base(Target)
	{
		// La logique Humalis est du C++20 standard (HumalisValeur.h) : ses erreurs sont des exceptions, rattrapées dans le
		// module ; ses fichiers ne passent pas par l'en-tête précompilé d'Unreal ni par les fichiers d'unité.
		PCHUsage = PCHUsageMode.NoPCHs;
		bUseUnity = false;
		bEnableExceptions = true;
		CppCompileWarningSettings.ShadowVariableWarningLevel = WarningLevel.Warning;
		CppCompileWarningSettings.UnsafeTypeCastWarningLevel = WarningLevel.Off;
		PublicDependencyModuleNames.AddRange(new string[] { ${dependances.map((d) => `"${d}"`).join(', ')} });
	}
}
`;
}

export function fichierTargetCs(module: string, editeur: boolean): string {
  verifierNomModuleUnreal(module);
  const nom = editeur ? `${module}EditorTarget` : `${module}Target`;
  return `// Produit par Humalis : la cible ${editeur ? 'de l\'éditeur' : 'du jeu'} (UnrealBuildTool).
using UnrealBuildTool;

public class ${nom} : TargetRules
{
	public ${nom}(TargetInfo Target) : base(Target)
	{
		Type = TargetType.${editeur ? 'Editor' : 'Game'};
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("${module}");
	}
}
`;
}

export function fichierModuleCpp(module: string): string {
  verifierNomModuleUnreal(module);
  return `// Produit par Humalis : le module principal du jeu.
#include "Modules/ModuleManager.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, ${module}, "${module}");
`;
}

/** Les réglages du jeu vus par le C++ : ce qu'il emploie (véhicules), le rayon des roues, les classes jointes. */
export function fichierReglagesH(r: ReglagesMoteurUnreal): string {
  const natifs = r.natifs.filter((n) => classeNative(`${n.fichier}.cpp`) && /^[A-Z][A-Za-z0-9]*$/.test(n.classe));
  return [
    '// Produit par Humalis : ce que le jeu emploie, vu par le moteur du jeu (HumalisJeu.cpp).',
    '#pragma once',
    '',
    `#define HUMALIS_PHYSIQUE ${r.physique ? 1 : 0}`,
    `#define HUMALIS_VEHICULES ${r.vehicules ? 1 : 0}`,
    `/** Le rayon des roues des véhicules, en centimètres. */`,
    `#define HUMALIS_RAYON_ROUES ${nombreCpp(r.rayonRoues * 100)}`,
    `#define HUMALIS_NATIFS ${natifs.length > 0 ? 1 : 0}`,
    `#define HUMALIS_SALONS ${r.salons ? 1 : 0}`,
    `/** Le serveur Humalis des salons (--serveur à la compilation). */`,
    `#define HUMALIS_SERVEUR ${chaineCpp(r.serveur ?? 'http://localhost:3000')}`,
    '',
    ...natifs.map((n) => `#include "Natif/${n.fichier}.h"`),
    '',
    'class AActor;',
    'class UWorld;',
    '',
    '/** Le dessin écrit à la main pour Unreal dont le nom est donné : sa classe C++, ou nullptr. */',
    'inline UClass* HumalisClasseNative(const FString& Nom)',
    '{',
    ...natifs.map((n) => `\tif (Nom == TEXT(${chaineCpp(n.nom)})) return ${n.classe}::StaticClass();`),
    '\t(void)Nom;',
    '\treturn nullptr;',
    '}',
    '',
  ].join('\n');
}

// ─── La sauvegarde ──────────────────────────────────────────────────────────────────

export const SAUVEGARDE_H = String.raw`// Produit par Humalis : les parties, les succès et les variables mémorisées du jeu, dans une sauvegarde d'Unreal.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/SaveGame.h"
#include "HumalisSauvegarde.generated.h"

UCLASS()
class UHumalisSauvegarde : public USaveGame
{
	GENERATED_BODY()

public:
	/** Chaque entrée : sa clé (« partie:… », « succes:… », « memoire:… ») et son texte (le même format qu'ailleurs). */
	UPROPERTY()
	TMap<FString, FString> Entrees;
};
`;

export const SAUVEGARDE_CPP = String.raw`// Produit par Humalis : la sauvegarde du jeu (voir HumalisSauvegarde.h).
#include "HumalisSauvegarde.h"
`;

// ─── Le mode de jeu ──────────────────────────────────────────────────────────────────

export const MODE_DE_JEU_H = String.raw`// Produit par Humalis : le mode de jeu par défaut du projet. Il pose le jeu Humalis au début de la partie, sans pion
// (le jeu tient lui-même la caméra et les entrées).
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "HumalisModeDeJeu.generated.h"

UCLASS()
class AHumalisModeDeJeu : public AGameModeBase
{
	GENERATED_BODY()

public:
	AHumalisModeDeJeu();
	virtual void StartPlay() override;
};
`;

export const MODE_DE_JEU_CPP = String.raw`// Produit par Humalis : le mode de jeu par défaut (voir HumalisModeDeJeu.h).
#include "HumalisModeDeJeu.h"
#include "HumalisJeu.h"
#include "Engine/World.h"

AHumalisModeDeJeu::AHumalisModeDeJeu()
{
	DefaultPawnClass = nullptr;
}

void AHumalisModeDeJeu::StartPlay()
{
	Super::StartPlay();
	if (UWorld* Monde = GetWorld())
	{
		FActorSpawnParameters Parametres;
		Parametres.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		Monde->SpawnActor<AHumalisJeu>(AHumalisJeu::StaticClass(), FTransform::Identity, Parametres);
	}
}
`;

// ─── Les véhicules ──────────────────────────────────────────────────────────────

export const VEHICULE_H = String.raw`// Produit par Humalis : un véhicule à roues sur Chaos (greffon ChaosVehiclesPlugin), sans squelette : la caisse est
// une boîte simulée, ses roues des rayons de suspension placés autour d'elle.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "ChaosVehicleWheel.h"
#include "ChaosWheeledVehicleMovementComponent.h"
#include "HumalisVehicule.generated.h"

class UBoxComponent;
class UChaosWheeledVehicleMovementComponent;

/** Une roue qui tourne (les premières, à l'avant) : elle braque de 30° au plus, comme dans le moteur de Humalis. */
UCLASS()
class UHumalisRoueAvant : public UChaosVehicleWheel
{
	GENERATED_BODY()
public:
	UHumalisRoueAvant();
};

/** Une roue qui ne tourne pas. */
UCLASS()
class UHumalisRoueArriere : public UChaosVehicleWheel
{
	GENERATED_BODY()
public:
	UHumalisRoueArriere();
};

/** Le mouvement du véhicule : celui de Chaos, avec la raideur des ressorts de ce véhicule (selon sa masse). */
UCLASS()
class UHumalisMouvement : public UChaosWheeledVehicleMovementComponent
{
	GENERATED_BODY()
public:
	/** La raideur de chaque ressort, en N/cm (l'unité de Chaos). */
	float Raideur = 266.5f;
protected:
	virtual void SetupVehicle(TUniquePtr<Chaos::FSimpleWheeledVehicle>& PVehicle) override;
};

UCLASS()
class AHumalisVehicule : public APawn
{
	GENERATED_BODY()

public:
	AHumalisVehicule();

	/** Avant d'apparaître : la caisse (en cm), la masse (kg), les roues (2 à 8), le frottement et le rebond. */
	void Regler(const FVector& DemiCaisse, float Masse, int32 Roues, float Frottement, float Rebond);

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Humalis")
	TObjectPtr<UBoxComponent> Caisse;

	UPROPERTY(VisibleAnywhere, BlueprintReadOnly, Category = "Humalis")
	TObjectPtr<UHumalisMouvement> Mouvement;
};
`;

export const VEHICULE_CPP = String.raw`// Produit par Humalis : le véhicule à roues sur Chaos (voir HumalisVehicule.h). Réglé comme le véhicule de Jolt du
// moteur de Humalis : 500 N·m de 1 000 à 6 000 tours par minute, cinq rapports et une marche arrière, un différentiel de
// 3,42, une suspension de 1,5 Hz amortie à moitié, 1 500 N·m de frein par roue.
#include "HumalisVehicule.h"
#include "HumalisReglages.h"
#include "ChaosWheeledVehicleMovementComponent.h"
#include "Components/BoxComponent.h"
#include "HAL/IConsoleManager.h"
#include "PhysicalMaterials/PhysicalMaterial.h"

/** La pulsation du ressort de la suspension de Jolt (1,5 Hz), et l'enfoncement au repos qu'elle donne (en cm). */
static double HumalisPulsation() { return 2.0 * UE_DOUBLE_PI * 1.5; }
static double HumalisCourseSuspension() { return 9.81 / (HumalisPulsation() * HumalisPulsation()) * 100.0; }

static void HumalisReglerRoue(UChaosVehicleWheel* Roue, bool Avant)
{
	Roue->WheelRadius = HUMALIS_RAYON_ROUES;
	Roue->WheelWidth = 20.0f;
	Roue->WheelMass = 20.0f;
	Roue->bAffectedBySteering = Avant;
	Roue->MaxSteerAngle = Avant ? 30.0f : 0.0f;
	Roue->bAffectedByBrake = true;
	Roue->bAffectedByHandbrake = !Avant;
	Roue->bAffectedByEngine = true;
	Roue->MaxBrakeTorque = 1500.0f;
	Roue->MaxHandBrakeTorque = 3000.0f;
	// La suspension de Jolt : un ressort de 1,5 Hz amorti à moitié. Au repos, il s'enfonce de g / ω² = 11,04 cm : c'est
	// sa course vers le bas (la roue au repos est alors à sa place) ; 10 cm restent pour s'enfoncer davantage.
	Roue->SuspensionMaxRaise = 10.0f;
	Roue->SuspensionMaxDrop = float(HumalisCourseSuspension());
	Roue->SpringPreload = 0.0f;
	Roue->SuspensionDampingRatio = 0.5f;
	Roue->SweepShape = ESweepShape::Raycast;
	// L'adhérence du pneu : celle du sol, sans le double de Chaos par défaut (le pneu de Jolt culmine à 1,2 fois le
	// frottement du sol).
	Roue->FrictionForceMultiplier = 1.2f;
}

UHumalisRoueAvant::UHumalisRoueAvant() { HumalisReglerRoue(this, true); }
UHumalisRoueArriere::UHumalisRoueArriere() { HumalisReglerRoue(this, false); }

AHumalisVehicule::AHumalisVehicule()
{
	// Sans squelette, la suspension « par contrainte » de Chaos n'existe pas : celle par forces (ressort et amortisseur
	// sur chaque roue, comme le véhicule de Jolt) la remplace.
	if (IConsoleVariable* Suspension = IConsoleManager::Get().FindConsoleVariable(TEXT("p.Vehicle.DisableConstraintSuspension")))
	{
		Suspension->Set(1, ECVF_SetByCode);
	}
	Caisse = CreateDefaultSubobject<UBoxComponent>(TEXT("Caisse"));
	Caisse->SetCollisionProfileName(TEXT("PhysicsActor"));
	Caisse->SetSimulatePhysics(true);
	Caisse->SetLinearDamping(0.05f);
	Caisse->SetAngularDamping(0.05f);
	RootComponent = Caisse;
	Mouvement = CreateDefaultSubobject<UHumalisMouvement>(TEXT("Mouvement"));
	Mouvement->SetRequiresControllerForInputs(false);
	// Le frein freine, et la marche arrière ne vient que d'une accélération négative (comme le moteur de Humalis).
	Mouvement->bReverseAsBrake = false;
	Mouvement->EngineSetup.MaxTorque = 500.0f;
	Mouvement->EngineSetup.MaxRPM = 6000.0f;
	Mouvement->EngineSetup.EngineIdleRPM = 1000.0f;
	FRichCurve* Couple = Mouvement->EngineSetup.TorqueCurve.GetRichCurve();
	Couple->Reset();
	Couple->AddKey(0.0f, 400.0f);
	Couple->AddKey(3960.0f, 500.0f);
	Couple->AddKey(6000.0f, 400.0f);
	Mouvement->TransmissionSetup.bUseAutomaticGears = true;
	Mouvement->TransmissionSetup.bUseAutoReverse = false;
	Mouvement->TransmissionSetup.FinalRatio = 3.42f;
	Mouvement->TransmissionSetup.ForwardGearRatios = { 2.66f, 1.78f, 1.3f, 1.0f, 0.74f };
	Mouvement->TransmissionSetup.ReverseGearRatios = { 2.9f };
	Mouvement->DifferentialSetup.DifferentialType = EVehicleDifferential::AllWheelDrive;
}

void AHumalisVehicule::Regler(const FVector& DemiCaisse, float Masse, int32 Roues, float Frottement, float Rebond)
{
	Caisse->SetBoxExtent(DemiCaisse);
	Caisse->SetMassOverrideInKg(NAME_None, Masse, true);
	// Le centre de masse abaissé (80 % de la demi-hauteur de la caisse), comme le véhicule du moteur de Humalis.
	Caisse->SetCenterOfMass(FVector(0.0, 0.0, -DemiCaisse.Z * 0.8));
	UPhysicalMaterial* Matiere = NewObject<UPhysicalMaterial>(this);
	Matiere->Friction = Frottement;
	Matiere->Restitution = Rebond;
	Caisse->SetPhysMaterialOverride(Matiere);
	Mouvement->Mass = Masse;
	const int32 N = FMath::Clamp(Roues, 2, 8);
	const int32 Essieux = N / 2;
	const double R = HUMALIS_RAYON_ROUES;
	const double LongueurUtile = DemiCaisse.X * 2.0 - R * 2.6;
	Mouvement->WheelSetups.Reset();
	for (int32 i = 0; i < Essieux; ++i)
	{
		// L'avant du véhicule est +X : le premier essieu devant, le dernier derrière.
		const double X = Essieux == 1 ? 0.0 : (DemiCaisse.X - R * 1.3) - (double(i) * LongueurUtile) / double(Essieux - 1);
		for (const double Cote : { 1.0, -1.0 })
		{
			FChaosWheelSetup Roue;
			Roue.WheelClass = i == 0 ? UHumalisRoueAvant::StaticClass() : UHumalisRoueArriere::StaticClass();
			// Chaos demande un nom d'os à chaque roue ; sans squelette, il n'en lit que le nom (la place est AdditionalOffset).
			Roue.BoneName = FName(*FString::Printf(TEXT("Roue%d"), Mouvement->WheelSetups.Num()));
			// Le centre de la roue au repos : au ras du bas de la caisse, vers l'extérieur.
			Roue.AdditionalOffset = FVector(X, Cote * (DemiCaisse.Y - 10.0), -DemiCaisse.Z);
			Mouvement->WheelSetups.Add(Roue);
		}
	}
	// Les composants sont déjà enregistrés (l'acteur naît avant d'être réglé) : la caisse et le véhicule sont recréés.
	// La raideur de chaque ressort : sa part de la masse (un quart pour quatre roues), à 1,5 Hz (en N/cm, l'unité de Chaos).
	Mouvement->Raideur = float(Masse / double(Mouvement->WheelSetups.Num()) * HumalisPulsation() * HumalisPulsation() / 100.0);
	Caisse->RecreatePhysicsState();
	Mouvement->RecreatePhysicsState();
}

void UHumalisMouvement::SetupVehicle(TUniquePtr<Chaos::FSimpleWheeledVehicle>& PVehicle)
{
	// Chaos lit la suspension sur l'objet par défaut de chaque classe de roue : la raideur de ce véhicule y est posée le
	// temps de le construire, puis rendue.
	TArray<TPair<UChaosVehicleWheel*, float>> Rendre;
	for (const FChaosWheelSetup& Roue : WheelSetups)
	{
		if (!Roue.WheelClass) continue;
		UChaosVehicleWheel* ParDefaut = Roue.WheelClass->GetDefaultObject<UChaosVehicleWheel>();
		Rendre.Emplace(ParDefaut, ParDefaut->SpringRate);
		ParDefaut->SpringRate = Raideur;
	}
	Super::SetupVehicle(PVehicle);
	for (const TPair<UChaosVehicleWheel*, float>& R : Rendre) R.Key->SpringRate = R.Value;
}
`;

// ─── L'interface (UMG) ──────────────────────────────────────────────────────────────

export const INTERFACE_H = String.raw`// Produit par Humalis : l'interface d'un jeu (la page autour de la scène, et « par-dessus la scene »), en UMG.
// Chaque élément est une fiche rendue par la logique à chaque pas ; l'interface garde ses widgets d'un pas à l'autre
// (par leur clé) et ne change que ce qui a changé.
#pragma once

#include "CoreMinimal.h"
#include "Blueprint/UserWidget.h"
#include "HumalisInterface.generated.h"

class UCanvasPanel;
class UVerticalBox;
class UWidget;
class AHumalisJeu;

/** Ce qu'un bouton dit au jeu quand on clique dessus (un objet par bouton : les clics d'UMG n'ont pas de paramètre). */
UCLASS()
class UHumalisClic : public UObject
{
	GENERATED_BODY()
public:
	FString Id;
	TWeakObjectPtr<AHumalisJeu> Jeu;
	UFUNCTION()
	void Clique();
};

/** Ce qu'un champ dit au jeu quand son texte change. */
UCLASS()
class UHumalisSaisie : public UObject
{
	GENERATED_BODY()
public:
	FString Id;
	TWeakObjectPtr<AHumalisJeu> Jeu;
	UFUNCTION()
	void Change(const FText& Texte);
};

/** Un élément de l'interface : sa fiche (son genre, son texte), son widget, et ce qui le relie au jeu. */
USTRUCT()
struct FHumalisElement
{
	GENERATED_BODY()
	UPROPERTY()
	TObjectPtr<UWidget> Widget;
	UPROPERTY()
	TObjectPtr<UObject> Lien;
	FString Genre;
	FString Place;
	FString Texte;
	double Valeur = -1.0;
	double Maximum = -1.0;
	bool Desactive = false;
	int32 Rang = 0;
};

UCLASS()
class UHumalisInterface : public UUserWidget
{
	GENERATED_BODY()

public:
	/** Construit la toile et ses neuf places (haut-gauche … bas-droite, et la page en haut à gauche). */
	void Preparer(AHumalisJeu* LeJeu);
	/** Un élément à ce pas (appelé dans l'ordre) ; Terminer retire ceux qui ne sont plus là. */
	void Commencer();
	void Element(const FString& Cle, const FString& Place, const FString& Genre, const FString& Texte, double Valeur, double Maximum, bool Desactive, const FString& Id, const FString& Indice, int32 Taille);
	void Terminer();

protected:
	virtual TSharedRef<SWidget> RebuildWidget() override;

private:
	UPROPERTY()
	TObjectPtr<UCanvasPanel> Toile;
	UPROPERTY()
	TMap<FString, TObjectPtr<UVerticalBox>> Places;
	UPROPERTY()
	TMap<FString, FHumalisElement> Elements;
	TSet<FString> Vus;
	TWeakObjectPtr<AHumalisJeu> Jeu;
	int32 Rang = 0;
	bool bReordonner = false;
};
`;

export const INTERFACE_CPP = String.raw`// Produit par Humalis : l'interface d'un jeu en UMG (voir HumalisInterface.h).
#include "HumalisInterface.h"
#include "HumalisJeu.h"
#include "Blueprint/WidgetTree.h"
#include "Components/Button.h"
#include "Components/CanvasPanel.h"
#include "Components/CanvasPanelSlot.h"
#include "Components/EditableTextBox.h"
#include "Components/ProgressBar.h"
#include "Components/TextBlock.h"
#include "Components/VerticalBox.h"
#include "Components/VerticalBoxSlot.h"
#include "Styling/CoreStyle.h"

void UHumalisClic::Clique()
{
	if (Jeu.IsValid()) Jeu->Cliquer(Id);
}

void UHumalisSaisie::Change(const FText& Texte)
{
	if (Jeu.IsValid()) Jeu->ChampChange(Id, Texte.ToString());
}

TSharedRef<SWidget> UHumalisInterface::RebuildWidget()
{
	if (WidgetTree && !WidgetTree->RootWidget)
	{
		Toile = WidgetTree->ConstructWidget<UCanvasPanel>(UCanvasPanel::StaticClass(), TEXT("Toile"));
		WidgetTree->RootWidget = Toile;
		// Les places de l'écran, dans la zone sûre : un ancrage et un alignement chacune (la page, en haut à gauche).
		struct FPlace { const TCHAR* Nom; float X; float Y; };
		const FPlace Liste[] = {
			{ TEXT("page"), 0.0f, 0.0f }, { TEXT("haut-gauche"), 0.0f, 0.0f }, { TEXT("haut"), 0.5f, 0.0f }, { TEXT("haut-droite"), 1.0f, 0.0f },
			{ TEXT("gauche"), 0.0f, 0.5f }, { TEXT("centre"), 0.5f, 0.5f }, { TEXT("droite"), 1.0f, 0.5f },
			{ TEXT("bas-gauche"), 0.0f, 1.0f }, { TEXT("bas"), 0.5f, 1.0f }, { TEXT("bas-droite"), 1.0f, 1.0f },
		};
		for (const FPlace& P : Liste)
		{
			UVerticalBox* Boite = WidgetTree->ConstructWidget<UVerticalBox>(UVerticalBox::StaticClass());
			UCanvasPanelSlot* Emplacement = Toile->AddChildToCanvas(Boite);
			Emplacement->SetAnchors(FAnchors(P.X, P.Y));
			Emplacement->SetAlignment(FVector2D(P.X, P.Y));
			Emplacement->SetAutoSize(true);
			const float Marge = 24.0f;
			Emplacement->SetPosition(FVector2D(P.X == 0.0f ? Marge : P.X == 1.0f ? -Marge : 0.0f, P.Y == 0.0f ? Marge : P.Y == 1.0f ? -Marge : 0.0f));
			Places.Add(P.Nom, Boite);
		}
	}
	return Super::RebuildWidget();
}

void UHumalisInterface::Preparer(AHumalisJeu* LeJeu)
{
	Jeu = LeJeu;
}

void UHumalisInterface::Commencer()
{
	Vus.Reset();
	Rang = 0;
	bReordonner = false;
}

static FSlateFontInfo HumalisPolice(int32 Taille)
{
	FSlateFontInfo Police = FCoreStyle::GetDefaultFontStyle("Regular", Taille);
	return Police;
}

void UHumalisInterface::Element(const FString& Cle, const FString& Place, const FString& Genre, const FString& Texte, double Valeur, double Maximum, bool Desactive, const FString& Id, const FString& Indice, int32 Taille)
{
	if (!WidgetTree || !Toile) return;
	Vus.Add(Cle);
	const int32 Ici = Rang++;
	FHumalisElement* E = Elements.Find(Cle);
	if (E && (E->Genre != Genre || E->Place != Place))
	{
		if (E->Widget) E->Widget->RemoveFromParent();
		Elements.Remove(Cle);
		E = nullptr;
	}
	if (!E)
	{
		FHumalisElement Nouveau;
		Nouveau.Genre = Genre;
		Nouveau.Place = Place;
		if (Genre == TEXT("bouton"))
		{
			UButton* Bouton = WidgetTree->ConstructWidget<UButton>(UButton::StaticClass());
			UTextBlock* Libelle = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
			if (!Bouton || !Libelle) return;
			Libelle->SetFont(HumalisPolice(Taille));
			Bouton->AddChild(Libelle);
			UHumalisClic* Clic = NewObject<UHumalisClic>(this);
			Clic->Id = Id;
			Clic->Jeu = Jeu;
			Bouton->OnClicked.AddDynamic(Clic, &UHumalisClic::Clique);
			Bouton->SetToolTipText(FText::FromString(Texte));
			Nouveau.Widget = Bouton;
			Nouveau.Lien = Clic;
		}
		else if (Genre == TEXT("champ"))
		{
			UEditableTextBox* Champ = WidgetTree->ConstructWidget<UEditableTextBox>(UEditableTextBox::StaticClass());
			if (!Champ) return;
			Champ->SetHintText(FText::FromString(Indice.IsEmpty() ? Texte : Indice));
			UHumalisSaisie* Saisie = NewObject<UHumalisSaisie>(this);
			Saisie->Id = Id;
			Saisie->Jeu = Jeu;
			Champ->OnTextChanged.AddDynamic(Saisie, &UHumalisSaisie::Change);
			Nouveau.Widget = Champ;
			Nouveau.Lien = Saisie;
		}
		else if (Genre == TEXT("progression"))
		{
			UProgressBar* Barre = WidgetTree->ConstructWidget<UProgressBar>(UProgressBar::StaticClass());
			if (!Barre) return;
			Barre->SetToolTipText(FText::FromString(Texte));
			Nouveau.Widget = Barre;
		}
		else
		{
			UTextBlock* Bloc = WidgetTree->ConstructWidget<UTextBlock>(UTextBlock::StaticClass());
			if (!Bloc) return;
			Bloc->SetFont(HumalisPolice(Taille));
			Bloc->SetShadowOffset(FVector2D(1.0, 1.0));
			Bloc->SetShadowColorAndOpacity(FLinearColor(0.0f, 0.0f, 0.0f, 0.6f));
			Nouveau.Widget = Bloc;
		}
		Nouveau.Texte = TEXT("\u0001");
		Nouveau.Rang = -1;
		E = &Elements.Add(Cle, Nouveau);
		bReordonner = true;
	}
	if (E->Rang != Ici) bReordonner = true;
	E->Rang = Ici;
	if (E->Texte != Texte)
	{
		E->Texte = Texte;
		if (UTextBlock* Bloc = Cast<UTextBlock>(E->Widget)) Bloc->SetText(FText::FromString(Texte));
		else if (UButton* Bouton = Cast<UButton>(E->Widget))
		{
			if (UTextBlock* Libelle = Cast<UTextBlock>(Bouton->GetChildAt(0))) Libelle->SetText(FText::FromString(Texte));
		}
		else if (UProgressBar* Barre = Cast<UProgressBar>(E->Widget)) Barre->SetToolTipText(FText::FromString(Texte));
	}
	if (E->Valeur != Valeur || E->Maximum != Maximum)
	{
		E->Valeur = Valeur;
		E->Maximum = Maximum;
		if (UProgressBar* Barre = Cast<UProgressBar>(E->Widget)) Barre->SetPercent(Maximum > 0.0 ? float(FMath::Clamp(Valeur / Maximum, 0.0, 1.0)) : 0.0f);
		else if (UEditableTextBox* Champ = Cast<UEditableTextBox>(E->Widget))
		{
			(void)Champ;
		}
	}
	if (E->Desactive != Desactive)
	{
		E->Desactive = Desactive;
		E->Widget->SetIsEnabled(!Desactive);
	}
}

void UHumalisInterface::Terminer()
{
	TArray<FString> Partis;
	for (const auto& Paire : Elements) if (!Vus.Contains(Paire.Key)) Partis.Add(Paire.Key);
	for (const FString& Cle : Partis)
	{
		if (Elements[Cle].Widget) Elements[Cle].Widget->RemoveFromParent();
		Elements.Remove(Cle);
	}
	if (!bReordonner && Partis.Num() == 0) return;
	// L'ordre des éléments de chaque place est celui de la page : on les repose dans cet ordre.
	TArray<FHumalisElement*> Ordre;
	for (auto& Paire : Elements) Ordre.Add(&Paire.Value);
	Ordre.Sort([](const FHumalisElement& A, const FHumalisElement& B) { return A.Rang < B.Rang; });
	for (auto& Paire : Places) if (Paire.Value) Paire.Value->ClearChildren();
	for (FHumalisElement* E : Ordre)
	{
		if (!E || !E->Widget) continue;
		TObjectPtr<UVerticalBox>* Boite = Places.Find(E->Place);
		if (!Boite) Boite = Places.Find(TEXT("page"));
		if (!Boite || !*Boite) continue;
		UVerticalBoxSlot* Emplacement = (*Boite)->AddChildToVerticalBox(E->Widget);
		if (!Emplacement) continue;
		Emplacement->SetPadding(FMargin(0.0f, 4.0f));
		const FString& P = E->Place;
		Emplacement->SetHorizontalAlignment(P.EndsWith(TEXT("droite")) ? HAlign_Right : (P == TEXT("haut") || P == TEXT("bas") || P == TEXT("centre")) ? HAlign_Center : HAlign_Left);
	}
}
`;

// ─── L'acteur du jeu ─────────────────────────────────────────────────────────────────

export const JEU_H = String.raw`// Produit par Humalis : l'acteur du jeu. Il fait tourner la logique Humalis (HumalisLogique) 60 fois par seconde, au
// pas fixe et avant la physique, et accorde à chaque pas la scène, la physique, les sons et l'interface.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include <memory>
#include "HumalisJeu.generated.h"

class FMoteurHumalis;

UCLASS()
class AHumalisJeu : public AActor
{
	GENERATED_BODY()

public:
	AHumalisJeu();
	virtual ~AHumalisJeu() override;

	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Raison) override;
	virtual void Tick(float DeltaSeconds) override;

	/** Un bouton de l'interface (« quand l'utilisateur clique sur … »). */
	void Cliquer(const FString& Id);
	/** Le texte d'un champ de l'interface a changé (« champ … »). */
	void ChampChange(const FString& Id, const FString& Texte);

	/** Ce que le jeu crée et doit garder en vie (actions d'entrée, matières, sons, interface). */
	UPROPERTY(Transient)
	TArray<TObjectPtr<UObject>> Gardes;

private:
	std::shared_ptr<FMoteurHumalis> Moteur;
};
`;

/** La table des couleurs nommées du langage (« orange »…), pour une couleur lue pendant la partie. */
function tableCouleursCpp(): string {
  const paires = Object.entries(COULEURS_NOMMEES).filter(([, v]) => /^#[0-9a-f]{6}$/i.test(v)).map(([k, v]) => `{ ${chaineCpp(k)}, ${chaineCpp(v)} }`);
  return `static const std::pair<const char*, const char*> COULEURS_NOMMEES[] = {\n\t${paires.join(',\n\t')}\n};`;
}

/** L'acteur du jeu : le pont entre la logique (hm::Jeu) et Unreal. */
export function jeuCpp(): string {
  return JEU_CPP.replace('/*@COULEURS@*/', tableCouleursCpp());
}

const JEU_CPP = String.raw`// Produit par Humalis : l'acteur du jeu (voir HumalisJeu.h). FMoteurHumalis est le moteur que la logique appelle
// (hm::Jeu, HumalisJeuInterface.h) : les entrées, la scène, la physique Chaos, les sons, les séquences et l'interface.
#include "HumalisJeu.h"
#include "HumalisReglages.h"
#include "HumalisLogique.h"
#include "HumalisInterface.h"
#include "HumalisSauvegarde.h"
#if HUMALIS_VEHICULES
#include "HumalisVehicule.h"
#include "ChaosWheeledVehicleMovementComponent.h"
#endif
#if HUMALIS_SALONS
#include "Containers/BackgroundableTicker.h"
#include "Containers/Ticker.h"
#include "HAL/PlatformProcess.h"
#include "HAL/PlatformTime.h"
#include "IWebSocket.h"
#include "WebSocketsModule.h"
#include <chrono>
#endif

#include "AssetRegistry/AssetRegistryModule.h"
#include "Camera/CameraComponent.h"
#include "CineCameraActor.h"
#include "CineCameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/SphereComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/StaticMeshComponent.h"
#include "EngineUtils.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkeletalMesh.h"
#include "Animation/AnimSequence.h"
#include "Components/VolumetricCloudComponent.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "Engine/LocalPlayer.h"
#include "Engine/OverlapResult.h"
#include "Engine/PointLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EnhancedInputSubsystems.h"
#include "EnhancedPlayerInput.h"
#include "GameFramework/Character.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/WorldSettings.h"
#include "InputAction.h"
#include "InputCoreTypes.h"
#include "InputMappingContext.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "LevelSequence.h"
#include "LevelSequenceActor.h"
#include "LevelSequencePlayer.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "HAL/FileManager.h"
#include "Misc/CommandLine.h"
#include "Misc/FileHelper.h"
#include "Misc/Parse.h"
#include "Misc/Paths.h"
#include "PhysicalMaterials/PhysicalMaterial.h"
#include "Sound/SoundAttenuation.h"
#include "Sound/SoundBase.h"
#include "Sound/SoundWave.h"

#include <algorithm>
#include <array>
#include <cmath>
#include <exception>
#include <initializer_list>
#include <limits>
#include <map>
#include <memory>
#include <new>
#include <optional>
#include <set>
#include <stdexcept>
#include <string>
#include <utility>
#include <vector>

DEFINE_LOG_CATEGORY_STATIC(LogHumalis, Log, All);

namespace
{
constexpr double PAS = 1.0 / 60.0;
constexpr double RAD = 3.14159265358979323846 / 180.0;
constexpr double CM = 100.0;

FString VersFString(const std::string& Texte) { return FString(UTF8_TO_TCHAR(Texte.c_str())); }
std::string VersTexte(const FString& Texte) { return std::string(TCHAR_TO_UTF8(*Texte)); }

const hm::Valeur* Lu(const hm::Valeur& F, const char* Champ) { return F.estFiche() ? F.fiche().trouver(Champ) : nullptr; }
double Nb(const hm::Valeur& F, const char* Champ, double Defaut = 0.0) { const hm::Valeur* V = Lu(F, Champ); return V ? hm::nombre_ou(*V, Defaut) : Defaut; }
bool Oui(const hm::Valeur& F, const char* Champ) { const hm::Valeur* V = Lu(F, Champ); return V && V->estBooleen() && V->booleen(); }
std::string Tx(const hm::Valeur& F, const char* Champ) { const hm::Valeur* V = Lu(F, Champ); return V && V->estTexte() ? V->texte() : std::string(); }
bool A(const hm::Valeur& F, const char* Champ) { const hm::Valeur* V = Lu(F, Champ); return V && !V->estRien(); }

// ─── Le repère : mètres, y vers le haut (Humalis) ↔ centimètres, z vers le haut (Unreal) ───

FVector VersUnreal(double X, double Y, double Z) { return FVector(-Z * CM, X * CM, Y * CM); }
FVector DirectionVersUnreal(double X, double Y, double Z) { return FVector(-Z, X, Y); }
void DepuisUnreal(const FVector& P, double& X, double& Y, double& Z) { X = P.Y / CM; Y = P.Z / CM; Z = -P.X / CM; }

/** Un quaternion de Humalis (x, y, z, w), main droite, y vers le haut. */
struct FQuatH { double X = 0, Y = 0, Z = 0, W = 1; };

FQuatH Multiplier(const FQuatH& A, const FQuatH& B)
{
	return { A.W * B.X + A.X * B.W + A.Y * B.Z - A.Z * B.Y, A.W * B.Y - A.X * B.Z + A.Y * B.W + A.Z * B.X, A.W * B.Z + A.X * B.Y - A.Y * B.X + A.Z * B.W, A.W * B.W - A.X * B.X - A.Y * B.Y - A.Z * B.Z };
}

/** Les rotations d'une forme (en degrés, autour de y, puis x, puis z), comme quaternionDe du moteur de Humalis. */
FQuatH QuaternionDe(double Rx, double Ry, double Rz)
{
	auto Axe = [](double Ax, double Ay, double Az, double Deg) { const double D = Deg * RAD / 2.0; const double S = std::sin(D); return FQuatH{ Ax * S, Ay * S, Az * S, std::cos(D) }; };
	return Multiplier(Multiplier(Axe(0, 1, 0, Ry), Axe(1, 0, 0, Rx)), Axe(0, 0, 1, Rz));
}

void Tourner(const FQuatH& Q, const double V[3], double R[3])
{
	const double Tx = 2.0 * (Q.Y * V[2] - Q.Z * V[1]), Ty = 2.0 * (Q.Z * V[0] - Q.X * V[2]), Tz = 2.0 * (Q.X * V[1] - Q.Y * V[0]);
	R[0] = V[0] + Q.W * Tx + (Q.Y * Tz - Q.Z * Ty);
	R[1] = V[1] + Q.W * Ty + (Q.Z * Tx - Q.X * Tz);
	R[2] = V[2] + Q.W * Tz + (Q.X * Ty - Q.Y * Tx);
}

/** R_UE = P · R_H · Pᵀ : la même rotation dans le repère d'Unreal (repere.ts, matriceVersUnreal). */
FQuat VersUnreal(const FQuatH& Q)
{
	const double Ex[3] = { 1, 0, 0 }, Ey[3] = { 0, 1, 0 }, Ez[3] = { 0, 0, 1 };
	double C0[3], C1[3], C2[3];
	Tourner(Q, Ex, C0);
	Tourner(Q, Ey, C1);
	Tourner(Q, Ez, C2);
	const FVector AxeX(C2[2], -C2[0], -C2[1]);
	const FVector AxeY(-C0[2], C0[0], C0[1]);
	const FVector AxeZ(-C1[2], C1[0], C1[1]);
	FQuat R(FMatrix(AxeX, AxeY, AxeZ, FVector::ZeroVector));
	R.Normalize();
	return R;
}

/** L'inverse : une rotation d'Unreal dans le repère de Humalis. */
FQuatH DepuisUnreal(const FQuat& Q)
{
	const FVector X = Q.GetAxisX(), Y = Q.GetAxisY(), Z = Q.GetAxisZ();
	// Les images des axes de Humalis : c0 = P⁻¹(Y_UE), c1 = P⁻¹(Z_UE), c2 = -P⁻¹(X_UE), P⁻¹(u) = (u.y, u.z, -u.x).
	const double M[3][3] = {
		{ Y.Y, Z.Y, -X.Y },
		{ Y.Z, Z.Z, -X.Z },
		{ -Y.X, -Z.X, X.X },
	};
	FQuatH R;
	const double Trace = M[0][0] + M[1][1] + M[2][2];
	if (Trace > 0.0)
	{
		const double S = std::sqrt(Trace + 1.0) * 2.0;
		R.W = 0.25 * S; R.X = (M[2][1] - M[1][2]) / S; R.Y = (M[0][2] - M[2][0]) / S; R.Z = (M[1][0] - M[0][1]) / S;
	}
	else if (M[0][0] > M[1][1] && M[0][0] > M[2][2])
	{
		const double S = std::sqrt(1.0 + M[0][0] - M[1][1] - M[2][2]) * 2.0;
		R.W = (M[2][1] - M[1][2]) / S; R.X = 0.25 * S; R.Y = (M[0][1] + M[1][0]) / S; R.Z = (M[0][2] + M[2][0]) / S;
	}
	else if (M[1][1] > M[2][2])
	{
		const double S = std::sqrt(1.0 + M[1][1] - M[0][0] - M[2][2]) * 2.0;
		R.W = (M[0][2] - M[2][0]) / S; R.X = (M[0][1] + M[1][0]) / S; R.Y = 0.25 * S; R.Z = (M[1][2] + M[2][1]) / S;
	}
	else
	{
		const double S = std::sqrt(1.0 + M[2][2] - M[0][0] - M[1][1]) * 2.0;
		R.W = (M[1][0] - M[0][1]) / S; R.X = (M[0][2] + M[2][0]) / S; R.Y = (M[1][2] + M[2][1]) / S; R.Z = 0.25 * S;
	}
	return R;
}

/** Le cap (en degrés) : l'angle de l'avant (+z) autour de y, 0 vers +z, 90 vers +x (comme le moteur de Humalis). */
double Cap(const FQuatH& Q)
{
	const double Avant[3] = { 0, 0, 1 };
	double A[3];
	Tourner(Q, Avant, A);
	return std::atan2(A[0], A[2]) / RAD;
}

/** Un véhicule de Chaos avance vers +X ; un véhicule de Humalis vers +z : un demi-tour autour du haut les accorde. */
const FQuat DEMI_TOUR(FVector::UpVector, UE_PI);

/*@COULEURS@*/

/** "#rrggbb" (ou une couleur nommée) en couleur linéaire, comme le moteur de Humalis. */
std::optional<FLinearColor> Couleur(const hm::Valeur& V)
{
	if (!V.estTexte()) return std::nullopt;
	std::string T = V.texte();
	for (const auto& [Nom, Hexa] : COULEURS_NOMMEES) if (T == Nom) { T = Hexa; break; }
	if (T.size() == 4 && T[0] == '#') T = std::string("#") + T[1] + T[1] + T[2] + T[2] + T[3] + T[3];
	if (T.size() != 7 || T[0] != '#') return std::nullopt;
	const FColor C = FColor::FromHex(VersFString(T));
	return FLinearColor(C);
}

/** La boîte d'une fiche 3d (son centre et ses demi-tailles, ou son rayon), comme boite3d du moteur de Humalis. */
struct FBoiteH { bool Sphere = false; double C[3] = { 0, 0, 0 }; double D[3] = { 0, 0, 0 }; double R = 0; };
bool BoiteDe(const hm::Valeur& F, FBoiteH& B)
{
	hm::Boite Lue;
	if (!hm::boite_de(F, Lue)) return false;
	B.Sphere = Lue.sphere;
	for (int K = 0; K < 3; ++K) { B.C[K] = Lue.c[K]; B.D[K] = Lue.d[K]; }
	B.R = Lue.r;
	return true;
}
} // namespace

// ─── Le moteur ───────────────────────────────────────────────────────────────────────

/** Un corps de la physique (Chaos) et la forme de la scène qu'il porte : retrouvé par la place qu'il a écrite. */
struct FCorpsHumalis
{
	FString Cle;
	FString Signature;
	FString Genre;
	FString Role;
	double Dernier[3] = { 0, 0, 0 };
	int64 Lu = -1;
	TWeakObjectPtr<AActor> Acteur;
	TWeakObjectPtr<UPrimitiveComponent> Racine;
	double YCentre = 0.0;
	/** Un personnage : son élan gardé, et le pas voulu pour cette image (en mètres). */
	double Vitesse[3] = { 0, 0, 0 };
	double Voulu[3] = { 0, 0, 0 };
	double AvantPrecedent = 1.0;
};

/** Ce que le jeu a posé pour une forme sans corps : son acteur, et la fiche qui l'a fait (pour ne changer que ce qui change). */
struct FPoseHumalis
{
	TWeakObjectPtr<AActor> Acteur;
	FString Forme;
	FString Signature;
	bool Vu = false;
};

/** Une source de son placée (« son "…" a x, y, z ») et ce qu'elle joue. */
struct FSourceHumalis
{
	TWeakObjectPtr<UAudioComponent> Composant;
	bool Vu = false;
};

class FMoteurHumalis final : public hm::Jeu
{
public:
	explicit FMoteurHumalis(AHumalisJeu& LeJeu) : Jeu(&LeJeu), Logique(*this) {}
	~FMoteurHumalis() override { Finir(); }

	struct FFinPartie {};

	TWeakObjectPtr<AHumalisJeu> Jeu;
	HumalisLogique Logique;
	UWorld* Monde = nullptr;
	TWeakObjectPtr<APlayerController> Joueur;
	TWeakObjectPtr<ACineCameraActor> Camera;
	TWeakObjectPtr<UHumalisInterface> Interface;
	UHumalisSauvegarde* Sauvegarde = nullptr;
	std::shared_ptr<bool> Vivant = std::make_shared<bool>(true);
	bool Fini = false;

	double Accumulateur = 0.0;
	int64 Pas = 0;
	bool Premier = true;
	bool Arrete = false;
	TSet<FString> ErreursDites;

	// L'état de la partie : les entrées de ce pas, la caméra, les corps, les acteurs posés, les sons.
	TMap<FString, TObjectPtr<UInputAction>> Actions;
	UInputMappingContext* Contexte = nullptr;
	bool Pose = false;
	FVector2D Doigt = FVector2D::ZeroVector;
	FVector2D SourisPas = FVector2D::ZeroVector;
	double AngleCamera = 0.0;
	std::optional<std::array<double, 3>> Oeil;
	/** La hauteur visée au-dessus d'un personnage suivi, à ce pas. */
	std::optional<double> HautVise;
	double GraviteActuelle = std::nan("");
	TArray<TSharedPtr<FCorpsHumalis>> Corps;
	TMap<FString, FPoseHumalis> Poses;
	TMap<FString, FSourceHumalis> Sources;
	TWeakObjectPtr<UAudioComponent> Musique;
	TMap<FString, TObjectPtr<UMaterialInterface>> Materiaux;
	TMap<FString, TArray<TObjectPtr<UStaticMesh>>> Modeles;
	TMap<FString, TObjectPtr<USoundBase>> Sons;
	USoundAttenuation* Attenuation = nullptr;
	bool MursEtouffent = false;
	std::map<std::string, hm::Valeur> ChampsSaisis;
	/** Le relevé de chaque pas (essais) : -HumalisReleve=chemin écrit la place de chaque corps qui bouge, en JSON. */
	FString CheminReleve;
	TArray<FString> Releve;
	int32 QuitterApres = -1;

	// ─── Le pas ───

	void Commencer()
	{
		AHumalisJeu* ActeurJeu = Jeu.Get();
		if (!ActeurJeu) return;
		Monde = ActeurJeu->GetWorld();
		Joueur = UGameplayStatics::GetPlayerController(ActeurJeu, 0);
		if (Monde)
		{
			TActorIterator<ACineCameraActor> PremiereCamera(Monde);
			if (PremiereCamera) Camera = *PremiereCamera;
			if (!Camera.IsValid())
			{
				Camera = Monde->SpawnActor<ACineCameraActor>(VersUnreal(0, 2, 8), FRotator::ZeroRotator);
			}
		}
		if (APlayerController* J = Joueur.Get())
		{
			if (Camera.IsValid()) J->SetViewTarget(Camera.Get());
			J->bShowMouseCursor = true;
			J->bEnableClickEvents = true;
		}
		hm::source = "jeu";
#if HUMALIS_SALONS
		// Le serveur des salons (--serveur à la compilation) ; HUMALIS_SERVEUR le change hors d'un jeu empaqueté.
		Serveur = UTF8_TO_TCHAR(HUMALIS_SERVEUR);
#if !UE_BUILD_SHIPPING
		const FString Autre = FPlatformMisc::GetEnvironmentVariable(TEXT("HUMALIS_SERVEUR"));
		if (!Autre.IsEmpty()) Serveur = Autre;
#endif
		FModuleManager::LoadModuleChecked<FWebSocketsModule>(TEXT("WebSockets"));
#endif
		hm::dossier = VersTexte(FPaths::ProjectSavedDir() / TEXT("Humalis"));
		IFileManager::Get().MakeDirectory(*VersFString(hm::dossier), true);
		hm::afficheur = [](const std::string& Texte, bool SurErreur) {
			if (SurErreur) { UE_LOG(LogHumalis, Warning, TEXT("%s"), *VersFString(Texte)); }
			else { UE_LOG(LogHumalis, Display, TEXT("%s"), *VersFString(Texte)); }
		};
		hm::stockage = std::make_unique<FStockageUnreal>(*this);
		FParse::Value(FCommandLine::Get(), TEXT("HumalisReleve="), CheminReleve);
		FParse::Value(FCommandLine::Get(), TEXT("HumalisQuitterApres="), QuitterApres);
		if (HumalisLogique::a_une_interface && Joueur.IsValid())
		{
			UHumalisInterface* Creee = CreateWidget<UHumalisInterface>(Joueur.Get(), UHumalisInterface::StaticClass());
			if (Creee)
			{
				Interface = Creee;
				Creee->Preparer(ActeurJeu);
				Creee->AddToViewport();
				ActeurJeu->Gardes.Add(Creee);
			}
		}
#if HUMALIS_PHYSIQUE
		// Les formes posées dans le niveau par le script d'éditeur ne portent pas de corps : le jeu les recrée, invisibles,
		// avec leur matière (sinon le sol aurait la matière d'Unreal, et non celle de la page).
		// Seules les primitives (cube, sphère, plan) sont recréées : le terrain, les modèles et les instances gardent la leur.
		if (Monde) for (TActorIterator<AStaticMeshActor> It(Monde); It; ++It)
		{
			const UStaticMesh* M = It->GetStaticMeshComponent() ? It->GetStaticMeshComponent()->GetStaticMesh() : nullptr;
			if (M && M->GetPathName().StartsWith(TEXT("/Engine/BasicShapes/"))) It->SetActorEnableCollision(false);
		}
#endif
	}

	void Tick(double Delta)
	{
		if (Arrete || Fini) return;
		std::shared_ptr<bool> Vie = Vivant;
		Accumulateur += Delta;
		int Faits = 0;
		while (Accumulateur >= PAS - 1e-6 && Faits < 4)
		{
			Accumulateur -= PAS;
			++Faits;
			UnPas();
			if (!*Vie || Arrete || Fini) return;
		}
		if (Accumulateur > PAS * 4) Accumulateur = 0.0;
	}

	void Dire(const hm::Erreur& E)
	{
		const FString Message = E.ligne > 0 ? FString::Printf(TEXT("Erreur, ligne %d : %s"), E.ligne, *VersFString(E.raison)) : FString::Printf(TEXT("Erreur : %s"), *VersFString(E.raison));
		if (ErreursDites.Contains(Message)) return;
		ErreursDites.Add(Message);
		UE_LOG(LogHumalis, Error, TEXT("%s"), *Message);
		if (GEngine) GEngine->AddOnScreenDebugMessage(-1, 8.0f, FColor::Red, Message);
	}

	template <typename F>
	void Jouer(F&& Faire)
	{
		if (Fini) return;
		try
		{
			Faire();
		}
		catch (const FFinPartie&)
		{
			return;
		}
		catch (const hm::Erreur& E)
		{
			Dire(E);
		}
		// La mémoire qui manque (une liste démesurée) ou une autre exception du C++ : une erreur dite, le jeu continue.
		catch (const std::bad_alloc&)
		{
			Dire(hm::erreur_memoire());
		}
		catch (const std::length_error&)
		{
			Dire(hm::erreur_memoire());
		}
		catch (const std::exception& X)
		{
			Dire(hm::erreur_de(X));
		}
		catch (const hm::Quitter& Q)
		{
			Arrete = true;
			UE_LOG(LogHumalis, Display, TEXT("La partie se termine (code %d)."), Q.code);
			FPlatformMisc::RequestExitWithStatus(false, uint8(Q.code));
		}
	}

	void UnPas()
	{
		std::shared_ptr<bool> Vie = Vivant;
		++Pas;
		LireEntrees();
		AvancerSalon();
		if (!*Vie || Fini || Arrete) return;
		if (Premier)
		{
			Premier = false;
			Jouer([&] { Logique.etat_de_depart(); });
			if (!*Vie || Fini || Arrete) return;
			Jouer([&] { Logique.calculer(); });
			if (!*Vie || Fini || Arrete) return;
			Jouer([&] { Logique.au_chargement(); });
			if (!*Vie || Fini || Arrete) return;
			Jouer([&] { Logique.calculer(); Logique.garder(); });
			if (!*Vie || Fini || Arrete) return;
		}
		if (HumalisLogique::a_des_images)
		{
			Jouer([&] { Logique.a_chaque_image(); Logique.calculer(); Logique.garder(); });
			if (!*Vie || Fini || Arrete) return;
		}
		if (PoseCommence)
		{
			PoseCommence = false;
			Jouer([&] { Logique.quand_touche(); Logique.calculer(); Logique.garder(); });
			if (!*Vie || Fini || Arrete) return;
		}
		hm::Liste Formes;
		Jouer([&] { Formes = Logique.formes(); });
		if (!*Vie || Fini || Arrete) return;
		Dessiner(Formes);
		if (Interface.IsValid())
		{
			hm::Liste Elements;
			Jouer([&] { Elements = Logique.interface_humalis(); });
			if (!*Vie || Fini || Arrete) return;
			Accorder(Elements);
		}
		SuivreLaCamera();
		Relever();
		if (QuitterApres >= 0 && Pas >= QuitterApres)
		{
			Arrete = true;
			EcrireReleve();
			UE_LOG(LogHumalis, Display, TEXT("Humalis : %lld pas joués, la partie s'arrête (-HumalisQuitterApres)."), Pas);
			FPlatformMisc::RequestExitWithStatus(false, 0);
		}
	}

	void Finir()
	{
		if (Fini) return;
		Fini = true;
		Arrete = true;
		*Vivant = false;
		salon_quitter();
		EcrireReleve();
		hm::afficheur = nullptr;
		hm::stockage.reset();
		Monde = nullptr;
		Jeu.Reset();
	}

	// ─── Les entrées (Enhanced Input) ───

	bool PoseCommence = false;

	/** Les touches du clavier que le langage nomme, et celles de la manette. */
	static const TArray<TPair<FString, TArray<FKey>>>& Touches()
	{
		static TArray<TPair<FString, TArray<FKey>>> Liste;
		if (Liste.Num() == 0)
		{
			auto T = [&](const TCHAR* Nom, std::initializer_list<FKey> Cles) { Liste.Emplace(FString(TEXT("touche:")) + Nom, TArray<FKey>(Cles)); };
			T(TEXT("gauche"), { EKeys::Left }); T(TEXT("droite"), { EKeys::Right }); T(TEXT("haut"), { EKeys::Up }); T(TEXT("bas"), { EKeys::Down });
			T(TEXT("espace"), { EKeys::SpaceBar }); T(TEXT("echap"), { EKeys::Escape }); T(TEXT("tab"), { EKeys::Tab }); T(TEXT("suppr"), { EKeys::Delete });
			T(TEXT("retour"), { EKeys::BackSpace }); T(TEXT("debut"), { EKeys::Home }); T(TEXT("fin"), { EKeys::End });
			T(TEXT("maj"), { EKeys::LeftShift, EKeys::RightShift }); T(TEXT("alt"), { EKeys::LeftAlt, EKeys::RightAlt });
			T(TEXT("controle"), { EKeys::LeftControl, EKeys::RightControl, EKeys::LeftCommand, EKeys::RightCommand });
			T(TEXT("entree"), { EKeys::Enter }); T(TEXT("plus"), { EKeys::Add, EKeys::Equals }); T(TEXT("moins"), { EKeys::Subtract, EKeys::Hyphen });
			const FKey Lettres[] = { EKeys::A, EKeys::B, EKeys::C, EKeys::D, EKeys::E, EKeys::F, EKeys::G, EKeys::H, EKeys::I, EKeys::J, EKeys::K, EKeys::L, EKeys::M, EKeys::N, EKeys::O, EKeys::P, EKeys::Q, EKeys::R, EKeys::S, EKeys::T, EKeys::U, EKeys::V, EKeys::W, EKeys::X, EKeys::Y, EKeys::Z };
			for (int32 i = 0; i < 26; ++i) Liste.Emplace(FString(TEXT("touche:")) + FString::Chr(TCHAR('a' + i)), TArray<FKey>{ Lettres[i] });
			const FKey Chiffres[] = { EKeys::Zero, EKeys::One, EKeys::Two, EKeys::Three, EKeys::Four, EKeys::Five, EKeys::Six, EKeys::Seven, EKeys::Eight, EKeys::Nine };
			const FKey Pave[] = { EKeys::NumPadZero, EKeys::NumPadOne, EKeys::NumPadTwo, EKeys::NumPadThree, EKeys::NumPadFour, EKeys::NumPadFive, EKeys::NumPadSix, EKeys::NumPadSeven, EKeys::NumPadEight, EKeys::NumPadNine };
			for (int32 i = 0; i < 10; ++i) Liste.Emplace(FString(TEXT("touche:")) + FString::Chr(TCHAR('0' + i)), TArray<FKey>{ Chiffres[i], Pave[i] });
			auto B = [&](const TCHAR* Nom, FKey Cle) { Liste.Emplace(FString(TEXT("bouton:")) + Nom, TArray<FKey>{ Cle }); };
			B(TEXT("a"), EKeys::Gamepad_FaceButton_Bottom); B(TEXT("b"), EKeys::Gamepad_FaceButton_Right); B(TEXT("x"), EKeys::Gamepad_FaceButton_Left); B(TEXT("y"), EKeys::Gamepad_FaceButton_Top);
			B(TEXT("epaule gauche"), EKeys::Gamepad_LeftShoulder); B(TEXT("epaule droite"), EKeys::Gamepad_RightShoulder); B(TEXT("menu"), EKeys::Gamepad_Special_Right);
			B(TEXT("haut"), EKeys::Gamepad_DPad_Up); B(TEXT("bas"), EKeys::Gamepad_DPad_Down); B(TEXT("gauche"), EKeys::Gamepad_DPad_Left); B(TEXT("droite"), EKeys::Gamepad_DPad_Right);
			B(TEXT("gachette gauche"), EKeys::Gamepad_LeftTrigger); B(TEXT("gachette droite"), EKeys::Gamepad_RightTrigger);
			B(TEXT("souris"), EKeys::LeftMouseButton);
		}
		return Liste;
	}

	void PreparerEntrees()
	{
		AHumalisJeu* ActeurJeu = Jeu.Get();
		if (!ActeurJeu) return;
		Contexte = NewObject<UInputMappingContext>(ActeurJeu);
		ActeurJeu->Gardes.Add(Contexte);
		for (const auto& [Nom, Cles] : Touches())
		{
			UInputAction* Action = NewObject<UInputAction>(ActeurJeu, FName(*Nom.Replace(TEXT(":"), TEXT("_")).Replace(TEXT(" "), TEXT("_"))));
			Action->ValueType = EInputActionValueType::Boolean;
			for (const FKey& Cle : Cles) Contexte->MapKey(Action, Cle);
			Actions.Add(Nom, Action);
			ActeurJeu->Gardes.Add(Action);
		}
		auto Axe = [&](const TCHAR* Nom, FKey Cle) {
			UInputAction* Action = NewObject<UInputAction>(ActeurJeu);
			Action->ValueType = EInputActionValueType::Axis1D;
			Contexte->MapKey(Action, Cle);
			Actions.Add(Nom, Action);
			ActeurJeu->Gardes.Add(Action);
		};
		Axe(TEXT("axe:horizontal"), EKeys::Gamepad_LeftX);
		Axe(TEXT("axe:vertical"), EKeys::Gamepad_LeftY);
		UInputAction* Souris = NewObject<UInputAction>(ActeurJeu);
		Souris->ValueType = EInputActionValueType::Axis2D;
		Contexte->MapKey(Souris, EKeys::Mouse2D);
		Actions.Add(TEXT("souris"), Souris);
		ActeurJeu->Gardes.Add(Souris);
		if (APlayerController* J = Joueur.Get())
		{
			if (ULocalPlayer* Local = J->GetLocalPlayer())
			{
				if (UEnhancedInputLocalPlayerSubsystem* Sous = Local->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>()) Sous->AddMappingContext(Contexte, 0);
			}
			ActeurJeu->EnableInput(J);
			Joueurs.Reset();
			Joueurs.Add(J);
		}
		else Joueurs.Reset();
		// Les manettes 2 à 4 : un joueur local chacune (Unreal donne la manette N au joueur N), sans écran partagé — la
		// scène reste une seule vue. Chacun reçoit le même contexte d'Enhanced Input.
		if (HumalisLogique::manettes > 1)
		{
			if (Monde) if (UGameViewportClient* Vue = Monde->GetGameViewport()) Vue->SetForceDisableSplitscreen(true);
			for (int32 i = 1; i < HumalisLogique::manettes; ++i)
			{
				APlayerController* Autre = UGameplayStatics::GetPlayerController(ActeurJeu, i);
				if (!Autre) Autre = UGameplayStatics::CreatePlayer(ActeurJeu, i, true);
				if (!Autre) { UE_LOG(LogHumalis, Warning, TEXT("Humalis : le joueur de la manette %d n'a pas pu être créé."), i + 1); continue; }
				if (ULocalPlayer* Local = Autre->GetLocalPlayer())
				{
					if (UEnhancedInputLocalPlayerSubsystem* Sous = Local->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>()) Sous->AddMappingContext(Contexte, 0);
				}
				Joueurs.Add(Autre);
			}
			UE_LOG(LogHumalis, Display, TEXT("Humalis : %d joueurs locaux (une manette chacun)."), Joueurs.Num());
		}
	}

	/** Le joueur local de la manette N (1 à 4), s'il existe. */
	TArray<TWeakObjectPtr<APlayerController>> Joueurs;
	APlayerController* JoueurDe(int Manette) const
	{
		const int32 i = Manette - 1;
		return Joueurs.IsValidIndex(i) ? Joueurs[i].Get() : nullptr;
	}

	FInputActionValue Valeur(const FString& Nom, int Manette = 1) const
	{
		const TObjectPtr<UInputAction>* Action = Actions.Find(Nom);
		const APlayerController* Lui = Manette == 1 ? Joueur.Get() : JoueurDe(Manette);
		if (!Action || !Lui) return FInputActionValue();
		const UEnhancedPlayerInput* Entree = Cast<UEnhancedPlayerInput>(Lui->PlayerInput);
		return Entree ? Entree->GetActionValue(*Action) : FInputActionValue();
	}

	bool EntreesPretes = false;

	void LireEntrees()
	{
		APlayerController* J = Joueur.Get();
		if (!J) return;
		// Enhanced Input : le contexte des touches est posé dès que le joueur a son entrée (après le début de la partie).
		if (!EntreesPretes && J->PlayerInput)
		{
			EntreesPretes = true;
			PreparerEntrees();
		}
		const FVector2D S = Valeur(TEXT("souris")).Get<FInputActionValue::Axis2D>();
		SourisPas = S;
		float Mx = 0, My = 0;
		if (J->GetMousePosition(Mx, My)) Doigt = FVector2D(Mx, My);
		const bool Maintenant = Valeur(TEXT("bouton:souris")).Get<bool>();
		if (Maintenant && !Pose) PoseCommence = true;
		Pose = Maintenant;
	}

	bool touche(const std::string& Nom) override { return Valeur(FString(TEXT("touche:")) + VersFString(Nom)).Get<bool>(); }
	bool bouton(const std::string& Nom, int Manette) override { return Valeur(FString(TEXT("bouton:")) + VersFString(Nom), Manette).Get<bool>(); }
	double axe(const std::string& Nom, int Manette) override
	{
		double V = Valeur(FString(TEXT("axe:")) + VersFString(Nom), Manette).Get<FInputActionValue::Axis1D>();
		// Le levier d'Unreal compte le haut en positif ; celui de Humalis, le bas (comme le web et Godot).
		if (Nom == "vertical") V = -V;
		V = std::fabs(V) < 0.15 ? 0.0 : FMath::Clamp(V, -1.0, 1.0);
		if (V != 0.0) return V;
		const bool Horizontal = Nom == "horizontal";
		return (bouton(Horizontal ? "droite" : "bas", Manette) ? 1.0 : 0.0) - (bouton(Horizontal ? "gauche" : "haut", Manette) ? 1.0 : 0.0);
	}
	double souris(const std::string& Nom) override { return (Nom == "horizontal" ? SourisPas.X : -SourisPas.Y) * 0.2; }
	bool scene_touchee() override { return Pose; }

	/** Le rayon de l'œil vers le doigt, dans le repère de Humalis. */
	bool RayonDuDoigt(double O[3], double D[3]) const
	{
		FVector Origine, Direction;
		const APlayerController* J = Joueur.Get();
		if (!J || !J->DeprojectScreenPositionToWorld(Doigt.X, Doigt.Y, Origine, Direction)) return false;
		DepuisUnreal(Origine, O[0], O[1], O[2]);
		double Dx, Dy, Dz;
		DepuisUnreal(Direction * CM, Dx, Dy, Dz);
		D[0] = Dx; D[1] = Dy; D[2] = Dz;
		return true;
	}

	hm::Valeur point() override
	{
		double O[3], D[3];
		if (!RayonDuDoigt(O, D) || std::fabs(D[1]) < 1e-9) return hm::Valeur();
		// Là où le rayon du doigt rencontre le sol (y = 0).
		const double T = -O[1] / D[1];
		return hm::Valeur(hm::Fiche{ { "x", hm::Valeur(O[0] + D[0] * T) }, { "y", hm::Valeur(0.0) }, { "z", hm::Valeur(O[2] + D[2] * T) } });
	}

	hm::Valeur doigts() override { return Pose ? hm::Valeur(hm::Liste{ point() }) : hm::Valeur(hm::Liste{}); }

	bool objet_touche(const hm::Valeur& Fiche) override
	{
		FBoiteH B;
		double O[3], D[3];
		if (!Pose || !BoiteDe(Fiche, B) || !RayonDuDoigt(O, D)) return false;
		if (B.Sphere)
		{
			const double Oc[3] = { O[0] - B.C[0], O[1] - B.C[1], O[2] - B.C[2] };
			const double P = Oc[0] * D[0] + Oc[1] * D[1] + Oc[2] * D[2];
			const double Q = Oc[0] * Oc[0] + Oc[1] * Oc[1] + Oc[2] * Oc[2] - B.R * B.R;
			return P * P - Q >= 0.0 && (-P + std::sqrt(std::max(0.0, P * P - Q))) >= 0.0;
		}
		double TMin = -INFINITY, TMax = INFINITY;
		for (int K = 0; K < 3; ++K)
		{
			const double Bas = B.C[K] - B.D[K], Haut = B.C[K] + B.D[K];
			if (std::fabs(D[K]) < 1e-9) { if (O[K] < Bas || O[K] > Haut) return false; continue; }
			double T1 = (Bas - O[K]) / D[K], T2 = (Haut - O[K]) / D[K];
			if (T1 > T2) std::swap(T1, T2);
			TMin = std::max(TMin, T1);
			TMax = std::min(TMax, T2);
		}
		return TMax >= std::max(TMin, 0.0);
	}

	hm::Valeur mesures() override
	{
		const double Duree = Monde ? Monde->GetDeltaSeconds() * 1000.0 : 0.0;
		return hm::Valeur(hm::Fiche{ { "images", hm::Valeur(Duree > 0 ? 1000.0 / Duree : 0.0) }, { "duree", hm::Valeur(Duree) } });
	}
	std::string texte_mesures() override
	{
		const double Duree = Monde ? Monde->GetDeltaSeconds() * 1000.0 : 0.0;
		return VersTexte(FString::Printf(TEXT("%.0f images/s · %.1f ms"), Duree > 0 ? 1000.0 / Duree : 0.0, Duree));
	}

	// ─── Les sons ───

	USoundBase* Son(const std::string& Actif)
	{
		const FString Chemin = VersFString(Actif);
		if (TObjectPtr<USoundBase>* Deja = Sons.Find(Chemin)) return *Deja;
		USoundBase* Lu = LoadObject<USoundBase>(nullptr, *Chemin);
		if (!Lu) UE_LOG(LogHumalis, Warning, TEXT("Humalis : le son %s n'est pas importé (lancez construire.sh)."), *Chemin);
		Sons.Add(Chemin, Lu);
		if (Lu) if (AHumalisJeu* J = Jeu.Get()) J->Gardes.Add(Lu);
		return Lu;
	}

	static float EnFloat(double X)
	{
		if (!std::isfinite(X)) return 0.0f;
		constexpr double MaxF = double(std::numeric_limits<float>::max());
		return float(FMath::Clamp(X, -MaxF, MaxF));
	}
	static int32 EnInt32(double X)
	{
		if (!std::isfinite(X)) return 0;
		return int32(FMath::Clamp(std::trunc(X), -2147483648.0, 2147483647.0));
	}

	USoundAttenuation* LAttenuation(double Portee)
	{
		AHumalisJeu* J = Jeu.Get();
		if (!J) return nullptr;
		USoundAttenuation* A = NewObject<USoundAttenuation>(J);
		A->Attenuation.bAttenuate = true;
		A->Attenuation.bSpatialize = true;
		A->Attenuation.AttenuationShape = EAttenuationShape::Sphere;
		A->Attenuation.AttenuationShapeExtents = FVector(100.0, 0, 0);
		A->Attenuation.FalloffDistance = EnFloat(std::max(1.0, Portee) * CM);
		A->Attenuation.bEnableOcclusion = MursEtouffent;
		A->Attenuation.OcclusionLowPassFilterFrequency = 1200.0f;
		A->Attenuation.OcclusionVolumeAttenuation = 0.35f;
		A->Attenuation.OcclusionTraceChannel = ECC_WorldStatic;
		J->Gardes.Add(A);
		return A;
	}

	void jouer_son(const std::string& Fichier, const hm::Valeur& Volume) override
	{
		AHumalisJeu* J = Jeu.Get();
		if (!J) return;
		if (USoundBase* S = Son(Fichier)) UGameplayStatics::PlaySound2D(J, S, EnFloat(hm::nombre_ou(Volume, 1.0)));
	}

	void jouer_son_3d(const std::string& Fichier, const hm::Valeur& Volume, const hm::Valeur& Depuis) override
	{
		AHumalisJeu* J = Jeu.Get();
		if (!J) return;
		USoundBase* S = Son(Fichier);
		if (!S) return;
		UGameplayStatics::PlaySoundAtLocation(J, S, VersUnreal(Nb(Depuis, "x"), Nb(Depuis, "y"), Nb(Depuis, "z")), EnFloat(hm::nombre_ou(Volume, 1.0)), 1.0f, 0.0f, LAttenuation(20.0));
	}

	void jouer_musique(const std::string& Fichier, bool Boucle, const hm::Valeur& Volume) override
	{
		arreter_musique();
		AHumalisJeu* J = Jeu.Get();
		if (!J) return;
		USoundBase* S = Son(Fichier);
		if (!S) return;
		if (USoundWave* Onde = Cast<USoundWave>(S)) Onde->bLooping = Boucle;
		UAudioComponent* C = UGameplayStatics::CreateSound2D(J, S, EnFloat(hm::nombre_ou(Volume, 1.0)), 1.0f, 0.0f, nullptr, true);
		if (C) { C->Play(); Musique = C; }
	}

	void arreter_musique() override
	{
		if (Musique.IsValid()) Musique->Stop();
		Musique.Reset();
	}

	void vibrer(const hm::Valeur& Duree, int Manette) override
	{
		APlayerController* Lui = Manette == 1 ? Joueur.Get() : JoueurDe(Manette);
		if (!Lui) return;
		const float S = float(FMath::Clamp(hm::nombre_ou(Duree, 0.0), 0.0, 5.0));
		Lui->PlayDynamicForceFeedback(0.7f, S, true, true, true, true);
	}

	void tourner_camera(const hm::Valeur& Degres) override { AngleCamera += hm::nombre_ou(Degres, 0.0); }

	// ─── Les séquences (« jouer la sequence ») ───

	TWeakObjectPtr<ULevelSequencePlayer> Lecteur;

	/** « jouer la sequence » : l'actif ULevelSequence du projet (son chemin est calculé à la compilation). */
	void jouer_sequence(const std::string& Actif) override
	{
		const FString Chemin = VersFString(Actif);
		ULevelSequence* Sequence = LoadObject<ULevelSequence>(nullptr, *Chemin);
		if (!Sequence)
		{
			UE_LOG(LogHumalis, Warning, TEXT("Humalis : la séquence %s n'est pas dans le projet (sh construire.sh la construit)."), *Chemin);
			return;
		}
		if (Lecteur.IsValid()) Lecteur->Stop();
		ALevelSequenceActor* Acteur = nullptr;
		ULevelSequencePlayer* Nouveau = ULevelSequencePlayer::CreateLevelSequencePlayer(Monde, Sequence, FMovieSceneSequencePlaybackSettings(), Acteur);
		if (!Nouveau) return;
		Lecteur = Nouveau;
		Nouveau->Play();
		UE_LOG(LogHumalis, Display, TEXT("Humalis : séquence %s jouée (%.2f s)."), *Chemin, Nouveau->GetDuration().AsSeconds());
	}

	// ─── Les salons du multijoueur : le serveur Humalis (/humalis/salons/<nom>), par WebSocket ───
	// Règle par règle le client de Godot (humalis_salons.gd) et du moteur de Humalis : même protocole, mêmes délais de
	// reprise, même lissage des autres joueurs (montrés 100 ms en arrière), mêmes limites (état 4 Kio, événement 16 Kio).
#if HUMALIS_SALONS
	struct FEchantillon { double H; hm::Valeur D; };
	static constexpr double RETARD = 100.0;
	static constexpr double REMONTEE = 0.5;
	static constexpr double ENTIER_SUR_MAX = 9007199254740991.0;
	static constexpr int PROFONDEUR_MAX = 6;
	static constexpr int32 JOUEURS_MAX = 256;
	static constexpr size_t FILE_MAX = 256;
	static constexpr double SAUT_HORLOGE_MAX = 60000.0;
	static constexpr int32 TRAMES_RECUES_MAX = 1024;
	static constexpr int32 TAILLE_TRAME_MAX = 256 * 1024;
	FString Serveur;
	TSharedPtr<IWebSocket> Ws;
	int64 NumeroWs = 0;
	TArray<FString> Recus;
	std::optional<std::pair<int32, FString>> Fermeture;
	bool EntreeEnvoyee = false;
	bool Ouvert = false;
	hm::Valeur Demande;
	std::optional<std::string> NomSalon;
	hm::Valeur Jeton;
	double Cadence = 20.0;
	hm::Valeur Refus;
	bool Attente = false;
	std::optional<std::string> RaisonAttente;
	bool SalonFini = true;
	double Recu = 0.0;
	double Numero = 0.0;
	hm::Liste File;
	hm::Valeur Partage;
	std::string PartageTexte;
	double DernierEnvoi = -INFINITY, ProchainEnvoi = INFINITY;
	int Essais = 0;
	double Relance = -1.0;
	double Decalage = INFINITY, Affiche = -INFINITY;
	std::map<std::string, std::vector<FEchantillon>> Tampons;
	std::vector<std::string> OrdreInfos;
	std::map<std::string, hm::Valeur> Infos;
	std::string Vus;
	hm::Valeur JoueursSalon = hm::Valeur(hm::Liste{});
	bool Connecte = false;
	std::string Code;
	hm::Valeur Courant;
	/** Les événements reçus pendant qu'un événement du jeu attend d'entrer : joués ensuite, dans l'ordre. */
	std::vector<hm::Valeur> EvenementsEnAttente;
	bool DansSalonEntrer = false;

	void DetacherSocket()
	{
		++NumeroWs;
		if (Ws.IsValid())
		{
			Ws->OnConnected().Clear();
			Ws->OnMessage().Clear();
			Ws->OnClosed().Clear();
			Ws->OnConnectionError().Clear();
		}
	}

	static double MaintenantMs()
	{
		return std::floor(double(std::chrono::duration_cast<std::chrono::milliseconds>(std::chrono::system_clock::now().time_since_epoch()).count()));
	}

	static std::string Json(const hm::Valeur& V) { return hm::en_json(V); }
	static const hm::Valeur* Champ(const hm::Valeur& M, const char* Nom) { return M.estFiche() ? M.fiche().trouver(Nom) : nullptr; }
	/** Un texte reçu, borné sans couper un caractère : la coupe recule jusqu'au début du dernier caractère entier. */
	static std::string Borner(const std::string& S, size_t Octets)
	{
		if (S.size() <= Octets) return S;
		size_t N = Octets;
		while (N > 0 && (static_cast<unsigned char>(S[N]) & 0xC0) == 0x80) --N;
		return S.substr(0, N);
	}
	static bool EstNombreFini(const hm::Valeur* V) { return V && V->estNombre() && std::isfinite(V->nombre()); }
	static bool EstHorodatage(const hm::Valeur* V) { return EstNombreFini(V) && V->nombre() >= 0.0 && V->nombre() <= ENTIER_SUR_MAX; }
	static bool EstNumero(const hm::Valeur* V, double Minimum = 0.0)
	{
		if (!EstNombreFini(V)) return false;
		const double N = V->nombre();
		return N >= Minimum && N <= ENTIER_SUR_MAX && std::floor(N) == N;
	}
	static bool EstValeurSaine(const hm::Valeur& V, int Profondeur = 0)
	{
		if (Profondeur > PROFONDEUR_MAX) return false;
		if (V.estRien() || V.estBooleen() || V.estTexte()) return true;
		if (V.estNombre()) return std::isfinite(V.nombre());
		if (V.estListe())
		{
			for (const hm::Valeur& E : V.liste()) if (!EstValeurSaine(E, Profondeur + 1)) return false;
			return true;
		}
		if (V.estFiche())
		{
			for (const auto& [K, Val] : V.fiche().champs) { (void)K; if (!EstValeurSaine(Val, Profondeur + 1)) return false; }
			return true;
		}
		return false;
	}

	/** Entre deux états : x, y, z au prorata du temps, rotation par le plus court chemin ; le reste, l'état d'avant. */
	static hm::Valeur Interpoler(const std::vector<FEchantillon>& E, double T)
	{
		if (E.empty()) return hm::Valeur(hm::Fiche{});
		int i = int(E.size()) - 1;
		while (i >= 0 && E[i].H > T) --i;
		if (i < 0) return E[0].D;
		const FEchantillon& A = E[i];
		if (!A.D.estFiche()) return hm::Valeur(hm::Fiche{});
		if (i + 1 >= int(E.size()) || E[i + 1].H <= A.H) return A.D;
		const FEchantillon& B = E[i + 1];
		if (!B.D.estFiche()) return A.D;
		const double Denom = B.H - A.H;
		if (!std::isfinite(Denom) || Denom <= 0.0) return A.D;
		const double F = FMath::Clamp((T - A.H) / Denom, 0.0, 1.0);
		hm::Valeur R = A.D;
		hm::Fiche& Rf = R.ficheAChanger();
		for (const char* Cle : { "x", "y", "z" })
		{
			const hm::Valeur* Va = Champ(A.D, Cle);
			const hm::Valeur* Vb = Champ(B.D, Cle);
			if (EstNombreFini(Va) && EstNombreFini(Vb))
			{
				const double Fa = Va->nombre(), Fb = Vb->nombre();
				const double Diff = Fb - Fa;
				const double Melange = std::isfinite(Diff) ? (Fa + Diff * F) : (Fa * (1.0 - F) + Fb * F);
				Rf.place(Cle) = hm::Valeur(std::isfinite(Melange) ? Melange : Fa);
			}
		}
		const hm::Valeur* Ra = Champ(A.D, "rotation");
		const hm::Valeur* Rb = Champ(B.D, "rotation");
		if (EstNombreFini(Ra) && EstNombreFini(Rb))
		{
			const double Fra = Ra->nombre(), Frb = Rb->nombre();
			const double DiffR = Frb - Fra;
			const double Brut = std::isfinite(DiffR) ? DiffR : (std::fmod(Frb, 360.0) - std::fmod(Fra, 360.0));
			const double Ecart = std::fmod(std::fmod(Brut, 360.0) + 540.0, 360.0) - 180.0;
			const double Rot = Fra + Ecart * F;
			Rf.place("rotation") = hm::Valeur(std::isfinite(Rot) ? Rot : (std::fmod(Fra, 360.0) + Ecart * F));
		}
		return R;
	}

	bool AvertiClair = false;
	static bool EstClairDistant(const FString& Url)
	{
		std::string S;
		for (const char C : VersTexte(Url)) S.push_back((C >= 'A' && C <= 'Z') ? char(C + 32) : C);
		std::string Reste;
		if (S.rfind("http://", 0) == 0) Reste = S.substr(7);
		else if (S.rfind("ws://", 0) == 0) Reste = S.substr(5);
		else return false;
		const size_t Barre = Reste.find('/');
		const std::string Autorite = Barre == std::string::npos ? Reste : Reste.substr(0, Barre);
		std::string Hote = Autorite;
		if (!Autorite.empty() && Autorite[0] == '[')
		{
			const size_t Fin = Autorite.find(']');
			Hote = Fin == std::string::npos ? Autorite : Autorite.substr(0, Fin + 1);
		}
		else
		{
			const size_t DeuxPoints = Autorite.find(':');
			if (DeuxPoints != std::string::npos) Hote = Autorite.substr(0, DeuxPoints);
		}
		return Hote != "localhost" && Hote != "127.0.0.1" && Hote != "[::1]";
	}

	FString AdresseSalon(const std::string& Nom) const
	{
		FString Racine = Serveur;
		if (Racine.StartsWith(TEXT("http"))) Racine = TEXT("ws") + Racine.Mid(4);
		Racine.RemoveFromEnd(TEXT("/"));
		// Le nom du salon dans l'adresse : les octets UTF-8 hors des lettres, chiffres et « -_.~ » en %XX.
		FString Code;
		for (const unsigned char C : Nom)
		{
			if ((C >= 'a' && C <= 'z') || (C >= 'A' && C <= 'Z') || (C >= '0' && C <= '9') || C == '-' || C == '_' || C == '.' || C == '~') Code.AppendChar(TCHAR(C));
			else Code += FString::Printf(TEXT("%%%02X"), unsigned(C));
		}
		return Racine + TEXT("/humalis/salons/") + Code;
	}

	void EnvoyerTexte(const hm::Valeur& Objet)
	{
		if (Ws.IsValid() && Ouvert && !Jeton.estRien()) Ws->Send(VersFString(Json(Objet)));
	}

	void Remettre()
	{
		EntreeEnvoyee = false;
		Jeton = hm::Valeur();
		Code.clear();
		Refus = hm::Valeur();
		Recu = 0.0;
		Numero = 0.0;
		File.clear();
		Partage = hm::Valeur();
		PartageTexte.clear();
		Essais = 0;
		Decalage = INFINITY;
		Affiche = -INFINITY;
		ProchainEnvoi = INFINITY;
		Relance = -1.0;
		Vus.clear();
		Tampons.clear();
		Infos.clear();
		OrdreInfos.clear();
		Connecte = false;
		JoueursSalon = hm::Valeur(hm::Liste{});
	}

	void Ouvrir(const hm::Valeur& LaDemande)
	{
		Demande = LaDemande;
		EntreeEnvoyee = false;
		Ouvert = false;
		Recus.Reset();
		Fermeture.reset();
		DetacherSocket();
		if (Ws.IsValid()) Ws->Close();
		if (!AvertiClair && EstClairDistant(Serveur))
		{
			AvertiClair = true;
			UE_LOG(LogHumalis, Warning, TEXT("Connexion WebSocket non chiffrée vers « %s » : utilisez https:// (wss://) pour un jeu publié."), *Serveur);
		}
		const int64 Ce = ++NumeroWs;
		Ws = FWebSocketsModule::Get().CreateWebSocket(AdresseSalon(*NomSalon), FString());
		if (!Ws.IsValid()) { Fermeture = std::make_pair(1006, FString()); return; }
		const std::weak_ptr<bool> Vie(Vivant);
		Ws->OnConnected().AddLambda([this, Ce, Vie]() {
			auto V = Vie.lock();
			if (!V || !*V || Ce != NumeroWs) return;
			Ouvert = true;
		});
		Ws->OnMessage().AddLambda([this, Ce, Vie](const FString& Texte) {
			auto V = Vie.lock();
			if (!V || !*V || Ce != NumeroWs) return;
			if (Texte.Len() > TAILLE_TRAME_MAX || Recus.Num() >= TRAMES_RECUES_MAX) return;
			Recus.Add(Texte);
		});
		Ws->OnClosed().AddLambda([this, Ce, Vie](int32 CodeFermeture, const FString& Raison, bool) {
			auto V = Vie.lock();
			if (!V || !*V || Ce != NumeroWs) return;
			Fermeture = std::make_pair(CodeFermeture, Raison);
		});
		Ws->OnConnectionError().AddLambda([this, Ce, Vie](const FString&) {
			auto V = Vie.lock();
			if (!V || !*V || Ce != NumeroWs) return;
			Fermeture = std::make_pair(1006, FString());
		});
		Ws->Connect();
	}

	void Accuser(const hm::Valeur* A)
	{
		if (!EstNumero(A, 0.0)) return;
		const double Seuil = A->nombre();
		hm::Liste Gardes;
		for (const hm::Valeur& M : File) if (Nb(M, "s") > Seuil) Gardes.push_back(M);
		File = Gardes;
	}

	void Recevoir(const hm::Valeur& M)
	{
		if (!M.estFiche()) return;
		const hm::Valeur* TVal = Champ(M, "t");
		if (!TVal || !TVal->estTexte()) return;
		const std::string& T = TVal->texte();
		if (T == "entre")
		{
			const hm::Valeur* JVal = Champ(M, "jeton");
			if (!JVal || !JVal->estTexte() || JVal->texte().empty() || JVal->texte().size() >= 2048) return;
			Jeton = *JVal;
			const hm::Valeur* CVal = Champ(M, "code");
			Code = (CVal && CVal->estTexte() && CVal->texte().size() <= 64) ? CVal->texte() : std::string();
			const hm::Valeur* CadVal = Champ(M, "cadence");
			Cadence = (EstNombreFini(CadVal) && CadVal->nombre() > 0.0) ? FMath::Clamp(CadVal->nombre(), 1.0, 120.0) : 20.0;
			Essais = 0;
			if (Recu == 0.0)
			{
				const hm::Valeur* S0 = Champ(M, "s");
				Recu = EstNumero(S0, 0.0) ? S0->nombre() : 0.0;
			}
			Accuser(Champ(M, "a"));
			if (Ws.IsValid() && Ouvert) for (const hm::Valeur& Ev : File) Ws->Send(VersFString(Json(Ev)));
			Connecte = true;
			ProchainEnvoi = MaintenantMs() + std::round(1000.0 / Cadence);
			if (Attente) { Attente = false; RaisonAttente.reset(); }
		}
		else if (T == "etats")
		{
			const hm::Valeur* HVal = Champ(M, "h");
			const hm::Valeur* J = Champ(M, "j");
			if (!Connecte || !EstHorodatage(HVal) || !J || !J->estListe()) return;
			const double H = HVal->nombre();
			const double Local = MaintenantMs();
			const double Ecart = Local - H;
			if (!std::isfinite(Decalage) || std::fabs(Ecart - Decalage) > SAUT_HORLOGE_MAX)
			{
				Decalage = Ecart;
				Affiche = Local - Decalage - RETARD;
			}
			else
			{
				Decalage = Ecart < Decalage ? Ecart : std::min(Ecart, Decalage + REMONTEE);
			}
			std::set<std::string> Presents;
			const size_t LimiteJ = std::min<size_t>(J->liste().size(), size_t(JOUEURS_MAX));
			for (size_t Idx = 0; Idx < LimiteJ; ++Idx)
			{
				const hm::Valeur& Un = J->liste()[Idx];
				if (!Un.estFiche()) continue;
				const hm::Valeur* IdVal = Champ(Un, "id");
				if (!IdVal || !IdVal->estTexte() || IdVal->texte().empty() || IdVal->texte().size() > 128) continue;
				const std::string& Id = IdVal->texte();
				const hm::Valeur* DVal = Champ(Un, "d");
				const hm::Valeur D = DVal ? *DVal : hm::Valeur(hm::Fiche{});
				if (!D.estFiche() || !EstValeurSaine(D)) continue;
				Presents.insert(Id);
				std::vector<FEchantillon>& Tampon = Tampons[Id];
				Tampon.push_back({ H, D });
				if (Tampon.size() > 64) Tampon.erase(Tampon.begin(), Tampon.begin() + (Tampon.size() - 64));
				if (!Infos.count(Id)) OrdreInfos.push_back(Id);
				const hm::Valeur* NomVal = Champ(Un, "nom");
				const hm::Valeur* LatVal = Champ(Un, "latence");
				const hm::Valeur* ConnVal = Champ(Un, "connecte");
				Infos[Id] = hm::Valeur(hm::Fiche{
					{ "id", *IdVal },
					{ "nom", (NomVal && NomVal->estTexte()) ? hm::Valeur(Borner(NomVal->texte(), 80)) : hm::Valeur("") },
					{ "latence", EstNombreFini(LatVal) ? hm::Valeur(std::max(0.0, std::round(LatVal->nombre()))) : hm::Valeur(0.0) },
					{ "connecte", (ConnVal && ConnVal->estBooleen()) ? *ConnVal : hm::Valeur(true) },
				});
			}
			for (auto It = OrdreInfos.begin(); It != OrdreInfos.end();)
			{
				if (!Presents.count(*It)) { Infos.erase(*It); Tampons.erase(*It); It = OrdreInfos.erase(It); }
				else ++It;
			}
			Accuser(Champ(M, "a"));
		}
		else if (T == "ev")
		{
			const hm::Valeur* SVal = Champ(M, "s");
			const hm::Valeur* NVal = Champ(M, "n");
			if (!Connecte || !EstNumero(SVal, 1.0) || !NVal || !NVal->estTexte() || NVal->texte().empty() || NVal->texte().size() > 128) return;
			const hm::Valeur* DVal = Champ(M, "d");
			const hm::Valeur D = (!DVal || DVal->estRien()) ? hm::Valeur(hm::Fiche{}) : *DVal;
			if (!D.estFiche() || !EstValeurSaine(D)) return;
			const double Sev = SVal->nombre();
			if (Sev <= Recu) return;
			Recu = Sev;
			const hm::Valeur* DeVal = Champ(M, "de");
			const std::string De = (DeVal && DeVal->estTexte() && DeVal->texte().size() <= 128) ? DeVal->texte() : std::string();
			const hm::Valeur EvNorm(hm::Fiche{ { "n", *NVal }, { "d", D }, { "de", hm::Valeur(De) } });
			if (Attente || DansSalonEntrer)
			{
				if (EvenementsEnAttente.size() < 256) EvenementsEnAttente.push_back(EvNorm);
				return;
			}
			JouerEvenement(EvNorm);
		}
		else if (T == "ping")
		{
			const hm::Valeur* HVal = Champ(M, "h");
			if (Connecte && EstHorodatage(HVal))
			{
				EnvoyerTexte(hm::Valeur(hm::Fiche{ { "t", hm::Valeur("pong") }, { "h", hm::Valeur(HVal->nombre()) } }));
			}
		}
		else if (T == "refus")
		{
			const hm::Valeur* RVal = Champ(M, "raison");
			const std::string R = (RVal && RVal->estTexte()) ? Borner(RVal->texte(), 512) : std::string();
			Refus = hm::Valeur(hm::Fiche{ { "raison", hm::Valeur(R) } });
		}
	}

	void JouerEvenement(const hm::Valeur& M)
	{
		const hm::Valeur Avant = Courant;
		Courant = M;
		const std::string Nom = Tx(M, "n");
		Jouer([&] { Logique.evenement_salon(Nom); Logique.calculer(); Logique.garder(); });
		Courant = Avant;
	}

	void Fermer(int32 CodeFermeture, const FString& RaisonFermeture)
	{
		DetacherSocket();
		Ws.Reset();
		Ouvert = false;
		Connecte = false;
		static const int32 DEFINITIFS[] = { 1008, 1009, 4001, 4002, 4003, 4004, 4005 };
		bool Definitif = SalonFini || !Refus.estRien() || Jeton.estRien();
		for (const int32 D : DEFINITIFS) if (CodeFermeture == D) Definitif = true;
		if (Definitif)
		{
			std::string Raison;
			if (!Refus.estRien()) Raison = Tx(Refus, "raison");
			else if (!Jeton.estRien()) Raison = RaisonFermeture.IsEmpty() ? std::string("le salon a fermé la connexion") : VersTexte(RaisonFermeture);
			else Raison = "le serveur des salons ne répond pas";
			const bool Attendait = Attente;
			Remettre();
			NomSalon.reset();
			SalonFini = true;
			if (Attendait) { Attente = false; RaisonAttente = Raison; }
			return;
		}
		// Une coupure : on revient avec le jeton, 0,5 s puis 1 s, 2 s, puis toutes les 5 s (le serveur garde la place 15 s).
		static const double RELANCES[] = { 500.0, 1000.0, 2000.0 };
		const double Delai = Essais < 3 ? RELANCES[Essais] : 5000.0;
		++Essais;
		Relance = MaintenantMs() + Delai;
	}

	void EnvoyerEtat()
	{
		if (Partage.estRien()) return;
		const std::string Texte = Json(Partage);
		const double M = MaintenantMs();
		if (Texte == PartageTexte && M - DernierEnvoi < 1000.0) return;
		PartageTexte = Texte;
		DernierEnvoi = M;
		EnvoyerTexte(hm::Valeur(hm::Fiche{ { "t", hm::Valeur("etat") }, { "d", Partage } }));
	}

	/** À chaque pas : les messages reçus, l'état partagé à la cadence du salon, les autres joueurs lissés. */
	void AvancerSalon()
	{
		const std::shared_ptr<bool> Vie = Vivant;
		if (!Attente && !DansSalonEntrer && !EvenementsEnAttente.empty())
		{
			std::vector<hm::Valeur> Liste;
			Liste.swap(EvenementsEnAttente);
			for (const hm::Valeur& M : Liste)
			{
				JouerEvenement(M);
				if (!*Vie || Fini || Arrete || !NomSalon) break;
			}
			if (!*Vie || Fini || Arrete) return;
		}
		const double M = MaintenantMs();
		if (Relance >= 0.0 && M >= Relance && NomSalon)
		{
			Relance = -1.0;
			Ouvrir(hm::Valeur(hm::Fiche{ { "reprise", hm::Valeur(hm::Fiche{ { "jeton", Jeton }, { "recu", hm::Valeur(Recu) } }) } }));
		}
		if (Ws.IsValid())
		{
			if (Ouvert && !EntreeEnvoyee)
			{
				EntreeEnvoyee = true;
				hm::Valeur Entree(hm::Fiche{ { "t", hm::Valeur("entrer") } });
				if (Demande.estFiche()) for (const auto& [K, V] : Demande.fiche().champs) Entree.ficheAChanger().place(K) = V;
				Ws->Send(VersFString(Json(Entree)));
				if (!*Vie || Fini || Arrete) return;
			}
			TArray<FString> Lus;
			Lus = MoveTemp(Recus);
			Recus.Reset();
			const int64 AvantWs = NumeroWs;
			const bool AvantSalon = NomSalon.has_value();
			for (const FString& Texte : Lus)
			{
				// Un message mal formé, trop imbriqué ou trop gros (relayé par le serveur depuis un autre joueur) est ignoré.
				try { Recevoir(hm::lire_json(hm::Valeur(VersTexte(Texte)))); }
				catch (const hm::Erreur&) {}
				catch (const std::exception&) {}
				if (!*Vie || Fini || Arrete || NumeroWs != AvantWs || NomSalon.has_value() != AvantSalon) return;
			}
			if (Fermeture) { const auto F = *Fermeture; Fermeture.reset(); Fermer(F.first, F.second); }
			if (!*Vie || Fini || Arrete) return;
		}
		if (Connecte && M >= ProchainEnvoi)
		{
			ProchainEnvoi = M + std::round(1000.0 / Cadence);
			EnvoyerEtat();
		}
		Image(M);
	}

	void Image(double M)
	{
		if (!std::isfinite(Decalage)) return;
		Affiche = std::max(Affiche, M - Decalage - RETARD);
		const double T = Affiche;
		hm::Liste Liste;
		for (const std::string& Id : OrdreInfos)
		{
			std::vector<FEchantillon>& Tampon = Tampons[Id];
			while (Tampon.size() > 2 && Tampon[1].H <= T - 1000.0) Tampon.erase(Tampon.begin());
			hm::Valeur J = Interpoler(Tampon, T);
			if (!J.estFiche()) J = hm::Valeur(hm::Fiche{});
			for (const auto& [K, V] : Infos[Id].fiche().champs) J.ficheAChanger().place(K) = V;
			Liste.push_back(J);
		}
		const hm::Valeur Nouveaux(Liste);
		const std::string Texte = Json(Nouveaux);
		if (Texte != Vus) { Vus = Texte; JoueursSalon = Nouveaux; }
	}

	void salon_entrer(const std::string& Nom, const std::string& Mode, const hm::Valeur& CodeSalon) override
	{
		const std::shared_ptr<bool> Vie = Vivant;
		if (NomSalon) salon_quitter();
		if (!*Vie || Fini) return;
		NomSalon = Nom;
		SalonFini = false;
		Attente = true;
		RaisonAttente.reset();
		hm::Valeur LaDemande(hm::Fiche{ { "mode", hm::Valeur(Mode) } });
		if (Mode == "code") LaDemande.ficheAChanger().place("code") = hm::Valeur(hm::en_texte(CodeSalon));
		DansSalonEntrer = true;
		Ouvrir(LaDemande);
		// Entrer attend la réponse du serveur (10 s au plus) : le module WebSockets d'Unreal livre ses messages par le
		// ticker du moteur, avancé ici le temps de l'attente.
		const double Limite = FPlatformTime::Seconds() + 10.0;
		while (*Vie && !Fini && Attente && FPlatformTime::Seconds() < Limite)
		{
			FTSBackgroundableTicker::GetCoreTicker().Tick(0.01f);
			if (!*Vie || Fini) throw FFinPartie{};
			AvancerSalon();
			if (!*Vie || Fini) throw FFinPartie{};
			if (Attente) FPlatformProcess::Sleep(0.01f);
		}
		if (!*Vie || Fini) throw FFinPartie{};
		DansSalonEntrer = false;
		if (Attente)
		{
			Attente = false;
			SalonFini = true;
			DetacherSocket();
			if (Ws.IsValid()) Ws->Close();
			Ws.Reset();
			Remettre();
			NomSalon.reset();
			hm::erreur("le serveur des salons ne répond pas");
		}
		if (RaisonAttente) { const std::string R = *RaisonAttente; RaisonAttente.reset(); hm::erreur(R); }
		UE_LOG(LogHumalis, Display, TEXT("Humalis : salon « %s » rejoint (code %s)."), *VersFString(Nom), *VersFString(Code));
	}

	void salon_quitter() override
	{
		if (!NomSalon) return;
		SalonFini = true;
		if (Ws.IsValid() && Ouvert) Ws->Send(TEXT("{\"t\":\"quitter\"}"));
		DetacherSocket();
		if (Ws.IsValid()) Ws->Close(1000);
		Ws.Reset();
		Remettre();
		EvenementsEnAttente.clear();
		NomSalon.reset();
		Attente = false;
		DansSalonEntrer = false;
	}

	void DansUnSalon(const char* Phrase) const
	{
		if (!NomSalon) hm::erreur(std::string("« ") + Phrase + " » : rejoignez un salon d'abord.");
	}

	void salon_partager(const hm::Valeur& Fiche) override
	{
		DansUnSalon("partager … avec le salon");
		if (!Fiche.estFiche()) hm::erreur("« partager … avec le salon » attend une fiche.");
		if (Json(Fiche).size() > 4 * 1024) hm::erreur("la fiche partagée dépasse 4 Kio : partagez seulement ce que les autres doivent voir.");
		Partage = Fiche;
	}

	void salon_envoyer(const std::string& Nom, const hm::Valeur& Valeur) override
	{
		DansUnSalon("envoyer evenement … au salon");
		Numero += 1.0;
		const hm::Valeur Ev(hm::Fiche{ { "t", hm::Valeur("ev") }, { "n", hm::Valeur(Nom) }, { "d", Valeur.estRien() ? hm::Valeur(hm::Fiche{}) : Valeur }, { "s", hm::Valeur(Numero) } });
		if (Json(Ev).size() > 16 * 1024) { Numero -= 1.0; hm::erreur("l'événement « " + Nom + " » dépasse 16 Kio."); }
		if (File.size() >= FILE_MAX) File.erase(File.begin());
		File.push_back(Ev);
		if (Ws.IsValid() && Ouvert && !Jeton.estRien()) Ws->Send(VersFString(Json(Ev)));
	}

	hm::Valeur salon_joueurs() override { return JoueursSalon; }
	bool salon_connecte() override { return Connecte; }
	std::string salon_code() override { return Code; }
	hm::Valeur salon_evenement() override { const hm::Valeur* D = Champ(Courant, "d"); return D ? *D : hm::Valeur(hm::Fiche{}); }
	std::string salon_expediteur() override { const hm::Valeur* De = Champ(Courant, "de"); return De ? hm::en_texte(*De) : std::string(); }
#else
	void salon_entrer(const std::string&, const std::string&, const hm::Valeur&) override { hm::erreur("ce jeu n'a pas de salon"); }
	void salon_quitter() override {}
	void salon_partager(const hm::Valeur&) override {}
	void salon_envoyer(const std::string&, const hm::Valeur&) override {}
	hm::Valeur salon_joueurs() override { return hm::Valeur(hm::Liste{}); }
	bool salon_connecte() override { return false; }
	std::string salon_code() override { return std::string(); }
	hm::Valeur salon_evenement() override { return hm::Valeur(hm::Fiche{}); }
	std::string salon_expediteur() override { return std::string(); }
	void AvancerSalon() {}
#endif

	// ─── Les champs de l'interface et la mémoire ───

	hm::Valeur champ(const std::string& Id) override
	{
		auto It = ChampsSaisis.find(Id);
		return It == ChampsSaisis.end() ? hm::Valeur("") : It->second;
	}
	void remplir_champ(const std::string& Id, const hm::Valeur& V) override { ChampsSaisis[Id] = V.estRien() ? hm::Valeur("") : V; }

	/** La sauvegarde d'Unreal : une seule place (« Humalis »), relue au premier besoin. */
	UHumalisSauvegarde& LaSauvegarde()
	{
		if (!Sauvegarde)
		{
			Sauvegarde = Cast<UHumalisSauvegarde>(UGameplayStatics::LoadGameFromSlot(TEXT("Humalis"), 0));
			if (!Sauvegarde) Sauvegarde = Cast<UHumalisSauvegarde>(UGameplayStatics::CreateSaveGameObject(UHumalisSauvegarde::StaticClass()));
			if (Sauvegarde) if (AHumalisJeu* J = Jeu.Get()) J->Gardes.Add(Sauvegarde);
		}
		return *Sauvegarde;
	}
	bool Enregistrer() { return UGameplayStatics::SaveGameToSlot(&LaSauvegarde(), TEXT("Humalis"), 0); }

	static constexpr int PROFONDEUR_MEMOIRE_MAX = 64;
	static constexpr size_t TAILLE_MEMOIRE_MAX = 4 * 1024 * 1024;

	static std::optional<hm::Valeur> ValeurJsonSaine(const hm::Valeur& V, int Profondeur = 0)
	{
		if (Profondeur > PROFONDEUR_MEMOIRE_MAX) return std::nullopt;
		if (V.estRien() || V.estBooleen() || V.estTexte()) return V;
		if (V.estNombre()) return std::isfinite(V.nombre()) ? std::optional<hm::Valeur>(V) : std::nullopt;
		if (V.estListe())
		{
			hm::Liste R;
			R.reserve(V.liste().size());
			for (const hm::Valeur& E : V.liste())
			{
				auto S = ValeurJsonSaine(E, Profondeur + 1);
				if (!S) return std::nullopt;
				R.push_back(*S);
			}
			return hm::Valeur(std::move(R));
		}
		if (V.estFiche())
		{
			hm::Fiche F;
			for (const auto& [K, Val] : V.fiche().champs)
			{
				auto S = ValeurJsonSaine(Val, Profondeur + 1);
				if (!S) return std::nullopt;
				F.place(K) = *S;
			}
			return hm::Valeur(std::move(F));
		}
		return std::nullopt;
	}

	static std::optional<hm::Valeur> NormaliserMemoire(const hm::Valeur& V, const hm::Valeur& Modele, int Profondeur = 0)
	{
		if (Profondeur > PROFONDEUR_MEMOIRE_MAX) return std::nullopt;
		if (Modele.estNombre()) return (V.estNombre() && std::isfinite(V.nombre())) ? std::optional<hm::Valeur>(V) : std::nullopt;
		if (Modele.estTexte()) return V.estTexte() ? std::optional<hm::Valeur>(V) : std::nullopt;
		if (Modele.estBooleen()) return V.estBooleen() ? std::optional<hm::Valeur>(V) : std::nullopt;
		if (Modele.estListe())
		{
			if (!V.estListe()) return std::nullopt;
			hm::Liste R;
			R.reserve(V.liste().size());
			const hm::Valeur* ModeleEl = Modele.liste().empty() ? nullptr : &Modele.liste()[0];
			for (const hm::Valeur& El : V.liste())
			{
				auto N = ModeleEl ? NormaliserMemoire(El, *ModeleEl, Profondeur + 1) : ValeurJsonSaine(El, Profondeur + 1);
				if (!N) return std::nullopt;
				R.push_back(*N);
			}
			return hm::Valeur(std::move(R));
		}
		if (Modele.estFiche())
		{
			if (!V.estFiche()) return std::nullopt;
			hm::Fiche Res;
			for (const auto& [K, Def] : Modele.fiche().champs)
			{
				const hm::Valeur* Val = V.fiche().trouver(K);
				if (!Val) { Res.place(K) = Def; continue; }
				auto N = NormaliserMemoire(*Val, Def, Profondeur + 1);
				if (!N) return std::nullopt;
				Res.place(K) = *N;
			}
			for (const auto& [K, Val] : V.fiche().champs)
			{
				if (Res.trouver(K)) continue;
				auto S = ValeurJsonSaine(Val, Profondeur + 1);
				if (!S) return std::nullopt;
				Res.place(K) = *S;
			}
			return hm::Valeur(std::move(Res));
		}
		if (Modele.estRien()) return V.estRien() ? std::optional<hm::Valeur>(V) : ValeurJsonSaine(V, Profondeur + 1);
		return std::nullopt;
	}

	hm::Valeur lire_memoire(const std::string& Cle, const hm::Valeur& Defaut) override
	{
		const FString* Texte = LaSauvegarde().Entrees.Find(TEXT("memoire:") + VersFString(Cle));
		if (!Texte || Texte->Len() > int32(TAILLE_MEMOIRE_MAX)) return Defaut;
		try
		{
			const hm::Valeur Lu = hm::lire_json(hm::Valeur(VersTexte(*Texte)));
			const std::optional<hm::Valeur> Norm = NormaliserMemoire(Lu, Defaut, 0);
			return Norm ? *Norm : Defaut;
		}
		catch (const hm::Erreur&) { return Defaut; }
	}
	std::set<std::string> MemoiresTropGrandes;
	void garder_memoire(const std::string& Cle, const hm::Valeur& V) override
	{
		const std::string S = hm::en_json(V);
		if (S.size() > TAILLE_MEMOIRE_MAX)
		{
			// Gardée à chaque calcul : dit une seule fois par variable, comme dans un jeu Godot.
			if (MemoiresTropGrandes.insert(Cle).second) UE_LOG(LogHumalis, Warning, TEXT("Humalis : la variable mémorisée « %s » dépasse 4 Mio : ses derniers changements ne sont pas gardés (une grande partie se range avec « sauvegarder … dans la partie … »)."), *VersFString(Cle));
			return;
		}
		const FString Texte = VersFString(S);
		FString& Place = LaSauvegarde().Entrees.FindOrAdd(TEXT("memoire:") + VersFString(Cle));
		if (Place == Texte) return;
		Place = Texte;
		Enregistrer();
	}

	/** Les parties et les succès (hm::Stockage) dans la même sauvegarde. */
	struct FStockageUnreal final : hm::Stockage
	{
		explicit FStockageUnreal(FMoteurHumalis& M) : Moteur(M) {}
		FMoteurHumalis& Moteur;
		bool ecrire(const std::string& Cle, const std::string& Contenu) override
		{
			if (Contenu.size() > TAILLE_MEMOIRE_MAX) return false;
			Moteur.LaSauvegarde().Entrees.Add(VersFString(Cle), VersFString(Contenu));
			return Moteur.Enregistrer();
		}
		std::optional<std::string> lire(const std::string& Cle) override
		{
			const FString* T = Moteur.LaSauvegarde().Entrees.Find(VersFString(Cle));
			if (!T || T->Len() > int32(TAILLE_MEMOIRE_MAX)) return std::nullopt;
			return VersTexte(*T);
		}
		bool supprimer(const std::string& Cle) override { Moteur.LaSauvegarde().Entrees.Remove(VersFString(Cle)); return Moteur.Enregistrer(); }
		std::vector<std::string> lister() override
		{
			std::vector<std::string> R;
			for (const auto& Paire : Moteur.LaSauvegarde().Entrees) if (!Paire.Key.StartsWith(TEXT("memoire:"))) R.push_back(VersTexte(Paire.Key));
			return R;
		}
	};

	// ─── La scène : les formes accordées avec des acteurs ───

	UMaterialInterface* Materiau(const FString& Chemin)
	{
		if (TObjectPtr<UMaterialInterface>* Deja = Materiaux.Find(Chemin)) return *Deja;
		UMaterialInterface* M = LoadObject<UMaterialInterface>(nullptr, *Chemin);
		Materiaux.Add(Chemin, M);
		if (M) if (AHumalisJeu* J = Jeu.Get()) J->Gardes.Add(M);
		return M;
	}

	const TArray<TObjectPtr<UStaticMesh>>& MaillagesDe(const FString& Dossier)
	{
		if (const TArray<TObjectPtr<UStaticMesh>>* Deja = Modeles.Find(Dossier)) return *Deja;
		TArray<TObjectPtr<UStaticMesh>>& Liste = Modeles.Add(Dossier);
		IAssetRegistry& Registre = FModuleManager::LoadModuleChecked<FAssetRegistryModule>(TEXT("AssetRegistry")).Get();
		TArray<FAssetData> Actifs;
		Registre.GetAssetsByPath(FName(*Dossier), Actifs, true);
		AHumalisJeu* J = Jeu.Get();
		for (const FAssetData& Actif : Actifs)
		{
			if (UStaticMesh* M = Cast<UStaticMesh>(Actif.GetAsset())) { Liste.Add(M); if (J) J->Gardes.Add(M); }
		}
		if (Liste.Num() == 0) UE_LOG(LogHumalis, Warning, TEXT("Humalis : aucun maillage dans %s (lancez construire.sh pour importer le modèle)."), *Dossier);
		return Liste;
	}

	/** Les maillages squelettiques et les animations d'un modèle importé (Interchange les range dans son dossier). */
	struct FAnimesHumalis { TArray<TObjectPtr<USkeletalMesh>> Squelettes; TArray<TObjectPtr<UAnimSequence>> Animations; };
	TMap<FString, FAnimesHumalis> Animes;

	const FAnimesHumalis& AnimesDe(const FString& Dossier)
	{
		if (const FAnimesHumalis* Deja = Animes.Find(Dossier)) return *Deja;
		FAnimesHumalis& A = Animes.Add(Dossier);
		IAssetRegistry& Registre = FModuleManager::LoadModuleChecked<FAssetRegistryModule>(TEXT("AssetRegistry")).Get();
		TArray<FAssetData> Actifs;
		Registre.GetAssetsByPath(FName(*Dossier), Actifs, true);
		AHumalisJeu* J = Jeu.Get();
		for (const FAssetData& Actif : Actifs)
		{
			const FTopLevelAssetPath Classe = Actif.AssetClassPath;
			if (Classe == USkeletalMesh::StaticClass()->GetClassPathName()) { if (USkeletalMesh* M = Cast<USkeletalMesh>(Actif.GetAsset())) { A.Squelettes.Add(M); if (J) J->Gardes.Add(M); } }
			else if (Classe == UAnimSequence::StaticClass()->GetClassPathName()) { if (UAnimSequence* S = Cast<UAnimSequence>(Actif.GetAsset())) { A.Animations.Add(S); if (J) J->Gardes.Add(S); } }
		}
		return A;
	}

	/** Tout le modèle : ses maillages fixes, et ses maillages squelettiques (qui jouent son animation). */
	void AjouterModele(AActor* A, const FString& Dossier, USceneComponent* Parent, double Echelle)
	{
		for (UStaticMesh* M : MaillagesDe(Dossier)) if (UStaticMeshComponent* C = AjouterMaillage(A, M, Parent)) C->SetRelativeScale3D(FVector(Echelle));
		for (USkeletalMesh* M : AnimesDe(Dossier).Squelettes)
		{
			USkeletalMeshComponent* C = NewObject<USkeletalMeshComponent>(A);
			C->SetSkeletalMesh(M);
			C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			C->SetupAttachment(Parent);
			C->SetRelativeScale3D(FVector(Echelle));
			C->RegisterComponent();
		}
	}

	/** L'animation que demande la fiche (« avec animation "rouler" »), sa vitesse, en boucle ou une fois. */
	TSet<FString> AnimationsDites;
	void Animer(AActor* A, const hm::Valeur& F)
	{
		if (!A) return;
		TArray<USkeletalMeshComponent*> Peaux;
		A->GetComponents<USkeletalMeshComponent>(Peaux);
		if (Peaux.Num() == 0) return;
		const FString Voulue = VersFString(Tx(F, "animation"));
		const FString Dossier = VersFString(Tx(F, "modele"));
		const float Vitesse = EnFloat(Nb(F, "vitesse_animation", 1.0));
		const bool Boucle = !Oui(F, "sans_boucle");
		for (USkeletalMeshComponent* Peau : Peaux)
		{
			if (Voulue.IsEmpty()) { if (Peau->IsPlaying()) Peau->Stop(); continue; }
			const FName Marque(*(TEXT("HumalisAnimation:") + Voulue));
			if (Peau->ComponentHasTag(Marque)) { Peau->SetPlayRate(Vitesse); continue; }
			// L'animation du même squelette : celle dont le nom contient le nom demandé, sinon la seule (Interchange nomme
			// « <modèle>_Anim » l'unique animation d'un .glb).
			TArray<UAnimSequence*> DuSquelette;
			for (UAnimSequence* S : AnimesDe(Dossier).Animations) if (Peau->GetSkeletalMeshAsset() && S->GetSkeleton() == Peau->GetSkeletalMeshAsset()->GetSkeleton()) DuSquelette.Add(S);
			UAnimSequence* Choisie = nullptr;
			for (UAnimSequence* S : DuSquelette) if (S->GetName().Contains(Voulue, ESearchCase::IgnoreCase)) { Choisie = S; break; }
			if (!Choisie && DuSquelette.Num() == 1) Choisie = DuSquelette[0];
			if (!Choisie)
			{
				const FString Message = FString::Printf(TEXT("Humalis : le modèle %s n'a pas d'animation « %s »."), *Dossier, *Voulue);
				if (!AnimationsDites.Contains(Message)) { AnimationsDites.Add(Message); UE_LOG(LogHumalis, Warning, TEXT("%s"), *Message); }
				continue;
			}
			Peau->ComponentTags.RemoveAll([](const FName& T) { return T.ToString().StartsWith(TEXT("HumalisAnimation:")); });
			Peau->ComponentTags.Add(Marque);
			Peau->PlayAnimation(Choisie, Boucle);
			Peau->SetPlayRate(Vitesse);
			UE_LOG(LogHumalis, Display, TEXT("Humalis : animation %s jouée sur %s."), *Choisie->GetName(), *Peau->GetSkeletalMeshAsset()->GetName());
		}
	}

	// ─── Le ciel, le brouillard et l'eau du niveau, quand une valeur change ───

	TMap<FString, FString> NiveauVu;
	TMap<FString, TWeakObjectPtr<AActor>> Eaux;

	/** Le script d'éditeur a posé la forme avec sa valeur de départ : le jeu ne la touche que lorsqu'elle change. */
	void Niveau(const hm::Valeur& F, const FString& Forme, bool Fixe)
	{
		const FString Cle = VersFString(Tx(F, "cle"));
		const FString Texte = VersFString(hm::en_json(F));
		if (FString* Avant = NiveauVu.Find(Cle))
		{
			if (*Avant == Texte) return;
			*Avant = Texte;
		}
		else
		{
			NiveauVu.Add(Cle, Texte);
			if (Forme == TEXT("eau")) Eaux.Add(Cle, EauDuNiveau(F));
			if (Fixe) return;
		}
		if (Forme == TEXT("ciel")) Ciel(F);
		else if (Forme == TEXT("brouillard")) Brouillard(F);
		else if (Forme == TEXT("eau")) Eau(Cle, F);
		if (!NiveauSuivi.Contains(Cle)) { NiveauSuivi.Add(Cle); UE_LOG(LogHumalis, Display, TEXT("Humalis : « %s » suit la partie (%s)."), *Forme, *Texte); }
	}
	TSet<FString> NiveauSuivi;

	/** Le soleil à l'heure dite, comme le script d'éditeur : il se lève à 6 h à l'est, se couche à 18 h. */
	void Ciel(const hm::Valeur& F)
	{
		if (!Monde) return;
		if (A(F, "heure"))
		{
			const double H = std::fmod(std::fmod(Nb(F, "heure", 12.0), 24.0) + 24.0, 24.0);
			const double An = ((H - 6.0) / 12.0) * UE_DOUBLE_PI;
			const double Vx = std::cos(An), Vy = std::sin(An), Vz = -0.35;
			const double Hauteur = Vy / std::hypot(Vx, Vy, Vz);
			const double Intensite = 3.2 * FMath::Clamp((Hauteur + 0.03) / 0.25, 0.0, 1.0);
			TActorIterator<ADirectionalLight> Soleil(Monde);
			if (Soleil && Soleil->GetLightComponent())
			{
				Soleil->SetActorRotation(DirectionVersUnreal(-Vx, -Vy, -Vz).Rotation());
				Soleil->GetLightComponent()->SetIntensity(float(std::max(0.1, Intensite * 3.0)));
			}
		}
		if (A(F, "nuages"))
		{
			const bool Visibles = Nb(F, "nuages", 0.0) > 0.0;
			TActorIterator<AVolumetricCloud> Nuages(Monde);
			if (Nuages) Nuages->SetActorHiddenInGame(!Visibles);
			else if (Visibles) Monde->SpawnActor<AVolumetricCloud>(FVector::ZeroVector, FRotator::ZeroRotator);
		}
	}

	/** Le brouillard du niveau : son début, sa densité (qui fait la fin), sa couleur. */
	void Brouillard(const hm::Valeur& F)
	{
		if (!Monde) return;
		TActorIterator<AExponentialHeightFog> Lui(Monde);
		AExponentialHeightFog* Brume = Lui ? *Lui : Monde->SpawnActor<AExponentialHeightFog>(FVector::ZeroVector, FRotator::ZeroRotator);
		if (!Brume) return;
		UExponentialHeightFogComponent* C = Brume->GetComponent();
		if (!C) return;
		const double Debut = Nb(F, "debut", 20.0);
		const double Fin = std::max(Debut + 1.0, Nb(F, "fin", 150.0));
		C->SetStartDistance(EnFloat(Debut * CM));
		C->SetFogDensity(float(FMath::Clamp(4.0 / std::max(10.0, Fin - Debut), 0.002, 0.25)));
		if (const hm::Valeur* V = Lu(F, "couleur")) if (auto Lin = Couleur(*V)) C->SetFogInscatteringColor(*Lin);
		C->SetVolumetricFog(Oui(F, "rayons"));
	}

	/** L'eau posée par le script d'éditeur : le plan du moteur à sa place de départ. */
	AActor* EauDuNiveau(const hm::Valeur& F)
	{
		const FVector Ici = VersUnreal(Nb(F, "x"), Nb(F, "y"), Nb(F, "z"));
		for (TActorIterator<AStaticMeshActor> It(Monde); It; ++It)
		{
			const UStaticMesh* M = It->GetStaticMeshComponent() ? It->GetStaticMeshComponent()->GetStaticMesh() : nullptr;
			if (M && M->GetPathName().StartsWith(TEXT("/Engine/BasicShapes/Plane")) && FVector::Dist(It->GetActorLocation(), Ici) < 1.0) return *It;
		}
		return nullptr;
	}

	void Eau(const FString& Cle, const hm::Valeur& F)
	{
		TWeakObjectPtr<AActor>& Plan = Eaux.FindOrAdd(Cle);
		if (!Plan.IsValid())
		{
			// Une eau que le niveau n'a pas : un plan à sa couleur (le matériau d'eau animé est celui du script d'éditeur).
			AActor* Nouveau = NouvelActeur(PlaceDe(F));
			if (!Nouveau) return;
			AjouterMaillage(Nouveau, MaillageMoteur(TEXT("plan")), nullptr);
			if (UStaticMeshComponent* C = Cast<UStaticMeshComponent>(Nouveau->GetRootComponent())) Habiller(C, F);
			Plan = Nouveau;
		}
		const double E = Nb(F, "echelle", 1.0);
		Plan->SetActorTransform(PlaceDe(F));
		Plan->SetActorScale3D(FVector(Nb(F, "profondeur", 10.0) * E, Nb(F, "largeur", 10.0) * E, 1.0));
	}

	/** La matière d'une forme : le matériau de la page, sinon sa couleur sur le matériau de base du moteur. */
	void Habiller(UStaticMeshComponent* C, const hm::Valeur& F)
	{
		const std::string Mat = Tx(F, "materiau");
		if (!Mat.empty())
		{
			if (UMaterialInterface* M = Materiau(VersFString(Mat))) { C->SetMaterial(0, M); return; }
		}
		const hm::Valeur* Coul = Lu(F, "couleur");
		const FLinearColor Teinte = Coul ? Couleur(*Coul).value_or(FLinearColor(0.8f, 0.8f, 0.8f)) : FLinearColor(0.8f, 0.8f, 0.8f);
		UMaterialInstanceDynamic* D = Cast<UMaterialInstanceDynamic>(C->GetMaterial(0));
		if (!D)
		{
			UMaterialInterface* Base = Materiau(TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
			if (!Base) return;
			D = UMaterialInstanceDynamic::Create(Base, C);
			C->SetMaterial(0, D);
		}
		D->SetVectorParameterValue(TEXT("Color"), Teinte);
	}

	/** Le maillage du moteur d'une forme (cube, sphère, plan), à l'échelle de sa fiche (en mètres). */
	static UStaticMesh* MaillageMoteur(const FString& Forme)
	{
		const TCHAR* Chemin = Forme == TEXT("sphere") ? TEXT("/Engine/BasicShapes/Sphere.Sphere") : Forme == TEXT("plan") ? TEXT("/Engine/BasicShapes/Plane.Plane") : TEXT("/Engine/BasicShapes/Cube.Cube");
		return LoadObject<UStaticMesh>(nullptr, Chemin);
	}

	static FVector EchelleMoteur(const FString& Forme, const hm::Valeur& F)
	{
		const double E = Nb(F, "echelle", 1.0);
		if (Forme == TEXT("sphere")) { const double D = Nb(F, "rayon", 1.0) * 2.0 * E; return FVector(D, D, D); }
		if (Forme == TEXT("plan")) return FVector(Nb(F, "profondeur", 1.0) * E, Nb(F, "largeur", 1.0) * E, 1.0);
		return FVector(Nb(F, "profondeur", 1.0) * E, Nb(F, "largeur", 1.0) * E, Nb(F, "hauteur", 1.0) * E);
	}

	AActor* NouvelActeur(const FTransform& Place)
	{
		if (!Monde) return nullptr;
		FActorSpawnParameters P;
		P.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		AActor* A = Monde->SpawnActor<AActor>(AActor::StaticClass(), Place, P);
		return A;
	}

	UStaticMeshComponent* AjouterMaillage(AActor* A, UStaticMesh* M, USceneComponent* Parent)
	{
		if (!A) return nullptr;
		UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(A);
		C->SetStaticMesh(M);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetMobility(EComponentMobility::Movable);
		if (Parent) C->SetupAttachment(Parent);
		else A->SetRootComponent(C);
		C->RegisterComponent();
		return C;
	}

	FTransform PlaceDe(const hm::Valeur& F) const
	{
		const FQuatH Q = QuaternionDe(Nb(F, "rx"), Nb(F, "ry"), Nb(F, "rz"));
		return FTransform(VersUnreal(Q), VersUnreal(Nb(F, "x"), Nb(F, "y"), Nb(F, "z")));
	}

	/** Une forme sans corps (cube, sphère, plan, modèle, lumières, dessin écrit à la main) : posée, puis suivie. */
	void Poser(const hm::Valeur& F)
	{
		const FString Cle = VersFString(Tx(F, "cle"));
		const FString Forme = VersFString(Tx(F, "forme"));
		// La signature : ce qui oblige à recréer l'acteur (le genre, le modèle, la classe jointe).
		const FString Signature = Forme + TEXT("|") + VersFString(Tx(F, "modele")) + TEXT("|") + VersFString(Tx(F, "classe"));
		FPoseHumalis* P = Poses.Find(Cle);
		if (P && (!P->Acteur.IsValid() || P->Signature != Signature))
		{
			if (P->Acteur.IsValid()) P->Acteur->Destroy();
			Poses.Remove(Cle);
			P = nullptr;
		}
		if (!P)
		{
			FPoseHumalis Nouvelle;
			Nouvelle.Forme = Forme;
			Nouvelle.Signature = Signature;
			Nouvelle.Acteur = Creer(F, Forme);
			if (!Nouvelle.Acteur.IsValid()) return;
			P = &Poses.Add(Cle, Nouvelle);
		}
		P->Vu = true;
		Mettre(F, Forme, P->Acteur.Get());
	}

	AActor* Creer(const hm::Valeur& F, const FString& Forme)
	{
		if (!Monde) return nullptr;
		const FTransform Place = PlaceDe(F);
		if (Forme == TEXT("cube") || Forme == TEXT("sphere") || Forme == TEXT("plan"))
		{
			AActor* A = NouvelActeur(Place);
			if (!A) return nullptr;
			AjouterMaillage(A, MaillageMoteur(Forme), nullptr);
			return A;
		}
		if (Forme == TEXT("modele"))
		{
			AActor* A = NouvelActeur(Place);
			if (!A) return nullptr;
			USceneComponent* Racine = NewObject<USceneComponent>(A);
			A->SetRootComponent(Racine);
			Racine->SetMobility(EComponentMobility::Movable);
			Racine->RegisterComponent();
			AjouterModele(A, VersFString(Tx(F, "modele")), Racine, 1.0);
			return A;
		}
		if (Forme == TEXT("lumiere"))
		{
			APointLight* L = Monde->SpawnActor<APointLight>(Place.GetLocation(), FRotator::ZeroRotator);
			if (L && L->GetLightComponent()) L->GetLightComponent()->SetMobility(EComponentMobility::Movable);
			return L;
		}
		if (Forme == TEXT("soleil"))
		{
			ADirectionalLight* L = Monde->SpawnActor<ADirectionalLight>(FVector(0, 0, 500), FRotator::ZeroRotator);
			if (L && L->GetLightComponent()) L->GetLightComponent()->SetMobility(EComponentMobility::Movable);
			return L;
		}
#if HUMALIS_NATIFS
		if (Forme == TEXT("natif"))
		{
			UClass* Classe = HumalisClasseNative(VersFString(Tx(F, "nom")));
			if (!Classe) return nullptr;
			FActorSpawnParameters Parametres;
			Parametres.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
			AActor* A = Monde->SpawnActor<AActor>(Classe, Place, Parametres);
			if (A) ReglerNatif(A, F);
			return A;
		}
#endif
		return nullptr;
	}

#if HUMALIS_NATIFS
	/** Les réglages de la scène (« avec hauteur des vagues 0,5 ») renseignent les UPROPERTY du même nom. */
	static FString NomDePropriete(const std::string& Reglage)
	{
		FString R;
		bool Majuscule = true;
		for (const TCHAR C : VersFString(Reglage))
		{
			if (!FChar::IsAlnum(C)) { Majuscule = true; continue; }
			R.AppendChar(Majuscule ? FChar::ToUpper(C) : C);
			Majuscule = false;
		}
		return R;
	}

	void ReglerNatif(AActor* A, const hm::Valeur& F)
	{
		const hm::Valeur* Reglages = Lu(F, "reglages");
		if (!Reglages || !Reglages->estFiche()) return;
		for (const auto& [Nom, V] : Reglages->fiche().champs)
		{
			const FString Propriete = NomDePropriete(Nom);
			FProperty* P = A->GetClass()->FindPropertyByName(FName(*Propriete));
			if (!P) continue;
			void* Adresse = P->ContainerPtrToValuePtr<void>(A);
			if (FDoubleProperty* D = CastField<FDoubleProperty>(P)) D->SetPropertyValue(Adresse, hm::nombre_ou(V, 0.0));
			else if (FFloatProperty* Fl = CastField<FFloatProperty>(P)) Fl->SetPropertyValue(Adresse, EnFloat(hm::nombre_ou(V, 0.0)));
			else if (FIntProperty* I = CastField<FIntProperty>(P)) I->SetPropertyValue(Adresse, EnInt32(hm::nombre_ou(V, 0.0)));
			else if (FBoolProperty* B = CastField<FBoolProperty>(P)) B->SetPropertyValue(Adresse, V.estBooleen() && V.booleen());
			else if (FStrProperty* S = CastField<FStrProperty>(P)) S->SetPropertyValue(Adresse, VersFString(hm::en_texte(V)));
			else continue;
			UE_LOG(LogHumalis, Display, TEXT("Humalis : %s.%s = %s"), *A->GetClass()->GetName(), *Propriete, *VersFString(hm::en_texte(V)));
		}
	}
#endif

	void Mettre(const hm::Valeur& F, const FString& Forme, AActor* A)
	{
		if (Forme == TEXT("cube") || Forme == TEXT("sphere") || Forme == TEXT("plan"))
		{
			A->SetActorTransform(PlaceDe(F));
			A->SetActorScale3D(EchelleMoteur(Forme, F));
			if (UStaticMeshComponent* C = Cast<UStaticMeshComponent>(A->GetRootComponent()))
			{
				Habiller(C, F);
				C->SetCastShadow(!Oui(F, "sans_ombre"));
			}
			return;
		}
		if (Forme == TEXT("modele"))
		{
			const double E = Nb(F, "echelle", 1.0);
			A->SetActorTransform(PlaceDe(F));
			A->SetActorScale3D(FVector(E, E, E));
			Animer(A, F);
			return;
		}
		if (Forme == TEXT("lumiere"))
		{
			APointLight* L = Cast<APointLight>(A);
			A->SetActorLocation(VersUnreal(Nb(F, "x"), Nb(F, "y"), Nb(F, "z")));
			if (UPointLightComponent* C = L ? Cast<UPointLightComponent>(L->GetLightComponent()) : nullptr)
			{
				C->SetIntensity(EnFloat(Nb(F, "intensite", 1.0) * 5000.0));
				C->SetAttenuationRadius(EnFloat(Nb(F, "portee", 10.0) * CM));
				if (const hm::Valeur* V = Lu(F, "couleur")) if (auto Lin = Couleur(*V)) C->SetLightColor(*Lin);
			}
			return;
		}
		if (Forme == TEXT("soleil"))
		{
			const FVector Direction = DirectionVersUnreal(Nb(F, "dx", 1.0), Nb(F, "dy", -2.0), Nb(F, "dz", -1.0));
			A->SetActorRotation(Direction.Rotation());
			if (ADirectionalLight* L = Cast<ADirectionalLight>(A))
			{
				if (ULightComponent* C = L->GetLightComponent())
				{
					C->SetIntensity(EnFloat(Nb(F, "intensite", 3.0) * 2.0));
					if (const hm::Valeur* V = Lu(F, "couleur")) if (auto Lin = Couleur(*V)) C->SetLightColor(*Lin);
				}
			}
			return;
		}
		if (Forme == TEXT("natif")) A->SetActorLocation(VersUnreal(Nb(F, "x"), Nb(F, "y"), Nb(F, "z")));
	}

	// ─── La caméra ───

	hm::Valeur CameraVue;
	bool CameraFixe = true;

	static double FocaleDeChamp(double Champ) { return 12.0 / std::tan(FMath::Clamp(Champ, 5.0, 160.0) * RAD / 2.0); }

	void SuivreLaCamera()
	{
		ACineCameraActor* CamActeur = Camera.Get();
		if (!CamActeur) return;
		// Une séquence qui joue tient la caméra : le jeu la lui laisse jusqu'à la fin.
		if (Lecteur.IsValid() && Lecteur->IsPlaying()) return;
		UCineCameraComponent* C = CamActeur->GetCineCameraComponent();
		if (!C) return;
		const hm::Valeur& Cam = CameraVue;
		if (Cam.estRien() || (CameraFixe && AngleCamera == 0.0)) return;
		double Champ = 60.0;
		if (A(Cam, "focale")) C->SetCurrentFocalLength(float(FMath::Clamp(Nb(Cam, "focale", 50.0), 10.0, 300.0)));
		else
		{
			Champ = FMath::Clamp(Nb(Cam, "champ", 60.0), 10.0, 170.0);
			C->SetCurrentFocalLength(float(FocaleDeChamp(Champ)));
		}
		if (A(Cam, "ouverture")) C->SetCurrentAperture(float(FMath::Clamp(Nb(Cam, "ouverture", 2.8), 1.0, 22.0)));
		std::array<double, 3> OeilVu, Cible;
		if (Tx(Cam, "forme") == "poursuite")
		{
			const hm::Valeur* Suivie = Lu(Cam, "suit");
			FBoiteH B;
			double Vise[3] = { 0, 0, 0 };
			if (Suivie && BoiteDe(*Suivie, B)) for (int K = 0; K < 3; ++K) Vise[K] = B.C[K];
			// La fiche d'un personnage : la caméra vise le haut de son corps ; accroupi ou grandi, elle suit sans à-coup.
			const double Haut = Nb(Cam, "cy");
			if (!HautVise) HautVise = Haut;
			else *HautVise += (Haut - *HautVise) * 0.15;
			Vise[1] += *HautVise;
			const double D = std::max(0.1, Nb(Cam, "distance", 6.0));
			const double Tour = ((Suivie ? Nb(*Suivie, "rotation") : 0.0) + AngleCamera) * RAD;
			std::array<double, 3> Voulu = { Vise[0] - std::sin(Tour) * D, Vise[1] + D / 3.0, Vise[2] - std::cos(Tour) * D };
			const bool Murs = Oui(Cam, "sans_traverser");
			const std::array<double, 3> Regard = { Vise[0], Haut > 0.0 ? Vise[1] : Vise[1] + 1.0, Vise[2] };
			if (Murs) Voulu = SansTraverser(Regard, Voulu);
			if (!Oeil) Oeil = Voulu;
			else for (int K = 0; K < 3; ++K) (*Oeil)[K] += (Voulu[K] - (*Oeil)[K]) * 0.15;
			OeilVu = Murs ? SansTraverser(Regard, *Oeil) : *Oeil;
			Cible = { Vise[0], Vise[1], Vise[2] };
		}
		else
		{
			OeilVu = { Nb(Cam, "x"), Nb(Cam, "y", 2.0), Nb(Cam, "z", 8.0) };
			Cible = { Nb(Cam, "cx"), Nb(Cam, "cy"), Nb(Cam, "cz") };
			if (AngleCamera != 0.0)
			{
				const double V[3] = { Cible[0] - OeilVu[0], 0, Cible[2] - OeilVu[2] };
				const double An = -AngleCamera * RAD;
				Cible = { OeilVu[0] + V[0] * std::cos(An) - V[2] * std::sin(An), Cible[1], OeilVu[2] + V[0] * std::sin(An) + V[2] * std::cos(An) };
			}
		}
		const FVector Ici = VersUnreal(OeilVu[0], OeilVu[1], OeilVu[2]);
		const FVector Vers = VersUnreal(Cible[0], Cible[1], Cible[2]);
		CamActeur->SetActorLocationAndRotation(Ici, (Vers - Ici).Rotation());
	}

	/** Le rayon le plus proche, dans le repère de Humalis : sa fraction (0 à 1), ou rien. Les murs seuls : les corps immobiles. */
	std::optional<double> Lancer(const double O[3], const double D[3], double L, const AActor* Sauf, bool MursSeuls) const
	{
		if (!Monde || L <= 0.0) return std::nullopt;
		FCollisionQueryParams Q(TEXT("HumalisRayon"), false);
		if (Sauf) Q.AddIgnoredActor(Sauf);
		FCollisionObjectQueryParams Objets;
		Objets.AddObjectTypesToQuery(ECC_WorldStatic);
		if (!MursSeuls) { Objets.AddObjectTypesToQuery(ECC_WorldDynamic); Objets.AddObjectTypesToQuery(ECC_PhysicsBody); Objets.AddObjectTypesToQuery(ECC_Pawn); Objets.AddObjectTypesToQuery(ECC_Vehicle); }
		FHitResult Coup;
		const FVector Debut = VersUnreal(O[0], O[1], O[2]);
		const FVector Fin = VersUnreal(O[0] + D[0] * L, O[1] + D[1] * L, O[2] + D[2] * L);
		if (!Monde->LineTraceSingleByObjectType(Coup, Debut, Fin, Objets, Q)) return std::nullopt;
		return double(Coup.Time);
	}

	/** « sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui (comme le moteur de Humalis). */
	std::array<double, 3> SansTraverser(const std::array<double, 3>& Cible, const std::array<double, 3>& OeilVoulu) const
	{
		auto Devant = [&](const std::array<double, 3>& De, const std::array<double, 3>& Vers) {
			const double V[3] = { Vers[0] - De[0], Vers[1] - De[1], Vers[2] - De[2] };
			const double L = std::hypot(V[0], V[1], V[2]);
			if (L < 1e-3) return Vers;
			const double D[3] = { V[0] / L, V[1] / L, V[2] / L };
			const double O[3] = { De[0], De[1], De[2] };
			const std::optional<double> F = Lancer(O, D, L, nullptr, true);
			if (!F) return Vers;
			const double Recul = std::max(0.0, *F * L - 0.25);
			return std::array<double, 3>{ De[0] + D[0] * Recul, De[1] + D[1] * Recul, De[2] + D[2] * Recul };
		};
		const std::array<double, 3> Libre = Devant(Cible, OeilVoulu);
		const double Voulu = std::hypot(OeilVoulu[0] - Cible[0], OeilVoulu[1] - Cible[1], OeilVoulu[2] - Cible[2]);
		const double Garde = std::hypot(Libre[0] - Cible[0], Libre[1] - Cible[1], Libre[2] - Cible[2]);
		if (Garde >= Voulu - 1e-3) return OeilVoulu;
		return Devant(Cible, { Libre[0], Libre[1] + (Voulu - Garde) * 0.8, Libre[2] });
	}

	// ─── Le dessin d'un pas ───

	void Dessiner(const hm::Liste& Formes)
	{
		for (auto& Paire : Poses) Paire.Value.Vu = false;
		for (auto& Paire : Sources) Paire.Value.Vu = false;
		hm::Liste Solides;
		CameraVue = hm::Valeur();
		CameraFixe = true;
		for (const hm::Valeur& F : Formes)
		{
			const std::string Forme = Tx(F, "forme");
			const bool Fixe = Oui(F, "fixe");
			if (A(F, "ph")) { Solides.push_back(F); continue; }
			if (Forme == "vue" || Forme == "poursuite") { CameraVue = F; CameraFixe = Fixe; continue; }
			if (Forme == "ciel" || Forme == "brouillard" || Forme == "eau") { Niveau(F, VersFString(Forme), Fixe); continue; }
			if (Fixe) continue;
			if (Forme == "son") { Placer(F); continue; }
			if (Forme == "acoustique") { MursEtouffent = Oui(F, "murs"); continue; }
			if (Forme == "ambiante") continue;
			Poser(F);
		}
		TArray<FString> Partis;
		for (const auto& Paire : Poses) if (!Paire.Value.Vu) Partis.Add(Paire.Key);
		for (const FString& Cle : Partis)
		{
			if (Poses[Cle].Acteur.IsValid()) Poses[Cle].Acteur->Destroy();
			Poses.Remove(Cle);
		}
		TArray<FString> Muettes;
		for (const auto& Paire : Sources) if (!Paire.Value.Vu) Muettes.Add(Paire.Key);
		for (const FString& Cle : Muettes)
		{
			if (Sources[Cle].Composant.IsValid()) Sources[Cle].Composant->Stop();
			Sources.Remove(Cle);
		}
#if HUMALIS_PHYSIQUE
		Synchroniser(Solides);
#endif
	}

	/** « son "…" a x, y, z » : une source qui joue en boucle à sa place (ou sur une fiche suivie), atténuée avec la distance. */
	void Placer(const hm::Valeur& F)
	{
		const FString Cle = VersFString(Tx(F, "k"));
		const hm::Valeur* Suivie = Lu(F, "suit");
		const hm::Valeur& Ou = Suivie ? *Suivie : F;
		const FVector Ici = VersUnreal(Nb(Ou, "x"), Nb(Ou, "y"), Nb(Ou, "z"));
		FSourceHumalis* S = Sources.Find(Cle);
		if (!S || !S->Composant.IsValid())
		{
			USoundBase* Joue = Son(Tx(F, "son"));
			AHumalisJeu* J = Jeu.Get();
			if (!Joue || !J) return;
			if (USoundWave* Onde = Cast<USoundWave>(Joue)) Onde->bLooping = true;
			UAudioComponent* C = UGameplayStatics::SpawnSoundAtLocation(J, Joue, Ici, FRotator::ZeroRotator, EnFloat(Nb(F, "volume", 1.0)), 1.0f, 0.0f, LAttenuation(Nb(F, "portee", 20.0)), nullptr, false);
			if (!C) return;
			FSourceHumalis Nouvelle;
			Nouvelle.Composant = C;
			S = &Sources.Add(Cle, Nouvelle);
		}
		S->Vu = true;
		S->Composant->SetWorldLocation(Ici);
		S->Composant->SetVolumeMultiplier(EnFloat(Nb(F, "volume", 1.0)));
	}

	// ─── La physique (Chaos), comme le moteur de Humalis et la cible Godot ───

	static bool MemePlace(const FCorpsHumalis& C, const hm::Valeur& F)
	{
		return F.estFiche() && C.Dernier[0] == Nb(F, "x") && C.Dernier[1] == Nb(F, "y") && C.Dernier[2] == Nb(F, "z");
	}

	/** Ce qui distingue deux corps d'une même ligne : changer sa taille, sa masse ou sa matière en crée un autre. */
	static FString SignatureDe(const hm::Valeur& F)
	{
		FString S = VersFString(Tx(F, "forme")) + TEXT("|") + VersFString(Tx(F, "ph"));
		for (const char* Champ : { "largeur", "hauteur", "profondeur", "rayon", "echelle", "masse", "rebond", "frottement", "roues" }) S += FString::Printf(TEXT("|%.17g"), Nb(F, Champ, -1.0));
		S += TEXT("|") + VersFString(Tx(F, "modele"));
		if (Tx(F, "ph") == "fixe") for (const char* Champ : { "rx", "ry", "rz" }) S += FString::Printf(TEXT("|%.17g"), Nb(F, Champ));
		return S;
	}

	FCorpsHumalis* Trouver(const hm::Valeur& Fiche, bool PourRelire = false)
	{
		if (!Fiche.estFiche()) return nullptr;
		for (const TSharedPtr<FCorpsHumalis>& C : Corps)
		{
			if (MemePlace(*C, Fiche) && (!PourRelire || (C->Role == TEXT("mobile") && C->Lu != Pas))) return C.Get();
		}
		return nullptr;
	}

	void Synchroniser(const hm::Liste& Formes)
	{
		TArray<TSharedPtr<FCorpsHumalis>> Libres = Corps;
		std::vector<const hm::Valeur*> Restent;
		for (const hm::Valeur& F : Formes)
		{
			const FString K = VersFString(Tx(F, "k"));
			const FString S = SignatureDe(F);
			int32 Trouve = INDEX_NONE;
			for (int32 i = 0; i < Libres.Num(); ++i) if (Libres[i]->Cle == K && Libres[i]->Signature == S && MemePlace(*Libres[i], F)) { Trouve = i; break; }
			if (Trouve != INDEX_NONE) { Accorder(*Libres[Trouve], F); Libres.RemoveAt(Trouve); }
			else Restent.push_back(&F);
		}
		std::vector<const hm::Valeur*> Nouvelles;
		for (const hm::Valeur* F : Restent)
		{
			const FString K = VersFString(Tx(*F, "k"));
			const FString S = SignatureDe(*F);
			int32 Trouve = INDEX_NONE;
			for (int32 i = 0; i < Libres.Num(); ++i) if (Libres[i]->Cle == K && Libres[i]->Signature == S) { Trouve = i; break; }
			if (Trouve != INDEX_NONE) { Teleporter(*Libres[Trouve], *F); Accorder(*Libres[Trouve], *F); Libres.RemoveAt(Trouve); }
			else Nouvelles.push_back(F);
		}
		for (const TSharedPtr<FCorpsHumalis>& C : Libres)
		{
			if (C->Acteur.IsValid()) C->Acteur->Destroy();
			Corps.Remove(C);
		}
		for (const hm::Valeur* F : Nouvelles)
		{
			TSharedPtr<FCorpsHumalis> C = CreerCorps(*F);
			if (C) { Corps.Add(C); Accorder(*C, *F); }
		}
	}

	/** Ce qu'une forme change sur son corps à chaque pas sans le recréer : sa matière, sa couleur, son ombre. */
	void Accorder(FCorpsHumalis& C, const hm::Valeur& F)
	{
		if (!C.Acteur.IsValid() || Oui(F, "fixe")) return;
		if (C.Genre == TEXT("modele") || C.Genre == TEXT("vehicule")) Animer(C.Acteur.Get(), F);
		TArray<UStaticMeshComponent*> Maillages;
		C.Acteur->GetComponents<UStaticMeshComponent>(Maillages);
		if (C.Genre == TEXT("cube") || C.Genre == TEXT("sphere") || C.Genre == TEXT("plan"))
		{
			for (UStaticMeshComponent* M : Maillages) { Habiller(M, F); M->SetCastShadow(!Oui(F, "sans_ombre")); }
		}
	}

	void Teleporter(FCorpsHumalis& C, const hm::Valeur& F)
	{
		const double Place[3] = { Nb(F, "x"), Nb(F, "y"), Nb(F, "z") };
		if (AActor* Acteur = C.Acteur.Get())
		{
			if (C.Genre == TEXT("personnage"))
			{
				Acteur->SetActorLocation(VersUnreal(Place[0], Place[1] + C.YCentre, Place[2]), false, nullptr, ETeleportType::TeleportPhysics);
			}
			else
			{
				const FQuatH Q = C.Role == TEXT("fixe") ? QuaternionDe(Nb(F, "rx"), Nb(F, "ry"), Nb(F, "rz")) : RotationDe(C);
				const double Decalage[3] = { 0.0, C.YCentre, 0.0 };
				double D[3];
				Tourner(Q, Decalage, D);
				FQuat Rotation = VersUnreal(Q);
				if (C.Genre == TEXT("vehicule")) Rotation = Rotation * DEMI_TOUR;
				Acteur->SetActorLocationAndRotation(VersUnreal(Place[0] + D[0], Place[1] + D[1], Place[2] + D[2]), Rotation, false, nullptr, ETeleportType::TeleportPhysics);
				if (C.Racine.IsValid()) C.Racine->WakeAllRigidBodies();
			}
		}
		C.Dernier[0] = Place[0]; C.Dernier[1] = Place[1]; C.Dernier[2] = Place[2];
	}

	UPhysicalMaterial* Matiere(const hm::Valeur& F)
	{
		AHumalisJeu* J = Jeu.Get();
		if (!J) return nullptr;
		UPhysicalMaterial* M = NewObject<UPhysicalMaterial>(J);
		M->Friction = EnFloat(std::max(0.0, Nb(F, "frottement", 0.5)));
		M->StaticFriction = M->Friction;
		M->Restitution = float(FMath::Clamp(Nb(F, "rebond", 0.0), 0.0, 1.0));
		// Comme Jolt : le rebond le plus fort des deux corps l'emporte.
		M->bOverrideRestitutionCombineMode = true;
		M->RestitutionCombineMode = EFrictionCombineMode::Max;
		J->Gardes.Add(M);
		return M;
	}

	TSharedPtr<FCorpsHumalis> CreerCorps(const hm::Valeur& F)
	{
		if (!Monde) return nullptr;
		TSharedPtr<FCorpsHumalis> C = MakeShared<FCorpsHumalis>();
		C->Cle = VersFString(Tx(F, "k"));
		C->Signature = SignatureDe(F);
		C->Genre = VersFString(Tx(F, "forme"));
		C->Role = VersFString(Tx(F, "ph"));
		C->Dernier[0] = Nb(F, "x"); C->Dernier[1] = Nb(F, "y"); C->Dernier[2] = Nb(F, "z");
		const bool Mobile = C->Role == TEXT("mobile");
		const bool Visible = !Oui(F, "fixe");
		const double E = Nb(F, "echelle", 1.0);
		const FQuatH Q = QuaternionDe(Nb(F, "rx"), Nb(F, "ry"), Nb(F, "rz"));
		FActorSpawnParameters Parametres;
		Parametres.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		if (C->Genre == TEXT("personnage"))
		{
			// Une capsule debout dont les pieds sont à sa place ; elle glisse le long des murs, monte les marches de 40 cm.
			const double H = std::max(0.5, Nb(F, "hauteur", 1.8));
			const double R = std::min(0.3, H / 4.0);
			C->YCentre = H / 2.0;
			ACharacter* P = Monde->SpawnActor<ACharacter>(ACharacter::StaticClass(), VersUnreal(C->Dernier[0], C->Dernier[1] + H / 2.0, C->Dernier[2]), FRotator::ZeroRotator, Parametres);
			if (!P || !P->GetCapsuleComponent() || !P->GetCharacterMovement()) return nullptr;
			P->GetCapsuleComponent()->SetCapsuleSize(EnFloat(R * CM), EnFloat(H / 2.0 * CM));
			UCharacterMovementComponent* M = P->GetCharacterMovement();
			M->SetWalkableFloorAngle(50.0f);
			M->MaxStepHeight = 40.0f;
			M->MaxWalkSpeed = 100000.0f;
			M->MaxAcceleration = 1e7f;
			M->BrakingDecelerationWalking = 0.0f;
			M->GroundFriction = 0.0f;
			M->AirControl = 1.0f;
			M->bRunPhysicsWithNoController = true;
			M->SetMovementMode(MOVE_Falling);
			C->Acteur = P;
			C->Racine = P->GetCapsuleComponent();
			return C;
		}
#if HUMALIS_VEHICULES
		if (C->Genre == TEXT("vehicule"))
		{
			const double Rr = HUMALIS_RAYON_ROUES / CM;
			const double L = std::max(0.2, Nb(F, "largeur", 2.0));
			const double H = std::max(Rr + 0.1, Nb(F, "hauteur", 1.4));
			const double Pr = std::max(0.4, Nb(F, "profondeur", 4.0));
			const double Hy = (H - Rr) / 2.0;
			C->YCentre = Rr + Hy;
			const double Decalage[3] = { 0.0, C->YCentre, 0.0 };
			double D[3];
			Tourner(Q, Decalage, D);
			const FTransform Place(VersUnreal(Q) * DEMI_TOUR, VersUnreal(C->Dernier[0] + D[0], C->Dernier[1] + D[1], C->Dernier[2] + D[2]));
			AHumalisVehicule* V = Monde->SpawnActorDeferred<AHumalisVehicule>(AHumalisVehicule::StaticClass(), Place, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn);
			if (!V) return nullptr;
			V->Regler(FVector(Pr / 2.0 * CM, L / 2.0 * CM, Hy * CM), EnFloat(std::max(0.001, Nb(F, "masse", 1200.0))), EnInt32(FMath::Clamp(Nb(F, "roues", 4.0), 2.0, 16.0)), EnFloat(std::max(0.0, Nb(F, "frottement", 0.5))), float(FMath::Clamp(Nb(F, "rebond", 0.0), 0.0, 1.0)));
			V->FinishSpawning(Place);
			// Le modèle : posé sous la caisse (sa place d'origine est au sol), tourné pour regarder vers l'avant de Humalis.
			if (Visible)
			{
				USceneComponent* Pivot = NewObject<USceneComponent>(V);
				Pivot->SetupAttachment(V->Caisse);
				Pivot->SetRelativeLocation(FVector(0, 0, -C->YCentre * CM));
				Pivot->SetRelativeRotation(DEMI_TOUR.Inverse());
				Pivot->RegisterComponent();
				AjouterModele(V, VersFString(Tx(F, "modele")), Pivot, 1.0);
			}
			C->Acteur = V;
			C->Racine = V->Caisse;
			return C;
		}
#endif
		// Un modèle immobile posé dans le niveau garde la collision de ses maillages importés : pas de second corps.
		if (C->Genre == TEXT("modele") && !Mobile && !Visible) return nullptr;
		// Un corps rigide : sa forme de collision (une boîte, une sphère, une dalle de 10 cm sous un plan), sa masse, sa matière.
		AActor* Acteur = NouvelActeur(FTransform(VersUnreal(Q), VersUnreal(C->Dernier[0], C->Dernier[1], C->Dernier[2])));
		if (!Acteur) return nullptr;
		UPrimitiveComponent* Racine = nullptr;
		if (C->Genre == TEXT("sphere"))
		{
			USphereComponent* S = NewObject<USphereComponent>(Acteur);
			S->SetSphereRadius(EnFloat(std::max(0.005, Nb(F, "rayon", 1.0) * E) * CM));
			Racine = S;
		}
		else
		{
			UBoxComponent* B = NewObject<UBoxComponent>(Acteur);
			if (C->Genre == TEXT("plan")) B->SetBoxExtent(FVector(std::max(0.005, Nb(F, "profondeur", 1.0) * E / 2.0) * CM, std::max(0.005, Nb(F, "largeur", 1.0) * E / 2.0) * CM, 5.0));
			else B->SetBoxExtent(FVector(std::max(0.005, Nb(F, "profondeur", 1.0) * E / 2.0) * CM, std::max(0.005, Nb(F, "largeur", 1.0) * E / 2.0) * CM, std::max(0.005, Nb(F, "hauteur", 1.0) * E / 2.0) * CM));
			Racine = B;
		}
		Acteur->SetRootComponent(Racine);
		Racine->SetMobility(EComponentMobility::Movable);
		Racine->SetCollisionProfileName(Mobile ? TEXT("PhysicsActor") : TEXT("BlockAll"));
		if (!Mobile) Racine->SetCollisionObjectType(ECC_WorldStatic);
		Racine->SetPhysMaterialOverride(Matiere(F));
		Racine->RegisterComponent();
		// La place du corps : posée une fois la racine en place (un acteur sans racine ne garde pas sa place).
		Acteur->SetActorTransform(FTransform(VersUnreal(Q), VersUnreal(C->Dernier[0], C->Dernier[1], C->Dernier[2])), false, nullptr, ETeleportType::TeleportPhysics);
		if (C->Genre == TEXT("plan")) { Racine->AddLocalOffset(FVector(0, 0, -5.0)); }
		if (Mobile)
		{
			Racine->SetSimulatePhysics(true);
			Racine->SetMassOverrideInKg(NAME_None, EnFloat(std::max(0.001, Nb(F, "masse", 1.0))), true);
			Racine->SetLinearDamping(0.05f);
			Racine->SetAngularDamping(0.05f);
			Racine->SetEnableGravity(true);
		}
		if (Visible)
		{
			if (C->Genre == TEXT("modele"))
			{
				AjouterModele(Acteur, VersFString(Tx(F, "modele")), Racine, E);
			}
			else
			{
				if (UStaticMeshComponent* M = AjouterMaillage(Acteur, MaillageMoteur(C->Genre), Racine))
				{
					M->SetWorldScale3D(EchelleMoteur(C->Genre, F));
					if (C->Genre == TEXT("plan")) M->SetRelativeLocation(FVector(0, 0, 5.0));
				}
			}
		}
		C->Acteur = Acteur;
		C->Racine = Racine;
		return C;
	}

	FQuatH RotationDe(const FCorpsHumalis& C) const
	{
		if (C.Genre == TEXT("personnage") || !C.Acteur.IsValid()) return FQuatH{};
		FQuat Q = C.Acteur->GetActorQuat();
		if (C.Genre == TEXT("vehicule")) Q = Q * DEMI_TOUR.Inverse();
		return DepuisUnreal(Q);
	}

	/** L'état d'un corps dans le repère de Humalis : sa place d'origine, sa vitesse, son cap, au sol ou non. */
	struct FEtat { double X = 0, Y = 0, Z = 0, Vx = 0, Vy = 0, Vz = 0, Rotation = 0; bool AuSol = false; FQuatH Q; };

	FEtat Lire(const FCorpsHumalis& C) const
	{
		FEtat E;
		AActor* Acteur = C.Acteur.Get();
		if (!Acteur) return E;
		E.Q = RotationDe(C);
		const double Decalage[3] = { 0.0, C.YCentre, 0.0 };
		double D[3] = { 0, 0, 0 };
		if (C.Genre == TEXT("personnage")) D[1] = C.YCentre;
		else Tourner(E.Q, Decalage, D);
		double X, Y, Z;
		DepuisUnreal(Acteur->GetActorLocation(), X, Y, Z);
		E.X = X - D[0]; E.Y = Y - D[1]; E.Z = Z - D[2];
		FVector V = FVector::ZeroVector;
		if (const ACharacter* P = Cast<ACharacter>(Acteur))
		{
			V = P->GetCharacterMovement()->Velocity;
			E.AuSol = P->GetCharacterMovement()->IsMovingOnGround();
		}
		else if (C.Racine.IsValid()) V = C.Racine->GetPhysicsLinearVelocity();
#if HUMALIS_VEHICULES
		if (const AHumalisVehicule* Ve = Cast<AHumalisVehicule>(Acteur))
		{
			for (int32 i = 0; i < Ve->Mouvement->GetNumWheels(); ++i) if (Ve->Mouvement->GetWheelState(i).bIsValid && Ve->Mouvement->GetWheelState(i).bInContact) E.AuSol = true;
		}
#endif
		DepuisUnreal(V, E.Vx, E.Vy, E.Vz);
		E.Rotation = Cap(E.Q);
		return E;
	}

	hm::Valeur relire(const hm::Valeur& Fiche, const std::vector<std::string>& Champs) override
	{
		FCorpsHumalis* C = Trouver(Fiche, true);
		if (!C) return Fiche;
		const FEtat E = Lire(*C);
		C->Dernier[0] = E.X; C->Dernier[1] = E.Y; C->Dernier[2] = E.Z;
		C->Lu = Pas;
		hm::Valeur R = Fiche;
		hm::Fiche& Champs_ = R.ficheAChanger();
		for (const std::string& K : Champs)
		{
			if (K == "x") Champs_.place(K) = hm::Valeur(E.X);
			else if (K == "y") Champs_.place(K) = hm::Valeur(E.Y);
			else if (K == "z") Champs_.place(K) = hm::Valeur(E.Z);
			else if (K == "vitesseX") Champs_.place(K) = hm::Valeur(E.Vx);
			else if (K == "vitesseY") Champs_.place(K) = hm::Valeur(E.Vy);
			else if (K == "vitesseZ") Champs_.place(K) = hm::Valeur(E.Vz);
			else if (K == "rotation") Champs_.place(K) = hm::Valeur(E.Rotation);
			else if (K == "auSol") Champs_.place(K) = hm::Valeur(E.AuSol);
		}
		return R;
	}

	hm::Valeur relire_liste(const hm::Valeur& Liste, const std::vector<std::string>& Champs) override
	{
		if (!Liste.estListe()) return Liste;
		hm::Liste R;
		for (const hm::Valeur& F : Liste.liste()) R.push_back(relire(F, Champs));
		return hm::Valeur(R);
	}

	/** Le pas de la physique, en tête de « a chaque image » : la gravité de la scène, puis les personnages. */
	void avancer_physique() override
	{
		double G = 9.81;
		Jouer([&] { G = hm::nombre_ou(Logique.gravite(), 9.81); });
		if (G != GraviteActuelle && Monde && Monde->GetWorldSettings())
		{
			GraviteActuelle = G;
			AWorldSettings* Reglages = Monde->GetWorldSettings();
			Reglages->bGlobalGravitySet = true;
			Reglages->GlobalGravityZ = EnFloat(-G * CM);
			Reglages->bWorldGravitySet = true;
			Reglages->WorldGravityZ = EnFloat(-G * CM);
		}
		for (const TSharedPtr<FCorpsHumalis>& C : Corps)
		{
			if (C->Genre == TEXT("personnage")) AvancerPersonnage(*C, G);
#if HUMALIS_VEHICULES
			else if (C->Genre == TEXT("vehicule"))
			{
				// La commande ne sert qu'un pas : elle revient à zéro, jusqu'au prochain « conduire ».
				if (AHumalisVehicule* V = Cast<AHumalisVehicule>(C->Acteur.Get()))
				{
					V->Mouvement->SetThrottleInput(0.0f);
					V->Mouvement->SetSteeringInput(0.0f);
					V->Mouvement->SetBrakeInput(0.0f);
				}
			}
#endif
		}
	}

	void AvancerPersonnage(FCorpsHumalis& C, double G)
	{
		ACharacter* P = Cast<ACharacter>(C.Acteur.Get());
		if (!P) return;
		UCharacterMovementComponent* M = P->GetCharacterMovement();
		(void)G;
		// L'élan gardé, freiné au sol ; la pesanteur, en l'air, est celle d'Unreal (la gravité de la scène).
		if (M->IsMovingOnGround()) { C.Vitesse[0] *= 0.8; C.Vitesse[2] *= 0.8; }
		FVector V = DirectionVersUnreal(C.Vitesse[0] + C.Voulu[0] / PAS, 0.0, C.Vitesse[2] + C.Voulu[2] / PAS) * CM;
		V.Z = M->Velocity.Z;
		M->Velocity = V;
		C.Voulu[0] = C.Voulu[1] = C.Voulu[2] = 0.0;
	}

	void pousser(const hm::Valeur& Fiche, const hm::Valeur& X, const hm::Valeur& Y, const hm::Valeur& Z) override
	{
		FCorpsHumalis* C = Trouver(Fiche);
		if (!C || C->Role != TEXT("mobile")) return;
		const double V[3] = { hm::nombre_ou(X, 0.0), hm::nombre_ou(Y, 0.0), hm::nombre_ou(Z, 0.0) };
		if (C->Genre == TEXT("personnage"))
		{
			C->Vitesse[0] += V[0]; C->Vitesse[2] += V[2];
			if (ACharacter* P = Cast<ACharacter>(C->Acteur.Get()))
			{
				if (UCharacterMovementComponent* M = P->GetCharacterMovement())
				{
					M->Velocity.Z += V[1] * CM;
					if (V[1] > 0.0) M->SetMovementMode(MOVE_Falling);
				}
			}
			return;
		}
		if (C->Racine.IsValid())
		{
			C->Racine->SetPhysicsLinearVelocity(DirectionVersUnreal(V[0], V[1], V[2]) * CM, true);
			C->Racine->WakeAllRigidBodies();
		}
	}

	void appliquer_force(const hm::Valeur& Fiche, const hm::Valeur& X, const hm::Valeur& Y, const hm::Valeur& Z) override
	{
		FCorpsHumalis* C = Trouver(Fiche);
		if (!C || C->Role != TEXT("mobile")) return;
		const double F[3] = { hm::nombre_ou(X, 0.0), hm::nombre_ou(Y, 0.0), hm::nombre_ou(Z, 0.0) };
		if (C->Genre == TEXT("personnage"))
		{
			// Un personnage pèse 70 kg.
			C->Vitesse[0] += (F[0] / 70.0) * PAS; C->Vitesse[2] += (F[2] / 70.0) * PAS;
			if (ACharacter* P = Cast<ACharacter>(C->Acteur.Get())) if (UCharacterMovementComponent* M = P->GetCharacterMovement()) M->Velocity.Z += (F[1] / 70.0) * PAS * CM;
			return;
		}
		// En newtons : Unreal compte les forces en kg·cm/s².
		if (C->Racine.IsValid()) C->Racine->AddForce(DirectionVersUnreal(F[0], F[1], F[2]) * CM, NAME_None, false);
	}

	void conduire(const hm::Valeur& Fiche, const hm::Valeur& Acceleration, const hm::Valeur& Direction, const hm::Valeur& Frein) override
	{
#if HUMALIS_VEHICULES
		FCorpsHumalis* C = Trouver(Fiche);
		if (!C || C->Genre != TEXT("vehicule")) return;
		AHumalisVehicule* V = Cast<AHumalisVehicule>(C->Acteur.Get());
		if (!V) return;
		double Avant = FMath::Clamp(hm::nombre_ou(Acceleration, 0.0), -1.0, 1.0);
		const double Droite = FMath::Clamp(hm::nombre_ou(Direction, 0.0), -1.0, 1.0);
		double Freinage = std::max(0.0, FMath::Clamp(hm::nombre_ou(Frein, 0.0), -1.0, 1.0));
		// Changer de sens : d'abord s'arrêter (comme le moteur de Humalis).
		if (C->AvantPrecedent * Avant < 0.0)
		{
			const double Va = V->Mouvement->GetForwardSpeed() / CM;
			if ((Avant > 0.0 && Va < -0.1) || (Avant < 0.0 && Va > 0.1)) { Avant = 0.0; Freinage = 1.0; }
			else C->AvantPrecedent = Avant;
		}
		if (Avant < 0.0 && V->Mouvement->GetTargetGear() >= 0) V->Mouvement->SetTargetGear(-1, true);
		else if (Avant > 0.0 && V->Mouvement->GetTargetGear() < 0) V->Mouvement->SetTargetGear(1, true);
		V->Mouvement->SetThrottleInput(float(std::fabs(Avant)));
		V->Mouvement->SetSteeringInput(float(Droite));
		V->Mouvement->SetBrakeInput(float(Freinage));
		if (Avant != 0.0 || Droite != 0.0 || Freinage != 0.0) V->Caisse->WakeAllRigidBodies();
#else
		(void)Fiche; (void)Acceleration; (void)Direction; (void)Frein;
#endif
	}

	void deplacer_personnage(const hm::Valeur& Fiche, const hm::Valeur& X, const hm::Valeur& Y, const hm::Valeur& Z) override
	{
		FCorpsHumalis* C = Trouver(Fiche);
		if (!C || C->Genre != TEXT("personnage")) return;
		C->Voulu[0] += hm::nombre_ou(X, 0.0); C->Voulu[1] += hm::nombre_ou(Y, 0.0); C->Voulu[2] += hm::nombre_ou(Z, 0.0);
	}

	double vitesse_de(const hm::Valeur& Fiche) override
	{
		FCorpsHumalis* C = Trouver(Fiche);
		if (!C) return 0.0;
		const FEtat E = Lire(*C);
		return std::hypot(E.Vx, E.Vy, E.Vz);
	}

	hm::Valeur rayon(const hm::Valeur& Fiche, const hm::Valeur& Dx, const hm::Valeur& Dy, const hm::Valeur& Dz, const hm::Valeur& Longueur) override
	{
		const double O[3] = { Nb(Fiche, "x"), Nb(Fiche, "y"), Nb(Fiche, "z") };
		const double L = std::max(0.0, hm::nombre_ou(Longueur, 0.0));
		double N = std::hypot(hm::nombre_ou(Dx, 0.0), hm::nombre_ou(Dy, 0.0), hm::nombre_ou(Dz, 0.0));
		if (N == 0.0) N = 1.0;
		const double D[3] = { hm::nombre_ou(Dx, 0.0) / N, hm::nombre_ou(Dy, 0.0) / N, hm::nombre_ou(Dz, 0.0) / N };
		auto Fiche_ = [&](bool Touche, double Distance) {
			return hm::Valeur(hm::Fiche{ { "touche", hm::Valeur(Touche) }, { "distance", hm::Valeur(Distance) }, { "x", hm::Valeur(O[0] + D[0] * Distance) }, { "y", hm::Valeur(O[1] + D[1] * Distance) }, { "z", hm::Valeur(O[2] + D[2] * Distance) } });
		};
		if (L == 0.0) return Fiche_(false, L);
		FCorpsHumalis* C = Trouver(Fiche);
		const std::optional<double> F = Lancer(O, D, L, C ? C->Acteur.Get() : nullptr, false);
		return F ? Fiche_(true, *F * L) : Fiche_(false, L);
	}

	double hauteur_terrain(const std::string& Prefixe, const hm::Valeur& X, const hm::Valeur& Z) override
	{
		if (!Monde) return 0.0;
		const double Px = hm::nombre_ou(X, 0.0), Pz = hm::nombre_ou(Z, 0.0);
		const FString Chemin = VersFString(Prefixe);
		TArray<FHitResult> Coups;
		FCollisionQueryParams Q(TEXT("HumalisTerrain"), true);
		Monde->LineTraceMultiByObjectType(Coups, VersUnreal(Px, 1000.0, Pz), VersUnreal(Px, -1000.0, Pz), FCollisionObjectQueryParams(ECC_WorldStatic), Q);
		for (const FHitResult& Coup : Coups)
		{
			const UStaticMeshComponent* M = Cast<UStaticMeshComponent>(Coup.GetComponent());
			if (M && M->GetStaticMesh() && M->GetStaticMesh()->GetPathName().StartsWith(Chemin)) return Coup.ImpactPoint.Z / CM;
		}
		return 0.0;
	}

	/** « si caisse touche mur » : un vrai contact quand les deux fiches sont des corps (leurs formes se touchent, à 1 cm près). */
	int contact(const hm::Valeur& Fa, const hm::Valeur& Fb) override
	{
		FCorpsHumalis* Ca = Trouver(Fa);
		FCorpsHumalis* Cb = Trouver(Fb);
		if (!Ca || !Cb) return -1;
		if (!Monde || !Ca->Racine.IsValid() || !Cb->Racine.IsValid()) return 0;
		TArray<FOverlapResult> Chevauchements;
		FCollisionShape Forme = Ca->Racine->GetCollisionShape(1.0f);
		const FCollisionQueryParams Q(TEXT("HumalisContact"), false, Ca->Acteur.Get());
		Monde->OverlapMultiByObjectType(Chevauchements, Ca->Racine->GetComponentLocation(), Ca->Racine->GetComponentQuat(), FCollisionObjectQueryParams(FCollisionObjectQueryParams::AllObjects), Forme, Q);
		for (const FOverlapResult& R : Chevauchements) if (R.GetActor() == Cb->Acteur.Get()) return 1;
		return 0;
	}

	// ─── L'interface ───

	void Accorder(const hm::Liste& Elements)
	{
		UHumalisInterface* Ui = Interface.Get();
		if (!Ui) return;
		Ui->Commencer();
		for (const hm::Valeur& E : Elements)
		{
			const std::string Genre = Tx(E, "genre");
			const hm::Valeur* Texte = Lu(E, "texte");
			const FString T = Texte ? VersFString(hm::texte_calcul(*Texte)) : FString();
			const hm::Valeur* Options = Lu(E, "options");
			const std::string Taille = Options ? Tx(*Options, "taille") : std::string();
			int32 Points = int32(FMath::Clamp(Nb(E, "taille_defaut", 16.0), 6.0, 200.0));
			if (Taille == "grande") Points = Points * 3 / 2;
			else if (Taille == "petite") Points = Points * 3 / 4;
			Ui->Element(VersFString(Tx(E, "cle")), VersFString(Tx(E, "place")), VersFString(Genre), T, Nb(E, "valeur", -1.0), Nb(E, "maximum", -1.0), Oui(E, "desactive"), VersFString(Tx(E, "id")), VersFString(Tx(E, "indice")), Points);
		}
		Ui->Terminer();
	}

	// ─── Le relevé des essais ───

	void Relever()
	{
		if (CheminReleve.IsEmpty()) return;
		FString Ligne = FString::Printf(TEXT("{\"pas\":%lld,\"corps\":["), Pas);
		bool PremierCorps = true;
		for (const TSharedPtr<FCorpsHumalis>& C : Corps)
		{
			if (C->Role != TEXT("mobile")) continue;
			const FEtat E = Lire(*C);
			Ligne += FString::Printf(TEXT("%s{\"cle\":\"%s\",\"genre\":\"%s\",\"x\":%.17g,\"y\":%.17g,\"z\":%.17g,\"vx\":%.17g,\"vy\":%.17g,\"vz\":%.17g,\"rotation\":%.17g,\"auSol\":%s}"), PremierCorps ? TEXT("") : TEXT(","), *C->Cle.ReplaceCharWithEscapedChar(), *C->Genre, E.X, E.Y, E.Z, E.Vx, E.Vy, E.Vz, E.Rotation, E.AuSol ? TEXT("true") : TEXT("false"));
			PremierCorps = false;
		}
		Ligne += TEXT("]}");
		Releve.Add(Ligne);
	}

	void EcrireReleve()
	{
		if (CheminReleve.IsEmpty() || Releve.Num() == 0) return;
		FFileHelper::SaveStringArrayToFile(Releve, *CheminReleve);
		Releve.Reset();
	}
};

// ─── L'acteur ────────────────────────────────────────────────────────────────────────

AHumalisJeu::AHumalisJeu()
{
	PrimaryActorTick.bCanEverTick = true;
	// La logique joue avant la physique : ce qu'elle demande (pousser, conduire) est pris par le pas de Chaos qui suit.
	PrimaryActorTick.TickGroup = TG_PrePhysics;
}

AHumalisJeu::~AHumalisJeu()
{
	if (auto M = Moteur)
	{
		Moteur.reset();
		M->Finir();
	}
}

void AHumalisJeu::BeginPlay()
{
	Super::BeginPlay();
	Moteur = std::make_shared<FMoteurHumalis>(*this);
	Moteur->Commencer();
}

void AHumalisJeu::EndPlay(const EEndPlayReason::Type Raison)
{
	if (auto M = Moteur)
	{
		Moteur.reset();
		M->Finir();
	}
	Super::EndPlay(Raison);
}

void AHumalisJeu::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (auto M = Moteur) M->Tick(DeltaSeconds);
}

void AHumalisJeu::Cliquer(const FString& Id)
{
	if (auto M = Moteur)
	{
		const std::string Nom = VersTexte(Id);
		M->Jouer([&] { M->Logique.clic(Nom); M->Logique.calculer(); M->Logique.garder(); });
	}
}

void AHumalisJeu::ChampChange(const FString& Id, const FString& Texte)
{
	if (auto M = Moteur) M->ChampsSaisis[VersTexte(Id)] = hm::Valeur(VersTexte(Texte));
}
`;
