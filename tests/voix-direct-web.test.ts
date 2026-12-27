import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { DIRECT_JS, OUVERTURE_DIRECT_JS } from '../src/cibles/commun/voix-web.js';
import { ADRESSES_JS } from '../src/cibles/commun/adresses.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { projetWeb } from './revue-400/aide-z7.js';

// Le code produit pour le web : la conversation jouée contre un faux serveur, un faux micro et de faux haut-parleurs.

const PROGRAMME = [
  'source "api" :', '    adresse "https://api.exemple.org/v1"', '    session astratra', '    route "assistant/direct" :', '        parler en direct', '',
  'page "assistant" :', '    variable appel = rien', '    variable messages = ["a"]', '    variable numero = "c 1/2"',
  '    bouton "En direct"', '    quand l\'utilisateur clique sur "En direct" :',
  '        parler en direct avec "assistant/direct" de la source "api" dans appel avec conversation = numero',
  '    si appel n\'est pas rien :', '        texte appel.etat',
  '    colonne "fil" avec defilement interne depuis le bas :', '        pour chaque m dans messages :', '            texte m',
  '    si "fil" est remonte :', '        bouton "Bas"', '        quand l\'utilisateur clique sur "Bas" :', '            aller en bas de "fil"',
  '    si un son joue :', '        bouton "Chut"', '        quand l\'utilisateur clique sur "Chut" :', '            arreter le son',
  '    bouton "Son"', '    quand l\'utilisateur clique sur "Son" :', '        jouer le son "ding.mp3"',
].join('\n');

const texte = (f: Map<string, unknown>, nom: string) => String(f.get(nom) ?? '');

interface Prise { readyState: number; envoyes: any[]; ferme?: number; onmessage?: (e: { data: unknown }) => void; onclose?: (e: { code: number }) => void; send(t: string): void; close(c: number): void }
let converser: (o: Record<string, unknown>) => any;
let ouvrir: (nom: string, adresse: string, parametres: Record<string, unknown>) => { url: string; protocoles: string[] };

beforeAll(async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-voix-'));
  writeFileSync(join(dossier, 'package.json'), '{"type":"module"}');
  writeFileSync(join(dossier, 'moteur.js'), 'export const signal = (v) => ({ v });\nexport const nettoyer = () => {};\n');
  writeFileSync(join(dossier, 'serveur.js'), `const langueDesRequetes = () => 'fr';
const SOURCES = { api: { base: 'https://api.exemple.org/v1' }, publique: { base: 'https://api.exemple.org', jeton: { valeur: 'JETON-PUBLIC', place: { genre: 'autorisation' } } }, locale: { base: 'http://127.0.0.1:9' } };
${ADRESSES_JS}${OUVERTURE_DIRECT_JS}`);
  writeFileSync(join(dossier, 'direct.js'), DIRECT_JS);
  converser = (await import(pathToFileURL(join(dossier, 'direct.js')).href)).converser;
  ouvrir = (await import(pathToFileURL(join(dossier, 'serveur.js')).href)).ouvertureEnDirect;
});

function scene(options: { refus?: string } = {}) {
  const fiches: any[] = [];
  const joues: Float32Array[] = [];
  let surMicro: (sons: Float32Array, f: number) => void = () => {};
  const temps = { t: 0, tic: () => {}, limite: () => {} };
  const audio = { parle: false, arrete: 0, vide: 0, niveaux: { micro: 0.4, voix: 0.8 } };
  let socket: Prise | undefined;
  const conversation = converser({
    ouvrir: () => (socket = { readyState: 1, envoyes: [], send(t) { this.envoyes.push(JSON.parse(t)); }, close(c) { this.ferme = c; } }),
    moteur: {
      demarrer: async (f: typeof surMicro) => { if (options.refus) throw Object.assign(new Error('non'), { name: options.refus }); surMicro = f; },
      jouer: (sons: Float32Array) => { joues.push(sons); audio.parle = true; }, vider: () => { audio.vide++; audio.parle = false; },
      parle: () => audio.parle, niveaux: () => audio.niveaux, arreter: async () => { audio.arrete++; },
    },
    surEtat: (f: unknown) => fiches.push(f),
    horloge: { setInterval: (f: () => void) => { temps.tic = f; return 1; }, clearInterval() {}, setTimeout: (f: () => void) => { temps.limite = f; return 2; }, clearTimeout() {} },
    maintenant: () => temps.t,
  });
  const recevoir = (m: unknown) => socket!.onmessage!({ data: typeof m === 'string' ? m : JSON.stringify(m) });
  return { conversation, fiches, joues, temps, audio, recevoir, parler: (n: number, t = 0) => { temps.t = t; surMicro(new Float32Array(1600).fill(n), 16000); }, get socket() { return socket; }, get fiche() { return fiches.at(-1); } };
}
const prete = async (o = {}) => { const s = scene(o); await s.conversation.pret; s.recevoir({ type: 'ready' }); return s; };
const son = (...v: number[]) => { const b = Buffer.alloc(v.length * 2); v.forEach((x, i) => b.writeInt16LE(x, i * 2)); return b.toString('base64'); };

