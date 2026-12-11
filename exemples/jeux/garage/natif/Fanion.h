// Un fanion qui flotte, écrit à la main pour Unreal Engine (une classe C++ qui hérite de AActor) :
//   utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur unreal "./natif/Fanion.cpp"
// Humalis recopie Fanion.cpp et Fanion.h dans le module du jeu, pose le fanion dans la scène et donne ses réglages aux
// propriétés du même nom : « Fanion a 0, 4,6, -13,4 avec vent 1 » renseigne la propriété Vent.
#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Fanion.generated.h"

class UStaticMeshComponent;

UCLASS()
class AFanion : public AActor
{
	GENERATED_BODY()

public:
	AFanion();
	virtual void Tick(float DeltaSeconds) override;

	/** La force du vent (« avec vent 1 ») : le fanion bat plus vite et plus loin. */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Fanion")
	double Vent = 1.0;

private:
	UPROPERTY()
	TObjectPtr<UStaticMeshComponent> Toile;

	double Temps = 0.0;
};
