// Le rendu réaliste, palier R4 : les moteurs des quatre cibles (web, Apple, Android, Windows). Une application sans
// phrase de R4 garde son code (les empreintes de tests/rendu-r3-identite.test.ts le vérifient octet pour octet).
import { describe, it, expect } from 'vitest';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { GLSL_PIXELS_R1 } from '../src/cibles/commun/nuanceurs.js';
import { versFines } from '../src/cibles/commun/matieres-fines.js';
import { versVent } from '../src/cibles/commun/vent.js';
import { MSL } from '../src/cibles/apple/jeux3d.js';
import { HLSL } from '../src/cibles/windows/jeux3d.js';

const src = (lignes: string[], materiaux: string[] = []) => programme(
  'page "vitrine" :',
  ...materiaux.map((m) => `>${m}`),
  '>titre "Vitrine"',
  '>scene 3d "vitrine" de 960 par 540 avec description "Une vitrine" :',
  '>>camera a 0, 2, 8 regardant 0, 1, 0',
  '>>lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3',
  '>>plan a 0, 0, 0 de 12 par 12',
  ...lignes.map((l) => `>>${l}`),
);
const appli = (lignes: string[], materiaux: string[] = []) => {
  const r = compiler(src(lignes, materiaux));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};
const FINS = ['materiau "carrosserie" avec couleur "#b0141c" et metal 0,6 et rugosite 0,4 et vernis 1', 'materiau "tissu" avec couleur "#3b1f5c" et velours 0,8', 'materiau "feuille" avec couleur "#4a8a2c" et translucidite 0,5'];
const FORMES = ['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "carrosserie"', 'sphere a 2, 1, 0 de rayon 0,5 avec materiau "tissu"', 'plan a -2, 1, 0 de 1 par 1 avec materiau "feuille"'];

describe('R4b — web : les matières fines', () => {
  const projet = (lignes: string[], materiaux: string[] = []) => genererProjetMoteur(appli(lignes, materiaux), { nom: 'vitrine', source: 'vitrine.humalis' });
  const web = (lignes: string[], materiaux: string[] = []) => projet(lignes, materiaux).get('src/humalis/jeux3d.js') as string;
  const a = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(true);
  const pas = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(false);
  it('sans matière fine : aucune trace de la variante', () => {
    const js = web(['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "verre"'], ['materiau "verre" avec couleur "#ffffff" et transparence 0,5']);
    pas(js, /finesGlsl|FINES_GLSL|matiereFine|estFineMain|@fines/);
  });
  it('avec vernis, velours, translucidité : les réglages voyagent, la variante « fines » est tirée des programmes de la scène', () => {
    const f = projet(FORMES, FINS);
    const js = f.get('src/humalis/jeux3d.js') as string;
    const pages = [...f.entries()].filter(([c]) => !c.endsWith('jeux3d.js')).map(([, t]) => String(t)).join('\n');
    a(pages, /vn: 1/);
    a(pages, /ve: 0\.8/);
    a(pages, /tl: 0\.5/);
    a(js, /function matiereFine\(gl, mx\)/);
    a(js, /return \{ p, u, sommets, pixels \};/);
    pas(js, /@fines|@!fines/);
    // Les remplacements embarqués, appliqués au programme « matière », donnent la variante vérifiée.
    const tableau = /const FINES_GLSL = (\[.*\]);\n/.exec(js)![1]!;
    const paires = JSON.parse(tableau) as [string, string][];
    expect(paires.reduce((s, [a, b]) => s.split(a).join(b), GLSL_PIXELS_R1)).toBe(versFines(GLSL_PIXELS_R1, 'glsl'));
  });
});

