// Le rendu réaliste, palier R3 : le coût des nouveaux effets dans le bandeau des mesures (plan R3, § 3.7).
// - « reflets écran » entre dans la ligne « Réaliste » (c'est une passe de la chaîne d'image) ;
// - l'eau, les rayons du soleil, la lumière qui suit le soleil (noyau sur la carte) et la capture d'un lieu de reflets
//   ont leur ligne « R3 · … », car ils sont dessinés pendant la scène (déjà comptés dans « scène ») ;
// - une application sans phrase de R3 garde son code (empreintes de tests/rendu-r3-identite.test.ts).
import { describe, it, expect } from 'vitest';
import { texteEffets } from '../src/cibles/commun/rendu-realiste.js';
import { texteR3 } from '../src/cibles/commun/mesures-scene.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

describe('R3 — mesures : les textes', () => {
  it('la ligne R3 : les effets mesurés, puis la capture à part', () => {
    expect(texteR3({ eauMs: 0.62, rayonsMs: 0.8, indirecteMs: 0.41, captureMs: 3.2 })).toBe('R3 · eau 0,6 · rayons 0,8 · indirecte 0,4 ms · capture 3,2 ms');
    expect(texteR3({ eauMs: 0.62 })).toBe('R3 · eau 0,6 ms');
    expect(texteR3({ captureMs: 3.24 })).toBe('R3 · capture 3,2 ms');
    expect(texteR3({})).toBe('');
  });
  it('la ligne Réaliste : les reflets à l’écran après l’ombre de contact', () => {
    expect(texteEffets({ echelle: 0.9, sceneMs: 4.1, contactMs: 0.6, ecranMs: 0.74, lissageMs: 0.5 })).toBe('Réaliste 90 % · scène 4,1 · contact 0,6 · reflets écran 0,7 · lissage 0,5 ms');
  });
});

const src = (lignes: string[]) =>
  programme(
    'page "bassin" :',
    '>materiau "sol" avec couleur "#c8ccd2" et metal 1 et rugosite 0,05',
    '>titre "Bassin"',
    '>scene 3d "bassin" de 960 par 540 avec description "Un bassin" :',
    '>>montrer les mesures de la scene',
    '>>camera a 0, 2, 8 regardant 0, 1, 0',
    '>>lumiere du soleil venant de 0,7, -0,55, 0,45 avec intensite 3 et ombres sur 30 metres',
    '>>plan a 0, 0, 0 de 12 par 12 avec materiau "sol"',
    ...lignes.map((l) => `>>${l}`),
  );
