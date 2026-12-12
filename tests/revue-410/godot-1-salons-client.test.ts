import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { accepterWebsocket, type ClientWebsocket } from '../../src/reseau/websocket.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function lancerGodot(args: string[], timeout = 60_000): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((ok, ko) => {
    const enfant = spawn(godot, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const garde = setTimeout(() => {
      enfant.kill('SIGKILL');
      ko(new Error(`délai dépassé pour Godot : ${stdout}\n${stderr}`));
    }, timeout);
    enfant.stdout.on('data', (d: Buffer) => { stdout += d.toString('utf8'); });
    enfant.stderr.on('data', (d: Buffer) => { stderr += d.toString('utf8'); });
    enfant.on('error', (e) => { clearTimeout(garde); ko(e); });
    enfant.on('close', (code) => { clearTimeout(garde); ok({ code, stdout, stderr }); });
  });
}

const SOURCE = `serveur "arene" :
    salon "arene" jusqu'a 4 joueurs a 20 envois par seconde

page "jeu" :
    variable moi = fiche avec x 10 et y 20 et rotation 0
    variable coups = []
    variable etat_entree = ""
    titre "Arène"
    bouton "Entrer"
    bouton "Frapper"
    scene "arene" de 320 par 240 avec description "Arène" et fond "#101820" :
        cercle a moi.x, moi.y de rayon 8 avec couleur "#e63946"
        pour chaque j dans joueurs du salon :
            cercle a j.x, j.y de rayon 8 avec couleur "#4cc9f0"
    quand l'utilisateur clique sur "Entrer" :
        essayer :
            rejoindre le salon "arene"
            changer etat_entree par "ok"
        si erreur :
            changer etat_entree par raison
    quand l'utilisateur clique sur "Frapper" :
        envoyer evenement "coup" avec fiche avec force 1 au salon
    a chaque image :
        si le salon est connecte :
            partager moi avec le salon
    quand un evenement "coup" arrive :
        ajouter evenement.force a coups
`;

function compilerApplication(texte: string) {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
}