describe('la conversation, côté web', () => {
  it('passe de la connexion à l\'écoute, puis à la voix, et range ce qui est entendu et dit', async () => {
    const s = scene();
    expect(s.fiche).toEqual({ etat: 'connexion', entendu: '', dit: '', niveau: 0, duree: 0, fin: '' });
    await s.conversation.pret;
    s.recevoir({ type: 'ready' });
    expect(s.fiche.etat).toBe('ecoute');
    s.recevoir({ type: 'heard', text: 'Bon' });
    s.recevoir({ type: 'heard', text: 'jour' });
    s.recevoir({ type: 'tool', name: 'x' });
    expect(s.fiche).toMatchObject({ etat: 'reflechit', entendu: 'Bonjour' });
    s.recevoir({ type: 'tool_done' });
    s.recevoir({ type: 'said', text: 'Salut' });
    s.recevoir({ type: 'audio', data: son(16384, -16384) });
    expect(s.fiche).toMatchObject({ etat: 'parle', dit: 'Salut' });
    expect([...s.joues[0]!]).toEqual([0.5, -0.5]);
    s.temps.tic();
    expect(s.fiche.niveau).toBe(0.8);
    s.recevoir({ type: 'turn' });
    s.recevoir({ type: 'said', text: 'Autre' });
    expect(s.fiche.dit).toBe('Autre');
  });

  it('compte les secondes depuis l\'ouverture, même en changeant de voix, et les garde à la fin', async () => {
    const s = scene();
    await s.conversation.pret;
    s.temps.t = 4000;
    s.temps.tic();
    expect(s.fiche.duree).toBe(0);
    s.recevoir({ type: 'ready' });
    s.temps.t = 4900;
    s.temps.tic();
    expect(s.fiche.duree).toBe(0);
    s.temps.t = 5000;
    s.temps.tic();
    expect(s.fiche.duree).toBe(1);
    s.recevoir({ type: 'switching' });
    s.temps.t = 66_500;
    s.temps.tic();
    expect(s.fiche).toMatchObject({ etat: 'connexion', duree: 62 });
    // Le serveur redit « ready » après un changement de voix : le compte ne repart pas.
    s.recevoir({ type: 'ready' });
    s.temps.t = 70_000;
    s.conversation.raccrocher();
    expect(s.fiche).toMatchObject({ etat: 'fini', duree: 66 });
    s.temps.t = 90_000;
    s.temps.tic();
    expect(s.fiche.duree).toBe(66);
  });

  it('envoie le micro en PCM 16 kHz, seulement une fois prête', async () => {
    const s = scene();
    await s.conversation.pret;
    s.parler(0.5);
    expect(s.socket!.envoyes).toEqual([]);
    s.recevoir({ type: 'ready' });
    s.parler(0.5, 5000);
    const [m] = s.socket!.envoyes;
    expect(m.type).toBe('audio');
    const octets = Buffer.from(m.data, 'base64');
    expect(octets.length).toBe(3200);
    expect(octets.readInt16LE(0)).toBe(Math.round(0.5 * 32767));
  });

  it('l\'écho de l\'IA part en silence, une voix forte passe', async () => {
    const s = await prete();
    s.audio.parle = true;
    s.parler(0.05, 1000);
    s.parler(0.5, 1100);
    s.audio.parle = false;
    s.parler(0.05, 1300);
    s.parler(0.05, 2000);
    const premiers = s.socket!.envoyes.map((m) => Buffer.from(m.data, 'base64').readInt16LE(0));
    expect(premiers[0]).toBe(0);
    expect(premiers[1]).toBeGreaterThan(1000);
    expect(premiers[2]).toBe(0);
    expect(premiers[3]).toBeGreaterThan(1000);
  });

  it('micro coupé : rien ne part ; couper la parole fait taire la réponse en cours, pas la suivante', async () => {
    const s = await prete();
    s.conversation.micro(true);
    s.parler(0.5, 5000);
    expect(s.socket!.envoyes).toEqual([{ type: 'mute' }]);
    s.conversation.micro(false);
    expect(s.socket!.envoyes.at(-1)).toEqual({ type: 'unmute' });
    s.recevoir({ type: 'audio', data: son(1, 2) });
    s.conversation.couperParole();
    expect(s.audio.vide).toBe(1);
    s.recevoir({ type: 'audio', data: son(3, 4) });
    expect(s.joues).toHaveLength(1);
    s.recevoir({ type: 'turn' });
    s.recevoir({ type: 'audio', data: son(5, 6) });
    expect(s.joues).toHaveLength(2);
  });

  it('écrire pendant l\'appel : le texte part, il s\'affiche, et la réponse se joue même après « couper la parole »', async () => {
    const s = await prete();
    s.recevoir({ type: 'said', text: 'Je parle' });
    s.recevoir({ type: 'audio', data: son(1, 2) });
    s.conversation.couperParole();
    s.conversation.ecrire('  Et le serveur ?  ');
    expect(s.socket!.envoyes.at(-1)).toEqual({ type: 'text', text: 'Et le serveur ?' });
    expect(s.fiche).toMatchObject({ etat: 'reflechit', entendu: 'Et le serveur ?', dit: '' });
    s.recevoir({ type: 'audio', data: son(3, 4) });
    expect(s.joues).toHaveLength(2);
    s.recevoir({ type: 'heard', text: 'Merci' });
    expect(s.fiche.entendu).toBe('Merci');
    const n = s.socket!.envoyes.length;
    for (const vide of ['', '   ', null, undefined]) s.conversation.ecrire(vide);
    expect(s.socket!.envoyes).toHaveLength(n);
    s.conversation.ecrire('a'.repeat(5000));
    expect(s.socket!.envoyes.at(-1).text).toHaveLength(2000);
    s.conversation.raccrocher();
    s.conversation.ecrire('trop tard');
    expect(s.socket!.envoyes.at(-1)).toEqual({ type: 'end' });
    const tot = scene();
    await tot.conversation.pret;
    tot.conversation.ecrire('trop tôt');
    expect(tot.socket!.envoyes).toEqual([]);
  });

  it('chaque fin a sa raison, et le micro s\'éteint toujours', async () => {
    const fin = async (code: number, raison?: string, avant = true) => {
      const s = scene();
      await s.conversation.pret;
      if (avant) s.recevoir({ type: 'ready' });
      if (raison) s.recevoir({ type: 'end', reason: raison });
      s.socket!.onclose!({ code });
      expect(s.audio.arrete).toBe(1);
      expect(s.fiche.etat).toBe('fini');
      return s.fiche.fin;
    };
    expect(await fin(1000)).toBe('raccroche');
    expect(await fin(1000, 'IDLE')).toBe('silence');
    expect(await fin(1000, 'CALL_LIMIT')).toBe('limite');
    for (const r of ['QUOTA_EXHAUSTED', 'DAILY_LIMIT', 'GROUP_LIMIT']) expect(await fin(4503, r)).toBe('quota');
    expect(await fin(1006)).toBe('reseau');
    expect(await fin(1006, undefined, false)).toBe('indisponible');
    for (const c of [4401, 4403, 4404, 4429, 4503, 1011]) expect(await fin(c)).toBe('indisponible');
  });

  it('micro refusé : aucune connexion ne s\'ouvre ; raccrocher prévient le serveur une seule fois', async () => {
    const refus = scene({ refus: 'NotAllowedError' });
    await refus.conversation.pret;
    expect(refus.fiche).toMatchObject({ etat: 'fini', fin: 'micro refuse' });
    expect(refus.socket).toBeUndefined();
    const s = await prete();
    s.conversation.raccrocher();
    s.conversation.raccrocher();
    expect(s.socket!.envoyes).toEqual([{ type: 'end' }]);
    expect(s.socket!.ferme).toBe(1000);
    expect(s.fiche.fin).toBe('raccroche');
  });

  it('raccroché pendant la demande du micro : rien ne s\'ouvre ensuite', async () => {
    const s = scene();
    s.conversation.raccrocher();
    await s.conversation.pret;
    expect(s.socket).toBeUndefined();
    expect(s.fiche.fin).toBe('raccroche');
  });
});

