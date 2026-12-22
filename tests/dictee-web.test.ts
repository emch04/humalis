import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dicteeJs, TEXTE_DICTE_JS } from '../src/cibles/commun/dictee-web.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { compiler } from '../src/compilateur.js';
import { CAS_DU_TEXTE } from './aide-dictee.js';
import { page } from './dictee.test.js';

const app = (p: string, ...plus: string[]) => compiler(page(p, ...plus)).application!;

describe('le texte dicté', () => {
  const texteDicte = new Function(`${TEXTE_DICTE_JS}; return texteDicte;`)() as (lire: () => string, ecrire: (t: string) => void) => (texte: string, sure: boolean) => void;
  it.each(CAS_DU_TEXTE)('$nom', ({ depart, pas, attendu }) => {
    let champ = depart;
    const poser = texteDicte(() => champ, (t) => { champ = t; });
    for (const p of pas) { if ('tape' in p) champ = p.tape; else poser(p.dit, p.sure === true); }
    expect(champ).toBe(attendu);
  });
});

/** Un faux moteur du navigateur : l'essai choisit ce qu'il entend, et quand il s'arrête. */
class Ecoute {
  static toutes: Ecoute[] = [];
  lang = ''; continuous = false; interimResults = false; processLocally = false;
  onresult!: (e: object) => void; onerror!: (e: object) => void; onend!: () => void;
  finie = false;
  start() { Ecoute.toutes.push(this); }
  stop() { this.finir(); }
  finir() { if (!this.finie) { this.finie = true; queueMicrotask(() => this.onend()); } }
  dire(transcript: string, isFinal = false) { this.onresult({ resultIndex: 0, results: [Object.assign([{ transcript }], { isFinal })] }); }
  rater(error: string) { this.onerror({ error }); this.finir(); }
}

