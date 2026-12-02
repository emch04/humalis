// L'éditeur de scène (6C) : le serveur de `humalis editer`, branché sur la machine de `humalis lancer`.
// L'essai tourne sur une copie de exemples/jeux/village dans le dossier temporaire.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { DECOR_NEUF, demarrerEditeur, type EditeurLance } from '../src/editeur-scene/serveur.js';

let dossier: string;
let editeur: EditeurLance;
let base: string;
const messages: string[] = [];

const appeler = async (chemin: string, options: { corps?: unknown; jeton?: string | null; entetes?: Record<string, string>; brut?: string } = {}) => {
  const entetes: Record<string, string> = { ...(options.jeton === null ? {} : { 'x-humalis-editeur': options.jeton ?? editeur.jeton }), ...options.entetes };
  if (options.corps !== undefined || options.brut !== undefined) entetes['content-type'] ??= 'application/json';
  const reponse = await fetch(`${base}${chemin}`, {
    method: options.corps !== undefined || options.brut !== undefined ? 'POST' : 'GET',
    headers: entetes,
    ...(options.corps !== undefined ? { body: JSON.stringify(options.corps) } : options.brut !== undefined ? { body: options.brut } : {}),
  });
  return reponse;
};
const lireJson = async (chemin: string, options?: Parameters<typeof appeler>[1]) => {
  const r = await appeler(chemin, options);
  return { statut: r.status, corps: (await r.json()) as Record<string, unknown> };
};
/** Une requête avec un autre nom d'hôte (une attaque par « rebinding » DNS). */
const autreHote = (port: number) => new Promise<number>((ok, echec) => {
  const r = request({ host: '127.0.0.1', port, path: '/__editeur', headers: { host: 'attaquant.example:80' } }, (res) => { res.resume(); ok(res.statusCode ?? 0); });
  r.on('error', echec);
  r.end();
});
const attendre = async (condition: () => Promise<boolean>, ms = 8000) => {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await condition()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};

beforeAll(async () => {
  dossier = mkdtempSync(join(tmpdir(), 'humalis-editeur-'));
  cpSync('exemples/jeux/village', dossier, { recursive: true });
  // Un décor posé par le jeu mais pas encore écrit : l'éditeur le crée.
  const jeu = readFileSync(join(dossier, 'village.humalis'), 'utf8').replace('        decor "bois.hscene" a 60, 0, -30\n', '        decor "bois.hscene" a 60, 0, -30\n        decor "place.hscene"\n');
  writeFileSync(join(dossier, 'village.humalis'), jeu);
  writeFileSync(join(dossier, 'autre.hscene'), 'cube a 0, 0, 0 de 1 par 1 par 1\n');
  const lance = await demarrerEditeur(join(dossier, 'village.humalis'), { port: 0, ouvrir: false, dire: (m) => messages.push(m) });
  if (!lance) throw new Error(`l'éditeur n'a pas démarré :\n${messages.join('\n')}`);
  editeur = lance;
  base = editeur.adresse.replace('/__editeur', '').replace('localhost', '127.0.0.1');
}, 60_000);

afterAll(async () => {
  await editeur?.arreter();
  rmSync(dossier, { recursive: true, force: true });
});