describe('R4b — Apple, Android, Windows : les matières fines', () => {
  const a = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(true);
  const pas = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(false);
  const fichier = (f: Map<string, string | Uint8Array>, fin: string) => String([...f.entries()].find(([c]) => c.endsWith(fin))![1]);
  const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].map(String).join('\n');
  const apple = (l: string[], m: string[] = []) => genererProjetApple(appli(l, m), { nom: 'vitrine', source: 'vitrine.humalis' } as never).fichiers;
  const android = (l: string[], m: string[] = []) => genererProjetAndroid(appli(l, m), { nom: 'vitrine', source: 'vitrine.humalis' } as never).fichiers;
  const windows = (l: string[], m: string[] = []) => genererProjetWindows(appli(l, m), { nom: 'vitrine', source: 'vitrine.humalis' }).fichiers;
  const SANS: [string[], string[]] = [['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "verre"'], ['materiau "verre" avec couleur "#ffffff" et transparence 0,5']];

  it('Apple : sans matière fine, rien ; avec, la bibliothèque « fines » tirée de celle de la scène et les réglages dans la page', () => {
    pas(fichier(apple(...SANS), 'Jeux3D.swift'), /versFinesMsl|dessinsFins|preparerFines|@fines/);
    const f = apple(FORMES, FINS);
    const j = fichier(f, 'Jeux3D.swift');
    a(j, /private func preparerFines\(\) -> Bool/);
    a(j, /let bibliothequeMatiere = try appareil\.makeLibrary\(source: sourceMatiere, options: nil\)/);
    a(j, /case 30\.\.\.42: etat = dessinsFins\[code\]/);
    pas(j, /@fines|@!fines|@realiste|@reflets/);
    a(tout(f), /vernis: 1(\.0)?[,)]/);
    a(tout(f), /translucidite: 0\.5/);
  });

  it('Android : sans matière fine, rien ; avec, les programmes « fins » et les réglages dans la page', () => {
    pas(fichier(android(...SANS), 'Jeux3D.kt'), /finesGlsl|preparerFines|formesR1Fin|@fines/);
    const f = android(FORMES, FINS);
    const j = fichier(f, 'Jeux3D.kt');
    a(j, /private fun preparerFines\(\)/);
    a(j, /sourcesProgrammes\[p\] = sommets to pixels/);
    a(j, /if \(mt\.fine\) formesR1Fin else formesR1/);
    pas(j, /@fines|@!fines/);
    a(tout(f), /vernis = nombre\(/);
    a(tout(f), /velours = nombre\(/);
  });

  it('Windows : sans matière fine, rien ; avec, le nuanceur « fin » et sa mémoire de 16 vec4', () => {
    pas(fichier(windows(...SANS), 'Jeux3D.cs'), /VersFines|psMatiereFine|PreparerFines|@fines/);
    const f = windows(FORMES, FINS);
    const j = fichier(f, 'Jeux3D.cs');
    a(j, /private bool PreparerFines\(\)/);
    a(j, /new BufferDescription\(19 \* 16, BindFlags\.ConstantBuffer\)/);
    a(j, /c\.PSSetShader\(code >= 20 \? psMatiereFine : code >= 10 \? psMatiere : ps\);/);
    a(j, /double\? Refraction = null\n\);/);
    pas(j, /@fines|@!fines/);
    a(tout(f), /Vernis: 1/);
  });
});

describe('R4c — la réfraction dans les quatre moteurs', () => {
  const a = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(true);
  const pas = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(false);
  const fichier = (f: Map<string, string | Uint8Array>, fin: string) => String([...f.entries()].find(([c]) => c.endsWith(fin))![1]);
  const VERRE: [string[], string[]] = [['sphere a 0, 1, 0 de rayon 0,8 avec materiau "verre"'], ['materiau "verre" avec couleur "#ffffff" et rugosite 0 et transparence 1 et refraction 1,5']];
  const VERNI: [string[], string[]] = [[FORMES[0]!], [FINS[0]!]];
  it('web : la scène est recopiée avant les verres (le code de l’eau s’allume), pas pour un simple vernis', () => {
    const js = (l: [string[], string[]]) => genererProjetMoteur(appli(...l), { nom: 'v', source: 'v.humalis' }).get('src/humalis/jeux3d.js') as string;
    const verre = js(VERRE);
    a(verre, /function copierFondRefraction\(m\)/);
    a(verre, /function cibleScenePourEau/);
    a(verre, /fondRefraction = copierFondRefraction\(m\)/);
    a(verre, /gl\.uniform1i\(u\.uFondRefraction, 7\)/);
    pas(verre, /@fines|@eau|@!eau/);
    pas(js(VERNI), /copierFondRefraction|cibleScenePourEau/);
  });
  it('Apple, Android, Windows : la copie de la scène et la texture des verres', () => {
    const apple = fichier(genererProjetApple(appli(...VERRE), { nom: 'v', source: 'v.humalis' } as never).fichiers, 'Jeux3D.swift');
    a(apple, /private func copierFondRefraction\(/);
    a(apple, /encCourant\.setFragmentTexture\(fond, index: 16\)/);
    a(apple, /v\.framebufferOnly = false/);
    pas(apple, /@fines|@eau/);
    const android = fichier(genererProjetAndroid(appli(...VERRE), { nom: 'v', source: 'v.humalis' } as never).fichiers, 'Jeux3D.kt');
    a(android, /private fun copierFondRefraction\(\): CibleEau\?/);
    a(android, /"uFondRefraction"\), 7\)/);
    pas(android, /@fines|@eau/);
    const windows = fichier(genererProjetWindows(appli(...VERRE), { nom: 'v', source: 'v.humalis' }).fichiers, 'Jeux3D.cs');
    a(windows, /private void CopierFondRefraction\(ID3D11DeviceContext c\)/);
    a(windows, /c\.PSSetShaderResource\(16, vueFondRefraction\)/);
    pas(windows, /@fines/);
  });
});