describe('le moteur du navigateur', () => {
  let m: any, dossier = '', messages: string[], champ = '', etat: string, installee: boolean;
  const charger = async (phrase: string, moteur: unknown) => {
    vi.stubGlobal('SpeechRecognition', moteur);
    vi.stubGlobal('window', { dispatchEvent: (e: { detail: { texte: string } }) => { messages.push(e.detail.texte); return true; } });
    vi.stubGlobal('CustomEvent', class { detail: unknown; constructor(_n: string, o: { detail: unknown }) { this.detail = o.detail; } });
    dossier = mkdtempSync(join(tmpdir(), 'humalis-dictee-'));
    writeFileSync(join(dossier, 'package.json'), '{"type":"module"}');
    writeFileSync(join(dossier, 'moteur.js'), 'export const signal = (v) => ({ v });\nexport const nettoyer = () => {};\n');
    writeFileSync(join(dossier, 'dictee.js'), dicteeJs(app(phrase)));
    m = await import(/* @vite-ignore */ pathToFileURL(join(dossier, 'dictee.js')).href);
  };
  const recent = () => Object.assign(class extends Ecoute {}, { available: async () => etat, install: async () => installee });
  const dicter = (o: object = {}, essai = false) => m.dicter(() => champ, (t: string) => { champ = t; }, { langue: 'fr', ...o }, essai) as Promise<boolean>;
  const souffler = (ms = 5) => new Promise((ok) => setTimeout(ok, ms));
  const derniere = () => Ecoute.toutes.at(-1)!;
  beforeEach(() => { Ecoute.toutes = []; messages = []; champ = ''; etat = 'available'; installee = true; });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); rmSync(dossier, { recursive: true, force: true }); });

  it('écrit au fil de la voix, sur l’appareil, et rend la main à « arreter la dictee »', async () => {
    await charger('dicter dans brouillon', recent());
    const fin = dicter(); await souffler();
    expect(m.uneDicteeEnCours()).toBe(true);
    expect([derniere().lang, derniere().continuous, derniere().interimResults, derniere().processLocally]).toEqual(['fr-FR', true, true, true]);
    derniere().dire('bonjour'); expect(champ).toBe('Bonjour');
    derniere().dire('bonjour à tous', true); expect(champ).toBe('Bonjour à tous');
    m.arreterDictee();
    expect(await fin).toBe(true);
    expect([m.uneDicteeEnCours(), champ, messages]).toEqual([false, 'Bonjour à tous', []]);
  });
  it('le navigateur s’arrête après une phrase : l’écoute reprend, sans perdre les derniers mots', async () => {
    await charger('dicter dans brouillon', recent());
    const fin = dicter(); await souffler(320);
    derniere().dire('un deux'); derniere().finir(); await souffler();
    expect(Ecoute.toutes).toHaveLength(2);
    derniere().rater('no-speech'); await souffler();
    expect(Ecoute.toutes).toHaveLength(3);
    derniere().dire('trois', true); m.arreterDictee(); await fin;
    expect([champ, messages]).toEqual(['Un deux trois', []]);
  });
  it('la langue s’installe d’abord ; l’installation ratée ou sans fin le dit', async () => {
    etat = 'downloadable';
    await charger('dicter dans brouillon', recent());
    let fin = dicter(); await souffler(); expect(derniere().processLocally).toBe(true); m.arreterDictee(); await fin;
    installee = false;
    expect(await dicter()).toBe(false);
    expect(messages).toEqual(["La langue de la dictée s'installe sur l'appareil : réessayez dans un moment."]);
    vi.useFakeTimers();
    vi.stubGlobal('SpeechRecognition', undefined);
    const sansFin = Object.assign(class extends Ecoute {}, { available: async () => 'downloading', install: () => new Promise(() => {}) });
    vi.useRealTimers(); await charger('dicter dans brouillon', sansFin); vi.useFakeTimers();
    fin = dicter(); await vi.advanceTimersByTimeAsync(60_001);
    expect(await fin).toBe(false);
  });
  it('« arreter la dictee » n’attend pas la fin de l’installation', async () => {
    etat = 'downloadable';
    await charger('dicter dans brouillon', Object.assign(class extends Ecoute {}, { available: async () => etat, install: () => new Promise(() => {}) }));
    const fin = dicter(); await souffler(); m.arreterDictee();
    expect([await fin, messages, Ecoute.toutes.length, m.uneDicteeEnCours()]).toEqual([true, [], 0, false]);
  }, 2000);
  it('sans « sinon en ligne », un navigateur qui ne garantit rien n’écoute jamais', async () => {
    for (const moteur of [class extends Ecoute {}, undefined]) {
      await charger('dicter dans brouillon', moteur);
      expect(await dicter()).toBe(false);
      m.dicteePossible(); await souffler();
      expect(m.dicteePossible()).toBe(false);
    }
    etat = 'unavailable'; await charger('dicter dans brouillon', recent());
    expect(await dicter()).toBe(false);
    expect(Ecoute.toutes).toEqual([]);
    expect(messages).toEqual(["La dictée n'est pas disponible sur cet appareil.", "La dictée n'est pas disponible sur cet appareil.", 'Cet appareil ne connaît pas encore cette langue pour la dictée.']);
  });
  it('avec « sinon en ligne », il écoute ; l’appareil passe toujours avant', async () => {
    await charger('dicter dans brouillon sinon en ligne', class extends Ecoute {});
    m.dicteePossible(); await souffler(); expect(m.dicteePossible()).toBe(true);
    let fin = dicter({ enLigne: true }); await souffler(); expect(Ecoute.toutes).toHaveLength(1); m.arreterDictee(); expect(await fin).toBe(true);
    await charger('dicter dans brouillon sinon en ligne', recent());
    fin = dicter({ enLigne: true }); await souffler(); expect(derniere().processLocally).toBe(true); m.arreterDictee(); await fin;
    etat = 'downloadable'; fin = dicter({ enLigne: true }); await souffler(); expect(derniere().processLocally).toBe(false); m.arreterDictee(); await fin;
  });
  it('la suite attend que le micro soit rendu', async () => {
    await charger('dicter dans brouillon', recent());
    await m.finDeLaDictee();
    void dicter(); await souffler();
    await m.finDeLaDictee();
    expect([m.uneDicteeEnCours(), derniere().finie]).toEqual([false, true]);
  });
  it('un refus se lit, ou passe à « si erreur » ; ce qui est écrit reste', async () => {
    await charger('dicter dans brouillon', recent());
    let fin = dicter(); await souffler(); derniere().dire('début'); derniere().rater('not-allowed');
    expect([await fin, messages, champ, m.uneDicteeEnCours()]).toEqual([false, ["L'accès au micro est refusé sur cet appareil."], 'Début', false]);
    fin = dicter({}, true); await souffler(); derniere().rater('network');
    await expect(fin).rejects.toThrow('La dictée a besoin du réseau');
    await expect(dicter({ occupe: () => true }, true)).rejects.toThrow('Le micro sert déjà');
  });
  it('30 secondes de silence, ou dix minutes, finissent l’écoute sans erreur', async () => {
    await charger('dicter dans brouillon', recent());
    vi.useFakeTimers();
    let finie = false;
    void dicter().then((r) => { finie = r; });
    await vi.advanceTimersByTimeAsync(29_000); derniere().dire('je suis là', true);
    await vi.advanceTimersByTimeAsync(29_000); expect(finie).toBe(false);
    await vi.advanceTimersByTimeAsync(1_100); expect([finie, messages]).toEqual([true, []]);
    finie = false; void dicter().then((r) => { finie = r; });
    for (let i = 0; i < 29; i++) { await vi.advanceTimersByTimeAsync(20_000); derniere().dire(`mot${i}`, true); }
    expect(finie).toBe(false);
    await vi.advanceTimersByTimeAsync(20_100); expect(finie).toBe(true);
  });
});