describe('Éditeur de scène — le serveur', () => {
  it('crée un décor posé par le jeu qui n’existe pas encore, et le dit', () => {
    expect(readFileSync(join(dossier, 'place.hscene'), 'utf8')).toBe(DECOR_NEUF);
    expect(messages.join('\n')).toMatch(/« place\.hscene » n’existait pas/);
    expect(messages.join('\n')).toMatch(/L’éditeur de scène est ouvert sur http:\/\/localhost:\d+\/__editeur/);
  });

  it('sert la page avec son jeton et une politique stricte ; refuse un autre nom d’hôte', async () => {
    const r = await appeler('/__editeur', { jeton: null });
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain(`content="${editeur.jeton}"`);
    expect(r.headers.get('content-security-policy')).toMatch(/default-src 'self'/);
    expect(r.headers.get('content-security-policy')).toMatch(/frame-ancestors 'none'/);
    expect((await appeler('/__editeur/editeur.js', { jeton: null })).status).toBe(200);
    expect(await autreHote(editeur.machine.port)).toBe(403);
  });

  it('rend l’état : les décors du jeu (texte, objets, places), les modèles du dossier ; refusé sans jeton', async () => {
    expect((await appeler('/__editeur/etat', { jeton: null })).status).toBe(403);
    expect((await appeler('/__editeur/etat', { jeton: 'faux'.repeat(12) })).status).toBe(403);
    const { statut, corps } = await lireJson('/__editeur/etat');
    expect(statut).toBe(200);
    const fichiers = corps.fichiers as { fichier: string; texte: string; places: number[][]; genre: string; objets: { genre: string; nom?: string }[]; formes: { m?: string }[] }[];
    expect(fichiers.map((f) => f.fichier)).toEqual(['village.hscene', 'bois.hscene', 'place.hscene']);
    const village = fichiers[0]!;
    expect(village.texte).toBe(readFileSync(join(dossier, 'village.hscene'), 'utf8'));
    expect(village.genre).toBe('decor');
    expect(village.places).toEqual([[0, 0, 0]]);
    expect(fichiers[1]!.places).toEqual([[60, 0, -30]]);
    expect(village.objets.filter((o) => o.genre === 'repere').map((o) => o.nom)).toEqual(['depart', 'fontaine']);
    expect(village.formes.find((f) => f.m)!.m).toBe('/__editeur/modeles/maison.glb');
    expect(corps.modeles).toEqual(['maison.glb', 'moulin.glb', 'sapin.glb']);
    const scene = await (await appeler('/__editeur/scene.js?fichier=village.hscene', { jeton: null })).text();
    expect(scene).toContain('export const environnement = [');
    expect(scene).toContain('g: "soleil"');
    expect(scene).toContain('"pierre"');
    // Le sol d'herbe du jeu est montré autour du décor ; le voyageur, dont la place change, ne l'est pas.
    expect(scene).toMatch(/export const contexte = \[\{ g: "plan", x: 20, y: 0, z: -10, l: 200, p: 200, mat: "herbe" \}\];/);
  });

  it('modifie le texte sans rien écrire sur le disque', async () => {
    const avant = readFileSync(join(dossier, 'village.hscene'), 'utf8');
    const { corps: etat } = await lireJson('/__editeur/etat');
    const village = (etat.fichiers as { texte: string; objets: { id: string; genre: string; nom?: string }[] }[])[0]!;
    const fontaine = village.objets.find((o) => o.nom === 'fontaine')!;
    const { statut, corps } = await lireJson('/__editeur/modifier', { corps: { fichier: 'village.hscene', texte: village.texte, operation: { type: 'deplacer', id: fontaine.id, place: [3, 0, 3] } } });
    expect(statut).toBe(200);
    expect(corps.texte).toContain('repere "fontaine" a 3, 0, 3');
    expect(corps.selection).toBe(fontaine.id);
    expect(readFileSync(join(dossier, 'village.hscene'), 'utf8')).toBe(avant);
  });

  it('enregistre un fichier qui se relit, à l’identique ; le jeu se recompile avec', async () => {
    const chemin = join(dossier, 'village.hscene');
    const avant = readFileSync(chemin, 'utf8');
    const texte = avant.replace('repere "fontaine" a 2,5, 0, 2,5', 'repere "fontaine" a 4, 0, 4');
    const { statut, corps } = await lireJson('/__editeur/enregistrer', { corps: { fichier: 'village.hscene', texte, base: avant } });
    expect(statut).toBe(200);
    expect(corps.enregistre).toBe(true);
    expect(readFileSync(chemin, 'utf8')).toBe(texte);
    // La machine surveille le décor : le programme recompilé lit le repère à sa nouvelle place.
    const recompile = await attendre(async () => JSON.stringify(editeur.machine.machine.programme?.application.ecrans[0]?.etat).includes('{"nom":"x","valeur":{"type":"nombre","valeur":4}}'));
    expect(recompile).toBe(true);
    const { corps: etat } = await lireJson('/__editeur/etat');
    expect((etat.fichiers as { texte: string }[])[0]!.texte).toBe(texte);
  });

  it('refuse d’écrire un fichier que Humalis ne lirait pas, ou qui a changé sur le disque', async () => {
    const chemin = join(dossier, 'village.hscene');
    const avant = readFileSync(chemin, 'utf8');
    const faux = await lireJson('/__editeur/enregistrer', { corps: { fichier: 'village.hscene', texte: 'cube a 0, 0 de 1 par 1 par 1', base: avant } });
    expect(faux.statut).toBe(400);
    expect(faux.corps.erreur).toMatch(/pas enregistré.*ligne 1/);
    const conflit = await lireJson('/__editeur/enregistrer', { corps: { fichier: 'village.hscene', texte: avant, base: 'un autre texte' } });
    expect(conflit.statut).toBe(409);
    expect(conflit.corps.erreur).toMatch(/a changé sur le disque/);
    expect(readFileSync(chemin, 'utf8')).toBe(avant);
  });

  it('n’écrit que les .hscene que le jeu pose, dans son dossier', async () => {
    const texte = 'cube a 0, 0, 0 de 1 par 1 par 1\n';
    const essais: [unknown, number, RegExp][] = [
      ['../dehors.hscene', 400, /sort du dossier/],
      ['/tmp/dehors.hscene', 400, /sort du dossier/],
      ['autre.hscene', 400, /n’est posé par aucun/],
      ['village.humalis', 400, /n’est pas un fichier \.hscene/],
      ['', 400, /manque/],
      [42, 400, /manque/],
    ];
    for (const [fichier, statut, message] of essais) {
      const r = await lireJson('/__editeur/enregistrer', { corps: { fichier, texte } });
      expect(r.statut, String(fichier)).toBe(statut);
      expect(String(r.corps.erreur), String(fichier)).toMatch(message);
    }
    expect(existsSync(join(dossier, '..', 'dehors.hscene'))).toBe(false);
    expect(readFileSync(join(dossier, 'village.humalis'), 'utf8')).toContain('decor "place.hscene"');
  });

  it('refuse une page d’un autre site, un corps qui n’est pas du JSON, un fichier trop gros', async () => {
    const corps = { fichier: 'village.hscene', texte: 'cube a 0, 0, 0 de 1 par 1 par 1\n' };
    expect((await appeler('/__editeur/enregistrer', { corps, entetes: { origin: 'http://attaquant.example' } })).status).toBe(403);
    expect((await appeler('/__editeur/enregistrer', { corps, entetes: { 'sec-fetch-site': 'cross-site' } })).status).toBe(403);
    expect((await appeler('/__editeur/enregistrer', { corps, jeton: null })).status).toBe(403);
    expect((await appeler('/__editeur/enregistrer', { brut: 'pas du json' })).status).toBe(400);
    expect((await appeler('/__editeur/enregistrer', { brut: JSON.stringify(corps), entetes: { 'content-type': 'text/plain' } })).status).toBe(415);
    expect((await appeler('/__editeur/enregistrer', { corps: { fichier: 'village.hscene', texte: 'x'.repeat(2_100_000) } })).status).toBe(413);
  });

  it('convertit un modèle du dossier à la demande, et donne sa boîte', async () => {
    const r = await appeler('/__editeur/modeles/moulin.glb');
    expect(r.status).toBe(200);
    const octets = new Uint8Array(await r.arrayBuffer());
    expect(String.fromCharCode(...octets.subarray(0, 4))).toBe('HMOD');
    const { corps } = await lireJson('/__editeur/boites/moulin.glb');
    expect((corps.max as number[])[1]).toBeGreaterThan((corps.min as number[])[1]);
    expect((await appeler('/__editeur/modeles/..%2F..%2Fsecret.glb')).status).toBe(400);
    expect((await appeler('/__editeur/modeles/village.humalis')).status).toBe(400);
    expect((await appeler('/__editeur/modeles/absent.glb')).status).toBe(404);
    // Le moteur demande les modèles sans en-tête : servis comme la machine sert ceux du jeu ; la boîte demande le jeton.
    expect((await appeler('/__editeur/modeles/moulin.glb', { jeton: null })).status).toBe(200);
    expect((await appeler('/__editeur/boites/moulin.glb', { jeton: null })).status).toBe(403);
  });

  it('refuse un lien symbolique qui mène hors du dossier', async () => {
    const dehors = mkdtempSync(join(tmpdir(), 'humalis-dehors-'));
    writeFileSync(join(dehors, 'secret.glb'), 'secret');
    symlinkSync(join(dehors, 'secret.glb'), join(dossier, 'lien.glb'));
    expect((await appeler('/__editeur/modeles/lien.glb')).status).toBe(400);
    rmSync(dehors, { recursive: true, force: true });
  });

  it('laisse le jeu servi comme par humalis lancer', async () => {
    const r = await fetch(`${base}/`);
    expect(r.status).toBe(200);
    expect(await r.text()).toContain('<html');
  });
});