describe('la conversation attaquée', () => {
  it('un message démesuré raccroche sans être lu', async () => {
    const s = await prete();
    s.recevoir(JSON.stringify({ type: 'said', text: 'x'.repeat(300_000) }));
    expect(s.fiche).toMatchObject({ etat: 'fini', fin: 'indisponible', dit: '' });
    const b = await prete();
    b.socket!.onmessage!({ data: new ArrayBuffer(8) });
    expect(b.fiche.fin).toBe('indisponible');
  });

  it('un son abîmé, un message illisible ou inconnu sont sautés, la conversation continue', async () => {
    const s = await prete();
    for (const m of ['{', 'null', '[]', '"x"', { type: 'audio', data: '***' }, { type: 'audio', data: Buffer.from([1, 2, 3]).toString('base64') }, { type: 'audio', data: 12 }, { type: 'audio' }, { type: 'said', text: { a: 1 } }, { type: '__proto__' }]) s.recevoir(m);
    expect(s.joues).toEqual([]);
    expect(s.fiche).toMatchObject({ etat: 'ecoute', dit: '', fin: '' });
  });

  it('un texte sans fin ne remplit pas la mémoire', async () => {
    const s = await prete();
    for (let i = 0; i < 500; i++) s.recevoir({ type: 'said', text: 'mot '.repeat(100) });
    expect(s.fiche.dit.length).toBeLessThanOrEqual(321);
  });

  it('une réponse de 200 caractères reste entière ; une de 500 garde sa fin, coupée sur un mot', async () => {
    const mots = (de: number, a: number) => Array.from({ length: a - de + 1 }, (_, i) => `mot${String(de + i).padStart(4, '0')}`).join(' ');
    const s = await prete();
    s.recevoir({ type: 'said', text: mots(1, 25) });
    expect(s.fiche.dit).toBe(mots(1, 25));
    const t = await prete();
    for (const type of ['heard', 'said']) t.recevoir({ type, text: mots(1, 62) + ' fin' });
    expect(t.fiche).toMatchObject({ entendu: '…' + mots(24, 62) + ' fin', dit: '…' + mots(24, 62) + ' fin' });
  });

  it('un serveur qui ne répond jamais finit indisponible', async () => {
    const s = scene();
    await s.conversation.pret;
    s.temps.limite();
    expect(s.fiche.fin).toBe('indisponible');
  });

  it('l\'adresse reste celle de la source, sans jeton', () => {
    expect(ouvrir('api', 'assistant/direct', { conversation: 'c 1/2&x=1', vide: null })).toEqual({ url: 'wss://api.exemple.org/v1/assistant/direct?conversation=c+1%2F2%26x%3D1&lang=fr', protocoles: [] });
    const publique = ouvrir('publique', 'assistant/direct', {});
    expect(publique.url).not.toContain('JETON-PUBLIC');
    expect(publique.protocoles).toEqual(['astratra-live', 'jeton.JETON-PUBLIC']);
    expect(ouvrir('locale', 'a', {}).url).toBe('ws://127.0.0.1:9/a?lang=fr');
    for (const adresse of ['//pirate.org/a', 'https://pirate.org/a', '\\\\pirate.org', '@pirate.org/a']) {
      let url = '';
      try { url = ouvrir('api', adresse, {}).url; } catch { continue; }
      expect(new URL(url).host).toBe('api.exemple.org');
    }
  });
});