describe('R4d — le vent dans les moteurs', () => {
  const a = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(true);
  const pas = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(false);
  const AU_VENT: [string[], string[]] = [['vent venant de 1, 0, 0,3 avec force 0,5', 'modeles "sapin.glb" selon arbres avec feuillage'], ['variable arbres = [fiche avec x 0 et y 0 et z 0, fiche avec x 4 et y 0 et z 0]']];
  const SANS_FEUILLAGE: [string[], string[]] = [['modeles "sapin.glb" selon arbres'], ['variable arbres = [fiche avec x 0 et y 0 et z 0]']];
  it('web : les modèles avec feuillage plient (ombres comprises) ; sans vent, rien', () => {
    const projet = (l: [string[], string[]]) => genererProjetMoteur(appli(...l), { nom: 'v', source: 'v.humalis' });
    const f = projet(AU_VENT);
    const js = f.get('src/humalis/jeux3d.js') as string;
    const pages = [...f.entries()].filter(([c]) => !c.endsWith('jeux3d.js')).map(([, t]) => String(t)).join('\n');
    a(js, /function programmeVent\(gl, prog\)/);
    a(js, /function lierPlie\(gl, t, p\)/);
    a(js, /PL: p\.plie \? f\(p\.plie\) : null/);
    a(js, /programmeVent\(gl, decoupe \? mt\.mx\.ombreInst : m\.ombreInst\)/);
    pas(js, /@vent|@!vent|@sources/);
    a(pages, /fe: true/);
    a(pages, /vent: \{ x: 0\.95\d*, z: 0\.28\d*, f: 0\.5 \}/);
    const sans = projet(SANS_FEUILLAGE).get('src/humalis/jeux3d.js') as string;
    pas(sans, /programmeVent|lierPlie|VENT_GLSL/);
  });
});

