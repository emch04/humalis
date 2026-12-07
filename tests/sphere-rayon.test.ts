// La sphère dessinée a le rayon écrit, sur les quatre cibles (défaut relevé pendant R4d, corrigé sur décision du
// responsable) : la sphère unité des moteurs a un rayon de 1, et elle était mise à l'échelle 2 × rayon ;
// « sphere … de rayon 0,6 » sortait avec un rayon de 1,2, alors que la physique (Jolt), la navigation, la vue de dessus
// et la cuisson de la lumière prennent le rayon écrit.
// - l'échelle que chaque moteur donne à la sphère, multipliée par le rayon de sa sphère unité, est le rayon écrit ;
// - la forme physique et les triangles de la cuisson ont ce même rayon.
import { describe, it, expect } from 'vitest';
import { sinus, cosinus } from '../src/cibles/commun/maths-exactes.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { solideDe } from '../src/ri/navigation/geometrie.js';

const RAYON = 0.6;
const app = () => {
  const r = compiler(programme('page "boule" :', '>titre "Boule"', '>scene 3d "boule" de 960 par 540 avec description "Une boule" :', '>>camera a 0, 2, 8 regardant 0, 1, 0', '>>plan a 0, 0, 0 de 12 par 12', '>>sphere a 0, 1, 0 de rayon 0,6 avec couleur "#3d6b8c"'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const fichier = (f: Map<string, string | Uint8Array>, fin: string) => [...f.entries()].find(([c]) => c.endsWith(fin))![1] as string;

/**
 * Les échelles données à une sphère dans un moteur : chaque « sphere ? [a, b, c] » (ou « sphere") floatArrayOf(a, b, c) »),
 * dont le premier terme est évalué en JavaScript avec f.r = RAYON (les conversions de type retirées).
 */
function echelles(code: string, motif: RegExp): number[] {
  const trouves = [...code.replace(/nombre\(f\.r, 1\)/g, 'f.r').matchAll(motif)].map((m) => m[1]!);
  expect(trouves.length).toBeGreaterThanOrEqual(2); // l'ombre et la scène
  return trouves.map((terme) => {
    const js = terme.replace(/\(float\)|Float|\.toFloat\(\)/g, '');
    return new Function('f', `return ${js};`)({ r: RAYON, R: RAYON }) as number;
  });
}

/** Le rayon de la sphère unité : le plus grand écart d'un sommet au centre (web : la fonction exécutée). */
function rayonUniteWeb(js: string): number {
  const debut = js.indexOf('function geometrieSphere() {');
  const corps = js.slice(debut, js.indexOf('\n}\n', debut) + 2);
  const g = new Function('sinusExactHumalis', 'cosinusExactHumalis', `${corps}\nreturn geometrieSphere();`)(sinus, cosinus) as { p: number[] };
  let r = 0;
  for (let i = 0; i < g.p.length; i += 3) r = Math.max(r, Math.hypot(g.p[i]!, g.p[i + 1]!, g.p[i + 2]!));
  return r;
}

describe('La sphère dessinée a le rayon écrit', () => {
  it('web : sphère unité de rayon 1, échelle = rayon', () => {
    const js = genererProjetMoteur(app(), { nom: 'boule', source: 'boule.humalis' }).get('src/humalis/jeux3d.js') as string;
    expect(rayonUniteWeb(js)).toBeCloseTo(1, 6);
    for (const e of echelles(js, /f\.g === 'sphere' \? \[([^,\]]+),/g)) expect(e * rayonUniteWeb(js)).toBeCloseTo(RAYON, 9);
  });

  it('Apple : échelle = rayon (sphère unité de rayon 1)', () => {
    const s = fichier(genererProjetApple(app(), { nom: 'boule', source: 'boule.humalis' }).fichiers, 'Jeux3D.swift');
    expect(s).toContain('let v: [Float] = [sin(t) * cos(f), cos(t), -sin(t) * sin(f)]');
    for (const e of echelles(s, /f\.genre == "sphere" \? \[([^,\]]+),/g)) expect(e).toBeCloseTo(RAYON, 6);
  });

  it('Android : échelle = rayon (sphère unité de rayon 1)', () => {
    const s = fichier(genererProjetAndroid(app(), { nom: 'boule', source: 'boule.humalis' }).fichiers, 'Jeux3D.kt');
    expect(s).toContain('P.add((sin(t) * cos(f)).toFloat()); P.add(cos(t).toFloat()); P.add((-sin(t) * sin(f)).toFloat())');
    for (const e of echelles(s, /f\.genre == "sphere"\) floatArrayOf\(([^,]+?\.toFloat\(\)),/g)) expect(e).toBeCloseTo(RAYON, 6);
  });

  it('Windows : échelle = rayon (sphère unité de rayon 1)', () => {
    const s = fichier(genererProjetWindows(app(), { nom: 'boule', source: 'boule.humalis' }).fichiers, 'Jeux3D.cs');
    expect(s).toContain('P.Add((float)(Math.Sin(t) * Math.Cos(f))); P.Add((float)Math.Cos(t)); P.Add((float)(-Math.Sin(t) * Math.Sin(f)));');
    for (const e of echelles(s, /f\.Genre == "sphere" \? new\[\] \{ ([^,}]+),/g)) expect(e).toBeCloseTo(RAYON, 6);
  });

  it('la forme pour la physique et la cuisson de la lumière : le même rayon', () => {
    const solide = solideDe({ g: 'sphere', x: 0, y: 1, z: 0, r: RAYON })!;
    let r = 0;
    for (let i = 0; i < solide.sommets.length; i += 3) r = Math.max(r, Math.hypot(solide.sommets[i]!, solide.sommets[i + 1]! - 1, solide.sommets[i + 2]!));
    expect(r).toBeCloseTo(RAYON, 6);
  });
});
