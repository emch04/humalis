import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { ENREGISTREMENT_JS } from '../src/cibles/commun/enregistrement-web.js';
import { verifierVoixPourLaCible } from '../src/cibles/voix.js';
import { projetWeb } from './revue-400/aide-z7.js';

// « enregistrer audio dans note sans fenetre », « arreter l'enregistrement », « si un enregistrement est en cours ».

const PROGRAMME = [
  'page "dictee" :', '    titre "Dictée"', '    variable note = rien', '    variable envoyes = 0',
  '    bouton "Dicter"', "    quand l'utilisateur clique sur \"Dicter\" :",
  '        si un enregistrement est en cours :', "            arreter l'enregistrement",
  '        sinon :', '            enregistrer audio dans note sans fenetre', '            changer envoyes par envoyes + 1',
  '    si un enregistrement est en cours :', '        texte "Je t’écoute"',
  "    si un enregistrement n'est pas en cours :", '        texte "Prêt"',
].join('\n');
const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('les phrases', () => {
  it('se lisent, et disent ce qu’elles font', () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const lu = JSON.stringify(application);
    expect(lu).toContain('"type":"enregistrerAudio","variable":"note","sansFenetre":true');
    expect(lu).toContain('"operation":"arreterEnregistrement"');
    expect(lu.match(/"etat":"enregistre"/g)!.length).toBeGreaterThanOrEqual(3);
  });
  it('« enregistrer audio dans note » garde sa fenêtre', () => {
    const { application } = compiler(PROGRAMME.replace(' sans fenetre', ''));
    expect(JSON.stringify(application)).not.toContain('sansFenetre');
  });
  it('« enregistrement » reste un nom pour une variable', () => {
    expect(erreurs('page "p" :\n    titre "P"\n    variable enregistrement = "a"\n    si enregistrement est egal a "a" :\n        texte enregistrement')).toEqual([]);
  });
  it('une vidéo ne s’enregistre pas sans fenêtre, et le micro attend un geste', () => {
    expect(erreurs(PROGRAMME.replace('audio dans note', 'video dans note')).join()).toContain('une vidéo montre ce que la caméra voit');
    expect(erreurs('page "p" :\n    titre "P"\n    variable note = rien\n    quand la page se charge :\n        enregistrer audio dans note sans fenetre').join()).toContain('il lui faut le geste de la personne');
  });
  it('les cibles qui ne savent pas encore le faire le disent, avec la ligne', () => {
    const { application } = compiler(PROGRAMME);
    for (const cible of ['web', 'desktop', 'serveur']) expect(verifierVoixPourLaCible(application!, cible)).toEqual([]);
    for (const cible of ['apple', 'android', 'windows']) {
      const [d] = verifierVoixPourLaCible(application!, cible);
      expect(d!.message).toContain('sans fenetre » n\'est pas encore produit');
      expect(d!.ligne).toBe(10);
    }
  });
});

describe('le code produit pour le web', () => {
  it('importe le module, attend le fichier, et le jette avec la page', () => {
    const f = projetWeb(PROGRAMME);
    const page = [...f.entries()].find(([n, c]) => n.endsWith('.js') && String(c).includes('enregistrerSansFenetre()') && !n.endsWith('enregistrement.js'))![1] as string;
    expect(page).toMatch(/import \{ [^}]*enregistrerSansFenetre[^}]* \} from '\.\.?\/(?:humalis\/)?enregistrement\.js'/);
    expect(page).toContain('jeterAvecLaPage();');
    expect(page).toContain('unEnregistrementEnCours()');
    expect(String(f.get('src/humalis/enregistrement.js'))).toBe(ENREGISTREMENT_JS);
  });
});

