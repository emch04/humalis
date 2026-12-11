// Un fanion qui flotte, écrit à la main pour Unreal Engine (voir Fanion.h).
#include "Fanion.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "UObject/ConstructorHelpers.h"

AFanion::AFanion()
{
	PrimaryActorTick.bCanEverTick = true;
	USceneComponent* Mat = CreateDefaultSubobject<USceneComponent>(TEXT("Mat"));
	RootComponent = Mat;
	Toile = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Toile"));
	Toile->SetupAttachment(Mat);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Plan(TEXT("/Engine/BasicShapes/Plane.Plane"));
	if (Plan.Succeeded()) Toile->SetStaticMesh(Plan.Object);
	Toile->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	// Une toile de 60 × 40 cm, debout, accrochée au mât par son bord.
	Toile->SetRelativeScale3D(FVector(0.6, 0.4, 1.0));
	Toile->SetRelativeRotation(FRotator(0.0, 0.0, 90.0));
	Toile->SetRelativeLocation(FVector(30.0, 0.0, 0.0));
}

void AFanion::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	Temps += DeltaSeconds;
	const double Battement = FMath::Sin(Temps * (2.0 + 3.0 * Vent)) * (8.0 + 12.0 * FMath::Min(Vent, 2.0));
	SetActorRotation(FRotator(0.0, Battement, 0.0));
}
