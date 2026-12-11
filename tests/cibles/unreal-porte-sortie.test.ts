import { describe, it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';

// Zone 8, phrase P13 (validée) : « sur unreal "./Ocean.cpp" » dans « utiliser composant » et « utiliser dessin 3d » — une
// classe C++ héritant de AActor, son en-tête voisin recopié dans Source/<Module>/Natif/, les réglages de la scène vers
// les UPROPERTY du même nom. La classe compilée et posée dans un vrai jeu Unreal : voir le compte rendu de U6-U7.

// ─── P13 : la porte de sortie vers Unreal (« sur unreal "./Ocean.cpp" ») ─────────────────

const PLAGE = `utiliser composant "Ocean" sur web "./ocean.js" et sur unreal "./natif/Ocean.cpp"

page "plage" :
    variable t = 0
    titre "Plage"
    scene 3d "plage" de 800 par 500 avec description "Une mer qui ondule" :
        Ocean a 0, t, 0 avec hauteur des vagues 0,5
    a chaque image :
        changer t par t + 0,01
`;
const OCEAN_H = `#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Ocean.generated.h"

UCLASS()
class AOcean : public AActor
{
	GENERATED_BODY()
public:
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Ocean")
	double HauteurVagues = 0.0;
};
`;
const OCEAN_CPP = '#include "Ocean.h"\n';

function projetPlage(contenus: { unreal?: string; unrealEntete?: string }, source = PLAGE) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  for (const d of r.application!.dessins3d ?? []) d.contenus = { ...contenus };
  return genererProjetUnreal(r.application!, { nom: 'plage', source: 'plage.humalis' });
}

describe('cible Unreal (P13) : « sur unreal "./Ocean.cpp" »', () => {
  it('la phrase se lit dans « utiliser composant » et « utiliser dessin 3d » ; ses refus disent la langue attendue', () => {
    const r = compiler(PLAGE);
    expect(r.application!.dessins3d).toEqual([{ nom: 'Ocean', web: './ocean.js', unreal: './natif/Ocean.cpp', ligne: 1, composant: true }]);
    const dessin = compiler('utiliser dessin 3d "Fanion" sur web "./fanion.js" et sur unreal "./Fanion.cpp"\n\npage "p" :\n    titre "P"\n');
    expect(dessin.application!.dessins3d![0]!.unreal).toBe('./Fanion.cpp');
    const refus = (s: string) => compiler(`${s}\n\npage "p" :\n    titre "P"\n`).diagnostics.map((d) => d.message);
    expect(refus('utiliser composant "Ocean" sur unreal "./natif/Ocean.cs"')).toEqual(['« ./natif/Ocean.cs » : sur unreal, la vue s\'écrit en C++, dans un fichier .cpp.']);
    expect(refus('utiliser dessin 3d "Ocean" sur unreal "./natif/Ocean.h"')).toEqual(['« ./natif/Ocean.h » : sur unreal, le dessin s\'écrit en C++, dans un fichier .cpp.']);
    expect(refus('utiliser dessin 3d "Ocean" sur linux "./natif/Ocean.c"')[0]).toContain('ou unreal (C++)');
    expect(refus('utiliser module "Carte" depuis "./carte.js" sur unreal "./Carte.cpp"')[0]).toContain('« sur unreal » vont avec « utiliser composant »');
  });

  it('la classe et son en-tête vont dans Source/<Module>/Natif/ ; le jeu la pose par son nom ; ses réglages vont aux UPROPERTY', () => {
    const { fichiers, diagnostics } = projetPlage({ unreal: OCEAN_CPP, unrealEntete: OCEAN_H });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(fichiers.get('Source/Plage/Natif/Ocean.cpp')).toBe(OCEAN_CPP);
    expect(fichiers.get('Source/Plage/Natif/Ocean.h')).toBe(OCEAN_H);
    const reglages = fichiers.get('Source/Plage/HumalisReglages.h')!;
    expect(reglages).toContain('#define HUMALIS_NATIFS 1');
    expect(reglages).toContain('#include "Natif/Ocean.h"');
    expect(reglages).toContain('if (Nom == TEXT("Ocean")) return AOcean::StaticClass();');
    const logique = fichiers.get('Source/Plage/HumalisLogique.cpp')!;
    expect(logique).toContain('{"classe", hm::Valeur("Ocean")}');
    expect(logique).toContain('{"reglages", hm::Valeur(hm::Fiche{{"hauteurVagues", hm::Valeur(0.5)}})}');
    // Le moteur renseigne la propriété « HauteurVagues » (le réglage, en majuscules de mots) par la réflexion d'Unreal.
    expect(fichiers.get('Source/Plage/HumalisJeu.cpp')!).toContain('FindPropertyByName');
  });

  it('refusé avec sa ligne : un en-tête absent, une classe qui n\'hérite pas de AActor, un nom de fichier qui n\'est pas une classe', () => {
    expect(projetPlage({ unreal: OCEAN_CPP }).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual(['1 le dessin « Ocean » pour unreal n\'a pas son en-tête : posez « Ocean.h » à côté de « ./natif/Ocean.cpp » (la classe C++ qui hérite de AActor).']);
    const pasActeur = projetPlage({ unreal: OCEAN_CPP, unrealEntete: OCEAN_H.replace('public AActor', 'public UObject') }).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(pasActeur.map((d) => d.ligne)).toEqual([1]);
    expect(pasActeur[0]!.message).toContain('hérite de AActor');
    const minuscule = projetPlage({ unreal: OCEAN_CPP, unrealEntete: OCEAN_H }, PLAGE.replace('./natif/Ocean.cpp', './natif/ocean-mer.cpp')).diagnostics.filter((d) => d.gravite === 'erreur');
    expect(minuscule[0]!.message).toContain('porte le nom de sa classe C++');
  });
});