describe('le micro', () => {
  let m: { enregistrerSansFenetre: () => Promise<File | null>; arreterEnregistrement: () => void; unEnregistrementEnCours: () => boolean };
  let pistes: { arretee: boolean; stop(): void }[], messages: string[], pagehide: () => void, repondre: ((v: unknown) => void) | undefined, refus: boolean, types: string[], vide: boolean;
  const g = globalThis as Record<string, any>;
  const avant = { navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), window: g.window, MediaRecorder: g.MediaRecorder, CustomEvent: g.CustomEvent, addEventListener: g.addEventListener };
  beforeEach(async () => {
    pistes = []; messages = []; repondre = undefined; refus = false; types = ['audio/webm;codecs=opus']; vide = false;
    const flux = () => { const p = { arretee: false, stop() { this.arretee = true; } }; pistes.push(p); return { getTracks: () => [p] }; };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: () => (refus ? Promise.reject(new Error('non')) : repondre === undefined ? Promise.resolve(flux()) : new Promise((ok) => { repondre = () => ok(flux()); })) } } });
    g.window = { dispatchEvent: (e: { detail: { texte: string } }) => { messages.push(e.detail.texte); return true; } };
    g.addEventListener = (nom: string, f: () => void) => { if (nom === 'pagehide') pagehide = f; };
    g.MediaRecorder = class {
      static isTypeSupported = (t: string) => types.includes(t);
      state = 'inactive'; mimeType: string; ondataavailable?: (e: unknown) => void; onstop?: () => void;
      constructor(_f: unknown, o?: { mimeType: string }) { this.mimeType = o?.mimeType ?? ''; }
      start() { this.state = 'recording'; }
      stop() { this.state = 'inactive'; queueMicrotask(() => { this.ondataavailable?.({ data: new Blob(vide ? [] : ['voix'], { type: this.mimeType }) }); this.onstop?.(); }); }
    };
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-enregistrement-'));
    writeFileSync(join(dossier, 'package.json'), '{"type":"module"}');
    writeFileSync(join(dossier, 'moteur.js'), 'export const signal = (v) => ({ v });\nexport const nettoyer = () => {};\n');
    writeFileSync(join(dossier, 'enregistrement.js'), ENREGISTREMENT_JS);
    m = await import(pathToFileURL(join(dossier, 'enregistrement.js')).href);
  });
  afterEach(() => {
    if (avant.navigator) Object.defineProperty(globalThis, 'navigator', avant.navigator);
    for (const nom of ['window', 'MediaRecorder', 'CustomEvent', 'addEventListener'] as const) g[nom] = avant[nom];
  });
  const souffler = () => new Promise((ok) => setTimeout(ok, 5));

  it('commence, dit qu’il est en cours, et rend le fichier à la fin', async () => {
    const fin = m.enregistrerSansFenetre();
    expect(m.unEnregistrementEnCours()).toBe(true);
    await souffler();
    m.arreterEnregistrement();
    const fichier = (await fin)!;
    expect([fichier.name, fichier.type, await fichier.text()]).toEqual(['audio.webm', 'audio/webm', 'voix']);
    // Comme un fichier choisi : il se nomme, s'écoute et s'envoie de la même façon.
    const fiche = fichier as unknown as { nom: string; taille: number; apercu: string; brut: File };
    expect([fiche.nom, fiche.taille, fiche.brut === fichier]).toEqual(['audio.webm', 4, true]);
    expect(fiche.apercu).toMatch(/^blob:/);
    expect(fiche.apercu).toBe(fiche.apercu);
    expect(m.unEnregistrementEnCours()).toBe(false);
    expect(pistes.every((p) => p.arretee)).toBe(true);
  });
  it('un deuxième enregistrement attend la fin du premier', async () => {
    const fin = m.enregistrerSansFenetre();
    expect(await m.enregistrerSansFenetre()).toBeNull();
    await souffler(); m.arreterEnregistrement();
    expect(await fin).not.toBeNull();
    expect(pistes).toHaveLength(1);
  });
  it('Safari écrit en MP4', async () => {
    types = ['audio/mp4'];
    const fin = m.enregistrerSansFenetre(); await souffler(); m.arreterEnregistrement();
    expect((await fin)!.name).toBe('audio.m4a');
  });
  it('micro refusé : la personne le lit, rien n’est rendu, et on peut recommencer', async () => {
    refus = true;
    expect(await m.enregistrerSansFenetre()).toBeNull();
    expect(messages.join()).toContain('refusé');
    expect(m.unEnregistrementEnCours()).toBe(false);
  });
  it('arrêté pendant la question du navigateur : le micro s’éteint sans rien garder', async () => {
    repondre = () => {};
    const fin = m.enregistrerSansFenetre();
    m.arreterEnregistrement();
    repondre!(null);
    expect(await fin).toBeNull();
    expect(pistes.every((p) => p.arretee)).toBe(true);
    expect(messages).toEqual([]);
  });
  it('quitter la page jette l’enregistrement', async () => {
    const fin = m.enregistrerSansFenetre(); await souffler(); pagehide();
    expect(await fin).toBeNull();
    expect(pistes[0]!.arretee).toBe(true);
  });
  it('un enregistrement vide ne rend rien', async () => {
    vide = true;
    const fin = m.enregistrerSansFenetre(); await souffler(); m.arreterEnregistrement();
    expect(await fin).toBeNull();
  });
});