describe('le code des pages', () => {
  const projet = (p: string, ...plus: string[]) => genererProjetMoteur(app(p, ...plus), { nom: 'essai', source: 'a.humalis' });
  const couche = (f: Map<string, unknown>) => String(f.get('src/couches/message.js') ?? [...f].find(([n, c]) => n.startsWith('src/couches/') && String(c).includes('dictee.js'))?.[1]);
  it('la page donne son champ et sa langue, et finit la dictée en partant', () => {
    const js = couche(projet('dicter en anglais dans champ "Message" sinon en ligne'));
    expect(js).toMatch(/import \{ [^}]*\bdicter\b[^}]*\} from '\.\.\/humalis\/dictee\.js'/);
    expect(js).toMatch(/if \(!\(await dicter\(\(\) => (\w+)\.v, \(\$dit\) => \{ \1\.v = \$dit; \}, \{ langue: 'en', enLigne: true \}\)\)\) return;/);
    expect(js).toContain('finirLaDicteeAvecLaPage();');
    expect(js).toContain('uneDicteeEnCours()');
    // Chaque nom importé existe : sinon la page ne démarre pas.
    const f = projet('dicter dans brouillon');
    for (const [, noms, module] of couche(f).matchAll(/import \{ ([^}]*) \} from '\.\.\/humalis\/([^']+)'/g)) {
      for (const nom of noms!.split(', ')) expect(String(f.get(`src/humalis/${module}`)), `${module} : ${nom}`).toMatch(new RegExp(`export (?:async )?(?:const|let|function\\*?|class) ${nom}\\b|export \\{[^}]*\\b${nom}\\b`));
    }
  });
  it('un enregistrement et une dictée ne se mêlent pas', () => {
    const js = couche(projet('dicter dans brouillon', '>variable son = rien', '>bouton "Son"', ">quand l'utilisateur clique sur \"Son\" :", '>>enregistrer audio dans son sans fenetre'));
    expect(js).toMatch(/arreterEnregistrement\(\);\s*if \(!\(await dicter/);
    expect(js).toMatch(/await finDeLaDictee\(\);\s*\{?\s*const resultatAppareil = await enregistrerSansFenetre/);
  });
  it('l’événement attend la dictée, et la page se lit sans erreur', () => {
    const js = couche(projet('dicter dans brouillon'));
    expect(js).toMatch(/async function \w+\(\) \{\s*if \(!\(await dicter/);
  });
  it('une page sans dictée n’en porte rien', () => {
    expect([...projet('changer n par 1').keys()]).toContain('src/humalis/dictee.js');
    const sans = genererProjetMoteur(compiler('page "a" :\n    titre "A"\n').application!, { nom: 'essai', source: 'a.humalis' });
    expect([...sans.keys()]).not.toContain('src/humalis/dictee.js');
  });
});