describe('le projet produit', () => {
  it('web : les modules sont écrits, la page finit la conversation en se fermant', () => {
    const f = projetWeb(PROGRAMME);
    expect(texte(f, 'src/humalis/direct.js')).toContain('getUserMedia');
    expect(texte(f, 'src/humalis/serveur.js')).toContain('export function ouvertureEnDirect');
    const page = [...f].find(([n]) => /src\/couches\/.*assistant/i.test(n))!;
    const code = String(page[1]);
    expect(code).toMatch(/import \{[^}]*parlerEnDirect[^}]*\} from '\.\.\/humalis\/direct\.js'/);
    expect(code).toContain('finirAvecLaPage();');
    expect(code).toMatch(/suivreLeBas\(r\[\d+\], signalerFil\('bloc_fil', r\[\d+\]\)\);/);
    expect(texte(f, 'src/humalis/jeux.js')).toContain('suivreUnSon(');
    expect(texte(f, 'src/humalis/sons.js')).toContain('arreterLesSons');
  });

  it('sans ces phrases, rien n\'est ajouté', () => {
    const f = projetWeb(['page "a" :', '    bouton "Son"', '    quand l\'utilisateur clique sur "Son" :', '        jouer le son "ding.mp3"'].join('\n'));
    expect(f.has('src/humalis/direct.js')).toBe(false);
    expect(f.has('src/humalis/sons.js')).toBe(false);
    expect(texte(f, 'src/humalis/jeux.js')).not.toContain('suivreUnSon');
  });

  it('bureau : la WebSocket de la source et le micro sont permis, la caméra non', () => {
    const f = genererProjetDesktop(compiler(PROGRAMME).application!, { nom: 'essai', source: 'essai.humalis' } as never).fichiers ?? genererProjetDesktop(compiler(PROGRAMME).application!, { nom: 'essai', source: 'essai.humalis' } as never);
    const principal = [...(f as Map<string, unknown>)].filter(([n]) => n.startsWith('electron/')).map(([, v]) => String(v)).join('\n');
    expect(principal).toContain('wss://api.exemple.org');
    expect(principal).toContain('microphone');
    expect(principal).not.toContain("askForMediaAccess('camera')");
    expect(texte(f as never, 'package.json')).toContain('NSMicrophoneUsageDescription');
  });
});
