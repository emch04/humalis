import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { reglesR8 } from '../src/cibles/android/gradle.js';

const fichiers = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetAndroid(r.application!, { nom: 'Essai', source: 'essai.humalis' }).fichiers;
};
const PAGE = 'site :\n    nom "Essai"\npage "accueil" :\n    titre "Bonjour"\n';

describe('Android : l’application publiée ne garde que le code employé', () => {
  it('R8 et le tri des images servent à la version publiée, et se coupent pour comparer', () => {
    const gradle = fichiers(PAGE).get('app/build.gradle.kts')!;
    const publiee = gradle.slice(gradle.indexOf('        release {'), gradle.indexOf('    buildFeatures {'));
    expect(publiee).toContain('project.findProperty("humalis.alleger") != "non"');
    expect(publiee).toContain('isMinifyEnabled = alleger');
    expect(publiee).toContain('isShrinkResources = alleger');
    expect(publiee).toContain('"regles-r8.pro"');
  });

  it('les noms et les lignes ne bougent pas : une erreur dit encore sa ligne Humalis', () => {
    const regles = fichiers(PAGE).get('app/regles-r8.pro')!;
    expect(regles).toMatch(/^-dontobfuscate$/m);
    expect(regles).toMatch(/^-dontoptimize$/m);
    expect(regles).toMatch(/^-keepattributes SourceFile,LineNumberTable/m);
    expect(regles).toContain('native <methods>;');
  });

  it('ce qui se cherche par son nom reste, seulement quand l’application s’en sert', () => {
    const sans = reglesR8();
    for (const nom of ['org.ejml', 'androidx.credentials', 'ai.onnxruntime', 'surMorceau']) expect(sans).not.toContain(nom);
    expect(reglesR8({ matrices: true })).toContain('-keep class org.ejml.dense.row.CommonOps_DDRM { *; }');
    expect(reglesR8({ google: true })).toContain('-keep class androidx.credentials.playservices.** { *; }');
    expect(reglesR8({ iaOnnx: true })).toContain('-keep class ai.onnxruntime.** { *; }');
    expect(reglesR8({ iaGguf: true })).toContain('surMorceau(...)');
  });
});
