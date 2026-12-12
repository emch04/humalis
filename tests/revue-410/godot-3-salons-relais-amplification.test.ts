import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { creerSalons, type RelaisSalons } from '../../src/reseau/salons.js';
import { accepterWebsocket } from '../../src/reseau/websocket.js';
import { importerProjet } from '../aide-godot-jeux.js';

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
    variable coups = []
    titre "Arène"
    bouton "Entrer"
    bouton "Frapper"
    scene "arene" de 320 par 240 avec description "Arène" :
        cercle a 160, 120 de rayon 10 avec couleur "#e63946"
    quand l'utilisateur clique sur "Entrer" :
        rejoindre le salon "arene"
    quand l'utilisateur clique sur "Frapper" :
        envoyer evenement "coup" avec fiche avec force 5 au salon
    quand un evenement "coup" arrive :
        ajouter evenement.force a coups
`;

describe('revue 4.1.0 — Godot, constat 3 : abonnement unique au relais des salons sans fuite ni amplification par connexion', () => {
  it('des connexions répétées (valides ou vers un salon inconnu) n’ajoutent aucun abonné supplémentaire et ne multiplient pas les événements reçus par Godot', async () => {
    const abonnes: Array<(m: string) => void> = [];
    const codes = new Map<string, { id: string; nom: string; prive: boolean }>();
    const relais: RelaisSalons = {
      publier(m) { for (const f of [...abonnes]) f(m); },
      abonner(f) { abonnes.push(f); },
      garderCode(c, info) { codes.set(c, info); },
      lireCode(c) { return codes.get(c) ?? null; },
    };
    const regles = [{ nom: 'arene', max: 4, cadence: 20, evenementsClients: ['coup'], evenementsServeur: [], avecPas: false }];
    const crochets = () => ({
      jouer: async () => undefined,
      signer: (c: unknown) => JSON.stringify(c),
      verifier: (j: string) => { try { return JSON.parse(j); } catch { return null; } },
      compter: async () => 1,
      relais,
    });

    const s1 = creerSalons(regles, crochets());
    const s2 = creerSalons(regles, crochets());

    const servir = async (salles: ReturnType<typeof creerSalons>) => {
      const srv: Server = createServer((_req, res) => res.writeHead(404).end());
      srv.on('upgrade', (req, socket, tete) => {
        const nom = /^\/humalis\/salons\/([a-z0-9-]+)/.exec(req.url ?? '')?.[1] ?? '';
        let ecoute: ReturnType<typeof salles.accueillir> | undefined;
        const ws = accepterWebsocket(req, socket, tete, {
          message: (t) => ecoute?.message(t),
          fin: () => ecoute?.fin(),
        });
        ecoute = salles.accueillir(nom, ws, null);
      });
      const port = await new Promise<number>((ok) => srv.listen(0, '127.0.0.1', () => ok((srv.address() as { port: number }).port)));
      return { srv, port };
    };

    const p1 = await servir(s1);
    const p2 = await servir(s2);
    const dossierJeu = mkdtempSync(join(tmpdir(), 'humalis-r410-g3-relais-'));

    try {
      // Un joueur hostile ouvre et referme 12 connexions sur s1 (6 sur « arene », 6 sur « inconnu »).
      for (let i = 0; i < 6; i++) {
        for (const cible of ['arene', 'inconnu']) {
          const ws = new WebSocket(`ws://127.0.0.1:${p1.port}/humalis/salons/${cible}`);
          await new Promise<void>((ok) => {
            ws.onopen = () => { ws.close(); };
            ws.addEventListener('close', () => ok());
            ws.onerror = () => ok();
          });
        }
      }

      const abonnesApresRafale = abonnes.length;

      // Le vrai client Godot rejoint le salon sur s1 ; un second joueur rejoint sur s2 et envoie UN seul événement « coup ».
      const r = compiler(SOURCE);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const { fichiers } = genererProjetGodot(r.application!, {
        nom: 'arene',
        source: 'arene.humalis',
        serveur: `http://127.0.0.1:${p1.port}`,
      });
      expect(importerProjet(godot, fichiers, dossierJeu)).toBe(0);

      const sonde = String.raw`extends SceneTree
var jeu: Node
var image := 0
var annonce := false
var apres := 0

func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)

func _physics_process(_delta: float) -> bool:
	image += 1
	if image == 5:
		for n in jeu.get_node("Interface").find_children("*", "Button", true, false):
			if n.text == "Entrer":
				n.pressed.emit()
	if jeu._salon.connecte and not annonce:
		annonce = true
		print("PRET_GODOT")
	if annonce:
		apres += 1
	if apres >= 40 or image >= 240:
		print("BILAN_RELAIS " + JSON.stringify({"connecte": jeu._salon.connecte, "coups": jeu.coups}))
		jeu.free()
		return true
	return false
`;
      writeFileSync(join(dossierJeu, 'sonde_relais.gd'), sonde);

      let envoye = false;
      const distant = new WebSocket(`ws://127.0.0.1:${p2.port}/humalis/salons/arene`);
      await new Promise<void>((ok, ko) => {
        distant.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as { t?: string };
          if (m.t === 'entre') ok();
        };
        distant.onopen = () => distant.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
        distant.onerror = () => ko(new Error('ouverture distante impossible'));
      });

      const fini = await new Promise<{ code: number | null; stdout: string; stderr: string }>((ok, ko) => {
        const enfant = spawn(godot, ['--headless', '--path', dossierJeu, '-s', 'res://sonde_relais.gd'], {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        const garde = setTimeout(() => {
          enfant.kill('SIGKILL');
          ko(new Error(`délai dépassé : ${stdout}\n${stderr}`));
        }, 60_000);
        enfant.stdout.on('data', (d: Buffer) => {
          stdout += d.toString('utf8');
          if (!envoye && stdout.includes('PRET_GODOT')) {
            envoye = true;
            distant.send(JSON.stringify({ t: 'ev', n: 'coup', d: { force: 5 }, s: 1 }));
          }
        });
        enfant.stderr.on('data', (d: Buffer) => { stderr += d.toString('utf8'); });
        enfant.on('error', (e) => { clearTimeout(garde); ko(e); });
        enfant.on('close', (code) => { clearTimeout(garde); ok({ code, stdout, stderr }); });
      });
      distant.close();
      const sortie = `${fini.stdout}\n${fini.stderr}`;
      expect(sortie).not.toMatch(/SCRIPT ERROR|USER SCRIPT ERROR|ERROR:/);
      const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_RELAIS '));
      expect(ligne, sortie).toBeDefined();
      const bilan = JSON.parse(ligne!.slice('BILAN_RELAIS '.length)) as { connecte: boolean; coups: number[] };
      expect(bilan.connecte).toBe(true);
      expect(bilan.coups).toEqual([5]);
      expect(abonnesApresRafale).toBe(2);
    } finally {
      s1.fermer();
      s2.fermer();
      p1.srv.close();
      p2.srv.close();
      rmSync(dossierJeu, { recursive: true, force: true });
    }
  }, 90_000);

  it('essai négatif et aux bornes : le relais conserve la synchronisation entre exemplaires tout en respectant salonsMax et la jauge du salon', async () => {
    const abonnes: Array<(m: string) => void> = [];
    const relais: RelaisSalons = {
      publier(m) { for (const f of [...abonnes]) f(m); },
      abonner(f) { abonnes.push(f); },
    };
    const regles = [{ nom: 'arene', max: 2, cadence: 20, evenementsClients: ['coup'], evenementsServeur: [], avecPas: false }];
    const s1 = creerSalons(regles, {
      jouer: async () => undefined,
      signer: (c: unknown) => JSON.stringify(c),
      verifier: (j: string) => { try { return JSON.parse(j); } catch { return null; } },
      compter: async () => 1,
      salonsMax: 1,
      relais,
    });
    try {
      // Un message « rejoint » relayé ouvre le premier salon (dans la limite salonsMax = 1), mais un second salonId est refusé.
      relais.publier(JSON.stringify({ ex: 'autre', t: 'rejoint', salonId: 's-un', nom: 'arene', prive: false, code: 'AAAAAA', j: { id: 'j1', numero: 1, nom: 'Un', compte: null, etat: { x: 1, __proto__: { admin: true } }, latence: 5 } }));
      relais.publier(JSON.stringify({ ex: 'autre', t: 'rejoint', salonId: 's-deux', nom: 'arene', prive: true, code: 'BBBBBB', j: { id: 'j2', numero: 1, nom: 'Deux', compte: null, etat: {}, latence: 5 } }));
      expect(s1.nombreDeSalons()).toBe(1);
      // Le salon « s-un » (max = 2) accepte un 2e joueur distant mais pas un 3e.
      relais.publier(JSON.stringify({ ex: 'autre', t: 'rejoint', salonId: 's-un', nom: 'arene', prive: false, code: 'AAAAAA', j: { id: 'j2', numero: 2, nom: 'Deux', compte: null, etat: {}, latence: 5 } }));
      relais.publier(JSON.stringify({ ex: 'autre', t: 'rejoint', salonId: 's-un', nom: 'arene', prive: false, code: 'AAAAAA', j: { id: 'j3', numero: 3, nom: 'Trois', compte: null, etat: {}, latence: 5 } }));
      // Quand j1 et j2 quittent, le salon se ferme (j3 n'a jamais été ajouté).
      relais.publier(JSON.stringify({ ex: 'autre', t: 'quitte', salonId: 's-un', jId: 'j1' }));
      expect(s1.nombreDeSalons()).toBe(1);
      relais.publier(JSON.stringify({ ex: 'autre', t: 'quitte', salonId: 's-un', jId: 'j2' }));
      expect(s1.nombreDeSalons()).toBe(0);
    } finally {
      s1.fermer();
    }
  });
});
