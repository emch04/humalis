import { describe, expect, it } from 'vitest';
import { RETARD_AFFICHAGE, horlogeSalon, interpolerSalon, type EchantillonSalon } from '../src/cibles/commun/salons-interpolation.js';

// Le lissage des autres joueurs (étape 6D) : x, y, z et rotation entre deux états reçus ; le reste prend le dernier.
// La même formule est recopiée dans les bibliothèques du moteur, d'Apple, d'Android et de Windows.

const e = (h: number, d: Record<string, unknown>): EchantillonSalon => ({ h, d });

describe('interpolerSalon', () => {
  it('entre deux états : x, y, z au prorata du temps', () => {
    const r = interpolerSalon([e(1000, { x: 0, y: 10, z: -4 }), e(1050, { x: 100, y: 20, z: 4 })], 1025);
    expect(r).toEqual({ x: 50, y: 15, z: 0 });
  });

  it('avant le premier état : le premier ; après le dernier : on tient le dernier, sans deviner', () => {
    const liste = [e(1000, { x: 0 }), e(1050, { x: 100 })];
    expect(interpolerSalon(liste, 900)).toEqual({ x: 0 });
    expect(interpolerSalon(liste, 2000)).toEqual({ x: 100 });
    expect(interpolerSalon([], 1000)).toEqual({});
  });

  it('la rotation passe par le plus court chemin (359 → 1 passe par 0)', () => {
    const r = interpolerSalon([e(0, { rotation: 359 }), e(100, { rotation: 1 })], 50);
    expect(((r.rotation as number) + 360) % 360).toBeCloseTo(0, 6);
    const r2 = interpolerSalon([e(0, { rotation: 10 }), e(100, { rotation: 350 })], 25);
    expect(r2.rotation).toBeCloseTo(5, 6);
  });

  it('les autres champs prennent la valeur de l\'état d\'avant ; un champ non numérique n\'est pas lissé', () => {
    const r = interpolerSalon([e(0, { x: 0, vie: 3, nom: 'Camille', y: 'haut' }), e(100, { x: 10, vie: 2, nom: 'Alex', y: 'bas' })], 60);
    expect(r).toEqual({ x: 6, vie: 3, nom: 'Camille', y: 'haut' });
  });

  it('un champ qui apparaît seulement dans le second état n\'est pas inventé avant lui', () => {
    const r = interpolerSalon([e(0, { x: 0 }), e(100, { x: 10, z: 5 })], 50);
    expect(r).toEqual({ x: 5 });
  });
});

describe('horlogeSalon', () => {
  it('estime l\'horloge du serveur par le plus petit écart vu, et affiche 100 ms en arrière', () => {
    const horloge = horlogeSalon();
    horloge.recevoir(10_000, 5_000);
    horloge.recevoir(10_090, 5_050);
    horloge.recevoir(10_100, 5_100);
    // Le plus petit écart vu : 10 100 - 5 100 = 5 000.
    expect(horloge.affichage(10_200)).toBe(10_200 - 5_000 - RETARD_AFFICHAGE);
  });

  it('remonte doucement si le réseau ralentit pour de bon', () => {
    const horloge = horlogeSalon();
    horloge.recevoir(1_000, 0);
    for (let i = 1; i <= 200; i++) horloge.recevoir(1_000 + i * 50 + 80, i * 50);
    const decalage = 1_000 + 200 * 50 - horloge.affichage(1_000 + 200 * 50) - RETARD_AFFICHAGE;
    expect(decalage).toBeGreaterThan(1_050);
    expect(decalage).toBeLessThanOrEqual(1_080);
  });

  it('ne recule jamais l\'affichage', () => {
    const horloge = horlogeSalon();
    horloge.recevoir(1_000, 0);
    const a = horloge.affichage(1_200);
    horloge.recevoir(1_210, 300);
    expect(horloge.affichage(1_210)).toBeGreaterThanOrEqual(a);
  });
});

describe('la formule recopiée dans les bibliothèques des cibles', () => {
  it('le module du moteur interpole comme la référence (mille cas tirés au hasard)', async () => {
    const { SALONS_JS } = await import('../src/cibles/commun/salons-js.js');
    const source = /export function interpolerSalon[\s\S]*?\n}\n/.exec(SALONS_JS)![0].replace('export ', '');
    const moteur = new Function(`${source}; return interpolerSalon;`)() as typeof interpolerSalon;
    let graine = 7;
    const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 1000; i++) {
      const n = 1 + Math.floor(hasard() * 4);
      const liste: EchantillonSalon[] = [];
      let h = 1000;
      for (let k = 0; k < n; k++) {
        h += 10 + Math.floor(hasard() * 80);
        liste.push(e(h, { x: hasard() * 800, y: hasard() * 600, z: hasard() * 10 - 5, rotation: hasard() * 720 - 360, vie: Math.floor(hasard() * 3) }));
      }
      const t = 950 + hasard() * (h - 900);
      expect(moteur(liste, t)).toEqual(interpolerSalon(liste, t));
    }
  });

  it('Swift, Kotlin et C# portent le même retard, la même remontée et le même plus court chemin', async () => {
    const { SALONS_SWIFT } = await import('../src/cibles/apple/salons.js');
    const { SALONS_KT } = await import('../src/cibles/android/salons.js');
    const { SALONS_CS } = await import('../src/cibles/windows/salons.js');
    for (const [cible, code] of [['Swift', SALONS_SWIFT], ['Kotlin', SALONS_KT], ['C#', SALONS_CS]] as const) {
      expect(code, cible).toMatch(/(retard|RETARD|Retard)\s*=\s*100(\.0)?\b/);
      expect(code, cible).toMatch(/(remontee|REMONTEE|Remontee)\s*=\s*0\.5\b/);
      expect(code, cible).toMatch(/360(\.0)?\)?\s*\+\s*540(\.0)?\)?\s*(%|\.truncatingRemainder\(dividingBy:)\s*360(\.0)?\)?\s*-\s*180/);
      for (const champ of ['"x"', '"y"', '"z"', '"rotation"']) expect(code, cible).toContain(champ);
    }
  });
});