describe('R4d — le vent sur Android', () => {
  const a = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(true);
  const pas = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(false);
  const fichier = (f: Map<string, string | Uint8Array>, fin: string) => String([...f.entries()].find(([c]) => c.endsWith(fin))![1]);
  const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].map(String).join('\n');
  it('les modèles avec feuillage plient (ombres et vagues comprises) ; sans vent, rien', () => {
    const f = genererProjetAndroid(appli(['vent venant de 1, 0, 0,3 avec force 0,5', 'modeles "sapin.glb" selon arbres avec feuillage', 'eau a 0, 0, 5 de 10 par 3 avec vagues 0,2'], ['variable arbres = [fiche avec x 0 et y 0 et z 0]']), { nom: 'v', source: 'v.humalis' } as never).fichiers;
    const j = fichier(f, 'Jeux3D.kt');
    a(j, /private fun programmeVent\(prog: Int\): Int/);
    a(j, /fun activerOmbreVent\(/);
    a(j, /val progI = ventSi\(f, 1, /);
    a(j, /eauProgVent = programme\(/);
    a(j, /val feuillage: Boolean = false,/);
    pas(j, /@vent|@!vent|@sources|@fines/);
    a(tout(f), /feuillage = true/);
    a(tout(f), /vent = floatArrayOf\(0\.95\d*f, 0\.28\d*f, 0\.5f\)/);
    const sans = fichier(genererProjetAndroid(appli(['modeles "sapin.glb" selon arbres'], ['variable arbres = [fiche avec x 0 et y 0 et z 0]']), { nom: 'v', source: 'v.humalis' } as never).fichiers, 'Jeux3D.kt');
    pas(sans, /programmeVent|VENT_GLSL|sourcesProgrammes/);
  });
});

describe('R4d — le vent sur Apple et Windows', () => {
  const a = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(true);
  const pas = (texte: string, motif: RegExp) => expect(motif.test(texte), String(motif)).toBe(false);
  const fichier = (f: Map<string, string | Uint8Array>, fin: string) => String([...f.entries()].find(([c]) => c.endsWith(fin))![1]);
  const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].map(String).join('\n');
  const AVEC = ['vent venant de 1, 0, 0,3 avec force 0,5', 'modeles "sapin.glb" selon arbres avec feuillage', 'modele "sapin.glb" a 3, 0, 0 avec feuillage', 'eau a 0, 0, 5 de 10 par 3 avec vagues 0,2'];
  const SANS = ['modeles "sapin.glb" selon arbres', 'eau a 0, 0, 5 de 10 par 3 avec vagues 0,2'];
  const ARBRES = ['variable arbres = [fiche avec x 0 et y 0 et z 0]'];
  it('Apple : les pipelines « vent » sont tirés des pipelines retenus, ombres et vagues comprises ; sans vent, rien', () => {
    const f = genererProjetApple(appli(AVEC, ARBRES), { nom: 'v', source: 'v.humalis' } as never).fichiers;
    const j = fichier(f, 'Jeux3D.swift');
    a(j, /private func pipelineVent\(_ etat: MTLRenderPipelineState\) -> MTLRenderPipelineState\?/);
    a(j, /dessin = try pipelineRetenu\(d, sourceBase\)/);
    a(j, /dessinOmbreInstances = try pipelineRetenu\(ombI, sourceBase\)/);
    a(j, /return try pipelineRetenu\(d, sourceMatiere\)/);
    a(j, /func ombreVent\(/);
    a(j, /ventEnCours = vd; tracerInstances\(/);
    a(j, /dessinsEauVent\[hd\] = try appareil\.makeRenderPipelineState/);
    a(j, /r\.append\(SIMD4\(Float\(cos\(a\)\), Float\(sin\(a\)\), 0, 0\)\)/);
    a(j, /var feuillage = false/);
    a(j, /PL: p\["plie"\] == nil \? nil : f\(p\["plie"\]\)/);
    pas(j, /@vent|@!vent|@sources|@!sources|@fines|@eau|@realiste|@reflets/);
    // Les remplacements embarqués, appliqués à la bibliothèque de base, donnent la variante vérifiée.
    const tableau = /private let ventMsl: \[\(String, String\)\] = \[(.*)\]\n/.exec(j)![1]!;
    const paires = JSON.parse(`[${tableau.replace(/\("((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"\)/g, '["$1", "$2"]')}]`) as [string, string][];
    expect(paires.reduce((s, [x, y]) => s.split(x).join(y), MSL)).toBe(versVent(MSL, 'msl'));
    a(tout(f), /feuillage: true/);
    a(tout(f), /vent: SIMD3<Float>\(0\.95\d*, 0\.28\d*, 0\.5\)/);
    const sans = fichier(genererProjetApple(appli(SANS, ARBRES), { nom: 'v', source: 'v.humalis' } as never).fichiers, 'Jeux3D.swift');
    pas(sans, /pipelineVent|pipelineRetenu|ventMsl|feuillage|dessinsEauVent|sourceBase/);
  });
  it('Windows : les sommets « vent » tirés du HLSL de la scène, ombres et vagues comprises ; sans vent, rien', () => {
    const f = genererProjetWindows(appli(AVEC, ARBRES), { nom: 'v', source: 'v.humalis' }).fichiers;
    const j = fichier(f, 'Jeux3D.cs');
    a(j, /Vent3dHumalis\.VersVent\(/);
    a(j, /VsVent\(/);
    a(j, /OmbreVent\(/);
    a(j, /cbVent/);
    a(j, /uVentEau/);
    a(j, /public bool Feuillage/);
    pas(j, /@vent|@!vent|@sources|@!sources|@fines|@eau|@realiste|@reflets/);
    a(tout(f), /Feuillage = true/);
    a(tout(f), /Vent = new\[\] \{ 0\.95\d*f, 0\.28\d*f, 0\.5f \}/);
    const sans = fichier(genererProjetWindows(appli(SANS, ARBRES), { nom: 'v', source: 'v.humalis' }).fichiers, 'Jeux3D.cs');
    pas(sans, /Vent3dHumalis|VsVent|OmbreVent|cbVent|Feuillage|uVentEau/);
    // Les remplacements embarqués, appliqués au HLSL de la scène, donnent la variante vérifiée.
    const tableau = /private static readonly \(string Avant, string Apres\)\[\] Remplacements = \{ (.*) \};\n/.exec(j)![1]!;
    const paires = JSON.parse(`[${tableau.replace(/\("((?:[^"\\]|\\.)*)", "((?:[^"\\]|\\.)*)"\)/g, '["$1", "$2"]')}]`) as [string, string][];
    expect(paires.reduce((s, [x, y]) => s.split(x).join(y), HLSL)).toBe(versVent(HLSL, 'hlsl'));
  });
});

describe('R4c — Windows : un transparent qui ne réfracte pas reste un transparent', () => {
  it('la ligne de la réfraction ne s’intercale pas entre « transparent » et son « sinon » (sinon il est aussi dessiné opaque)', () => {
    const f = genererProjetWindows(appli(['cube a 0, 1, 0 de 1 par 1 par 1 avec materiau "verre"', 'sphere a 2, 1, 0 de rayon 0,5 avec materiau "carrosserie"'], ['materiau "verre" avec couleur "#ffffff" et transparence 0,5', 'materiau "carrosserie" avec couleur "#b0141c" et vernis 1']), { nom: 'v', source: 'v.humalis' }).fichiers;
    const j = String([...f.entries()].find(([c]) => c.endsWith('Jeux3D.cs'))![1]);
    expect(j).toMatch(/refractionIci = true;/);
    expect(j).not.toMatch(/refractionIci = true;\n\s*else /);
  });
});