const app = (lignes: string[]) => compiler(src(lignes)).application!;
const o = { nom: 'bassin', source: 'bassin.humalis' };
const R3 = ['brouillard entre 12 et 120 metres avec couleur "#c9b9a8" et rayons du soleil', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres', 'eau a 3, 0,3, 4 de 4 par 2 avec couleur "#2f6f73" et vagues 0,08'];
const fichier = (f: Map<string, string | Uint8Array>, fin: string) => {
  const cle = [...f.keys()].find((k) => k.endsWith(fin));
  if (!cle) throw new Error(`fichier absent : ${fin}`);
  return f.get(cle) as string;
};

describe('R3 — mesures : le web', () => {
  it('sans phrase de R3 : ni ligne R3, ni accroche oubliée', () => {
    const f = genererProjetMoteur(app([]), o);
    expect(fichier(f, 'humalis/mesures.js')).not.toMatch(/R3|r3mesures|@effets/);
    expect(fichier(f, 'humalis/jeux3d.js')).not.toMatch(/noterR3|enregistrerR3Mesures|r3mesures/);
  });
  it('eau, rayons, lieu de reflets : chacun noté, et la ligne R3 envoyée au bandeau', () => {
    const f = genererProjetMoteur(app(R3), o);
    const m = fichier(f, 'humalis/mesures.js');
    expect(m).toMatch(/export function enregistrerR3Mesures\(id, texte\)/);
    expect(m).not.toMatch(/@effets|@r3mesures|@!r3mesures/);
    const j = fichier(f, 'humalis/jeux3d.js');
    for (const cle of ['eauMs', 'rayonsMs', 'captureMs']) expect(j).toContain(`'${cle}'`);
    expect(j).toMatch(/enregistrerR3Mesures\(options\.id, texteR3\(/);
    expect(j).not.toMatch(/@r3mesures/);
  });
  it('qui suit le soleil : la durée du noyau (tranche refaite et relue)', () => {
    const f = genererProjetMoteur(app(['lumiere indirecte qui suit le soleil', 'ciel avec heure 15 et nuages 0,2']), o);
    expect(fichier(f, 'humalis/jeux3d.js')).toMatch(/indirecteMs/);
  });
  it('rendu réaliste et lieu de reflets : « reflets écran » dans la ligne Réaliste', () => {
    const f = genererProjetMoteur(app(['rendu realiste', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres']), o);
    expect(fichier(f, 'humalis/realiste.js')).toContain("['reflets écran', 'ecranMs']");
    const sans = genererProjetMoteur(app(['rendu realiste']), o);
    expect(fichier(sans, 'humalis/realiste.js')).not.toContain('reflets écran');
  });
});

describe('R3 — mesures : Apple, Android, Windows', () => {
  it('Apple : noterR3 dans les mesures, et les quatre effets notés par la carte graphique', () => {
    const sans = genererProjetApple(app([]), o).fichiers;
    expect(fichier(sans, 'Humalis/Mesures.swift')).not.toMatch(/noterR3|@effets|r3mesures/);
    expect(fichier(sans, 'Humalis/Jeux3D.swift')).not.toMatch(/noterR3|r3mesures|DureesR3/);
    const f = genererProjetApple(app([...R3, 'lumiere indirecte qui suit le soleil', 'ciel avec heure 15 et nuages 0,2']), o).fichiers;
    expect(fichier(f, 'Humalis/Mesures.swift')).toMatch(/func noterR3\(_ id: String, _ texte: String\)/);
    const j = fichier(f, 'Humalis/Jeux3D.swift');
    for (const cle of ['"eau"', '"rayons"', '"capture"', '"indirecte"']) expect(j).toContain(cle);
    expect(j).toMatch(/MesuresHumalis\.commun\.noterR3\(/);
    expect(j).not.toMatch(/@r3mesures/);
    const r = genererProjetApple(app(['rendu realiste', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres']), o).fichiers;
    expect(fichier(r, 'Humalis/Realiste.swift')).toContain('("reflets écran", "ecran")');
  });
  it('Android : noterR3 dans les mesures, les quatre effets notés (glFinish)', () => {
    const sans = genererProjetAndroid(app([]), o).fichiers;
    expect(fichier(sans, 'Mesures.kt')).not.toMatch(/noterR3|@effets|r3mesures/);
    const f = genererProjetAndroid(app([...R3, 'lumiere indirecte qui suit le soleil', 'ciel avec heure 15 et nuages 0,2']), o).fichiers;
    expect(fichier(f, 'Mesures.kt')).toMatch(/fun noterR3\(id: String, texte: String\)/);
    const j = fichier(f, 'Jeux3D.kt');
    for (const cle of ['"eau"', '"rayons"', '"capture"', '"indirecte"']) expect(j).toContain(cle);
    expect(j).toMatch(/MesuresHumalis\.noterR3\(/);
    expect(j).not.toMatch(/@r3mesures/);
  });
  it('Windows : NoterR3 dans les mesures, les quatre effets notés, « reflets écran » avec le rendu réaliste', () => {
    const sans = genererProjetWindows(app([]), o).fichiers;
    expect(fichier(sans, 'Humalis/Mesures.cs')).not.toMatch(/NoterR3|@effets|r3mesures/);
    const f = genererProjetWindows(app([...R3, 'lumiere indirecte qui suit le soleil', 'ciel avec heure 15 et nuages 0,2']), o).fichiers;
    expect(fichier(f, 'Humalis/Mesures.cs')).toMatch(/public static void NoterR3\(string id, string texte\)/);
    const j = fichier(f, 'Humalis/Jeux3D.cs');
    for (const cle of ['"eau"', '"rayons"', '"capture"', '"indirecte"']) expect(j).toContain(cle);
    expect(j).toMatch(/MesuresHumalis\.NoterR3\(/);
    expect(j).not.toMatch(/@r3mesures/);
    const r = genererProjetWindows(app(['rendu realiste', 'reflets a 0, 2, 0 dans 12 par 4 par 12 metres']), o).fichiers;
    expect(fichier(r, 'Humalis/Realiste.cs')).toContain('("reflets écran", "ecran")');
  });
});