describe('revue 4.1.0 — Godot, constat 1 : client des salons face au joueur hostile et au serveur menteur', () => {
  const dossierServeur = dossierDEssai('humalis-r410-godot-1-serveur');
  let serveurReel: ChildProcess | undefined;
  let portReel = 0;

  beforeAll(async () => {
    expect(existsSync(godot) || spawnSync(godot, ['--version']).status === 0).toBe(true);
    const app = compilerApplication(SOURCE);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) {
      rmSync(join(dossierServeur, sous), { recursive: true, force: true });
    }
    for (const [chemin, contenu] of genererProjetServeur(app.serveurs[0]!, { nom: 'arene', source: 'arene.humalis' })) {
      mkdirSync(dirname(join(dossierServeur, chemin)), { recursive: true });
      writeFileSync(join(dossierServeur, chemin), contenu);
    }
    installerSiBesoin(dossierServeur);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossierServeur, stdio: 'pipe' });
    portReel = await portLibre();
    const { NODE_ENV: _n, ...envBase } = process.env;
    void _n;
    serveurReel = spawn('npm', ['start', '--silent'], {
      cwd: dossierServeur,
      detached: true,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(portReel),
        HUMALIS_ECOUTE: '127.0.0.1',
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_LIMITE_API: '10000',
      },
    });
    await attendrePret(serveurReel, 'arene');
  }, 180_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveurReel?.pid) process.kill(-serveurReel.pid, signal); } catch { /* déjà arrêté */ }
      await pause(200);
    }
  });

  it('vrai serveur : un joueur hostile envoyant ±1e308 ne produit ni NaN ni infini dans joueurs du salon sous Godot', async () => {
    const app = compilerApplication(SOURCE);
    const dossierJeu = mkdtempSync(join(tmpdir(), 'humalis-r410-g1-hostile-'));
    let adv: WebSocket | undefined;
    try {
      const { fichiers } = genererProjetGodot(app, {
        nom: 'arene',
        source: 'arene.humalis',
        serveur: `http://127.0.0.1:${portReel}`,
      });
      expect(importerProjet(godot, fichiers, dossierJeu)).toBe(0);

      // Le joueur hostile entre d'abord dans le salon ouvert sur le vrai serveur et alterne ±1e308.
      adv = new WebSocket(`ws://127.0.0.1:${portReel}/humalis/salons/arene`);
      await new Promise<void>((ok, ko) => {
        adv!.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as { t?: string };
          if (m.t === 'entre') ok();
        };
        adv!.onopen = () => adv!.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
        adv!.onerror = () => ko(new Error('ouverture impossible'));
      });

      let bascule = false;
      const pilon = setInterval(() => {
        if (!adv || adv.readyState !== WebSocket.OPEN) return;
        bascule = !bascule;
        const v = bascule ? 1e308 : -1e308;
        adv.send(JSON.stringify({ t: 'etat', d: { x: v, y: v, z: v, rotation: v } }));
      }, 45);

      const sonde = String.raw`extends SceneTree
var jeu: Node
var image := 0
var lance := false
var observations := []
var non_finis := 0

func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)

func _physics_process(_delta: float) -> bool:
	image += 1
	if image == 10 and not lance:
		lance = true
		for n in jeu.get_node("Interface").find_children("*", "Button", true, false):
			if n.text == "Entrer":
				n.pressed.emit()
	if image >= 25:
		for j in jeu._salon.joueurs:
			var x = j.get("x", 0.0)
			var y = j.get("y", 0.0)
			var r = j.get("rotation", 0.0)
			observations.append([is_finite(float(x)), is_finite(float(y)), is_finite(float(r))])
			if not is_finite(float(x)) or not is_finite(float(y)) or not is_finite(float(r)):
				non_finis += 1
	if image >= 110:
		print("BILAN_HOSTILE " + JSON.stringify({"entree": jeu.etat_entree, "vus": observations.size(), "non_finis": non_finis}))
		jeu.free()
		return true
	return false
`;
      writeFileSync(join(dossierJeu, 'sonde_hostile.gd'), sonde);
      try {
        const fini = await lancerGodot(['--headless', '--path', dossierJeu, '-s', 'res://sonde_hostile.gd']);
        const sortie = `${fini.stdout}\n${fini.stderr}`;
        expect(sortie).not.toMatch(/SCRIPT ERROR|USER SCRIPT ERROR|ERROR:/);
        const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_HOSTILE '));
        expect(ligne, sortie).toBeDefined();
        const bilan = JSON.parse(ligne!.slice('BILAN_HOSTILE '.length)) as { entree: string; vus: number; non_finis: number };
        expect(bilan.entree).toBe('ok');
        expect(bilan.vus).toBeGreaterThan(20);
        expect(bilan.non_finis).toBe(0);
      } finally {
        clearInterval(pilon);
      }
    } finally {
      adv?.close();
      rmSync(dossierJeu, { recursive: true, force: true });
    }
  }, 120_000);

  it('serveur menteur : messages hors ordre, types invalides, cadence nulle/objet et horloge/numéro 1e400 ne plantent ni ne figent Godot', async () => {
    const messagesRecusDuClient: Record<string, unknown>[] = [];
    const clients: ClientWebsocket[] = [];
    const serveurMenteur: Server = createServer((_req, res) => res.writeHead(404).end());
    serveurMenteur.on('upgrade', (req, socket, tete) => {
      const ws = accepterWebsocket(req, socket, tete, {
        message(texte) {
          const lu = JSON.parse(texte) as Record<string, unknown>;
          messagesRecusDuClient.push(lu);
          if (lu.t === 'entrer') {
            // 1. Hors ordre avant « entre » et « entre » sans jeton texte : doivent être ignorés.
            ws.envoyer('{"t":"ev","s":999,"n":"coup","d":{"force":99},"de":"intrus"}');
            ws.envoyer('{"t":"etats","h":1000,"j":[{"id":"avant","d":{"x":1,"y":1}}]}');
            ws.envoyer('{"t":"ping","h":"piege"}');
            ws.envoyer('{"t":"entre","jeton":null,"code":"PIEGE"}');
            ws.envoyer('{"t":"entre","jeton":12345,"code":"PIEGE2"}');
            // 2. « entre » avec cadence objet, code liste, s nul (mais jeton valide).
            ws.envoyer(JSON.stringify({ t: 'entre', id: 123, nom: ['x'], code: ['FAUX'], jeton: 'jeton-test', cadence: {}, s: null, a: 'non' }));
            // 3. Salve de messages « etats » et « ev » mal formés ou piégés (1e400, saut d'horloge, d nul/texte, profondeur > 6).
            ws.envoyer('{"t":"etats"}');
            ws.envoyer('{"t":"etats","h":"faux","j":null}');
            ws.envoyer('{"t":"etats","h":1e400,"j":[null,123,{},{"id":42,"d":null},{"id":"mal","nom":{},"latence":"lent","connecte":123,"d":null}]}');
            ws.envoyer('{"t":"etats","h":9000000000000000,"j":[]}');
            ws.envoyer('{"t":"ev"}');
            ws.envoyer('{"t":"ev","s":"faux","n":"coup","d":{"force":2}}');
            ws.envoyer('{"t":"ev","s":1e400,"n":"coup","d":{"force":3}}');
            ws.envoyer('{"t":"ev","s":1,"n":"coup","d":"pas_une_fiche"}');
            ws.envoyer('{"t":"ev","s":1,"n":"coup","d":{"a":{"b":{"c":{"d":{"e":{"f":{"g":1}}}}}}}}');
            // 4. Puis états (mêlant voisins mal formés et voisin valide), ping valide et événement légitime.
            const maintenant = Date.now();
            setTimeout(() => {
              ws.envoyer(JSON.stringify({
                t: 'etats',
                h: maintenant,
                j: [
                  null,
                  { id: 42, d: null },
                  { id: 'trop_profond', d: { a: { b: { c: { d: { e: { f: { g: 1 } } } } } } } },
                  { id: 'adv', nom: 'Adversaire', latence: 12, connecte: true, d: { x: 42, y: 24 } },
                ],
              }));
              ws.envoyer(JSON.stringify({ t: 'ping', h: 12345 }));
              ws.envoyer(JSON.stringify({ t: 'ev', s: 2, n: 'coup', d: { force: 7 }, de: 'adv' }));
            }, 60);
            setTimeout(() => {
              ws.envoyer(JSON.stringify({ t: 'etats', h: maintenant + 80, j: [{ id: 'adv', nom: 'Adversaire', latence: 12, connecte: true, d: { x: 42, y: 24 } }] }));
            }, 140);
          }
        },
        fin() { /* rien */ },
      });
      clients.push(ws);
    });

    const portMenteur = await new Promise<number>((ok) => {
      serveurMenteur.listen(0, '127.0.0.1', () => ok((serveurMenteur.address() as { port: number }).port));
    });

    const dossierJeu = mkdtempSync(join(tmpdir(), 'humalis-r410-g1-menteur-'));
    try {
      const app = compilerApplication(SOURCE);
      const { fichiers } = genererProjetGodot(app, {
        nom: 'arene',
        source: 'arene.humalis',
        serveur: `http://127.0.0.1:${portMenteur}`,
      });
      expect(importerProjet(godot, fichiers, dossierJeu)).toBe(0);

      const sonde = String.raw`extends SceneTree
var jeu: Node
var image := 0

func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)

func _physics_process(_delta: float) -> bool:
	image += 1
	if image == 5:
		for n in jeu.get_node("Interface").find_children("*", "Button", true, false):
			if n.text == "Entrer":
				n.pressed.emit()
	if image >= 65:
		var interp: Dictionary = jeu._salon.interpoler([
			{"h": 1000.0, "d": {"x": 100.0, "y": 200.0, "rotation": 350.0}},
			{"h": 1100.0, "d": {"x": 300.0, "y": 400.0, "rotation": 10.0}},
		], 1050.0)
		print("BILAN_MENTEUR " + JSON.stringify({
			"entree": jeu.etat_entree,
			"connecte": jeu._salon.connecte,
			"code": jeu._salon.code,
			"coups": jeu.coups,
			"joueurs": jeu._salon.joueurs,
			"interp": interp,
		}))
		jeu.free()
		return true
	return false
`;
      writeFileSync(join(dossierJeu, 'sonde_menteur.gd'), sonde);
      const fini = await lancerGodot(['--headless', '--path', dossierJeu, '-s', 'res://sonde_menteur.gd']);
      const sortie = `${fini.stdout}\n${fini.stderr}`;
      expect(sortie).not.toMatch(/SCRIPT ERROR|USER SCRIPT ERROR|ERROR:|ObjectDB instances leaked/);
      const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_MENTEUR '));
      expect(ligne, sortie).toBeDefined();
      const bilan = JSON.parse(ligne!.slice('BILAN_MENTEUR '.length)) as {
        entree: string;
        connecte: boolean;
        code: string;
        coups: number[];
        joueurs: Record<string, unknown>[];
        interp: { x: number; y: number; rotation: number };
      };
      expect(bilan.entree).toBe('ok');
      expect(bilan.connecte).toBe(true);
      expect(bilan.code).toBe('');
      // L'événement hors ordre (99), celui à s=1e400 (3), celui sans fiche et celui trop profond sont écartés ; le coup légitime (7) passe.
      expect(bilan.coups).toEqual([7]);
      expect(bilan.joueurs).toEqual([
        { id: 'adv', nom: 'Adversaire', latence: 12, connecte: true, x: 42, y: 24 },
      ]);
      // Essai négatif : l'interpolation nominale garde exactement le milieu et le plus court chemin angulaire (350° → 10° passe par 360°).
      expect(bilan.interp).toEqual({ x: 200, y: 300, rotation: 360 });
      // Seul le ping valide (h=12345, après « entre ») a reçu un pong ; le ping piégé ("piege") n'en a pas produit.
      expect(messagesRecusDuClient.filter((m) => m.t === 'pong')).toEqual([{ t: 'pong', h: 12345 }]);
    } finally {
      for (const c of clients) c.fermer();
      serveurMenteur.close();
      rmSync(dossierJeu, { recursive: true, force: true });
    }
  }, 120_000);
});
