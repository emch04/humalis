import { describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { accepterWebsocket, type ClientWebsocket } from '../../src/reseau/websocket.js';
import { importerProjet } from '../aide-godot-jeux.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';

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
    variable etat_entree = ""
    titre "Arène"
    bouton "Entrer"
    scene "arene" de 320 par 240 avec description "Arène" :
        cercle a 160, 120 de rayon 10 avec couleur "#e63946"
    quand l'utilisateur clique sur "Entrer" :
        essayer :
            rejoindre le salon "arene"
            changer etat_entree par "ok"
        si erreur :
            changer etat_entree par raison
`;

describe('revue 4.1.0 — Godot, constat 4 : bornes de profondeur JSON, exposants géants et allocations dans humalis.gd', () => {
  it('un JSON imbriqué à 1 100 niveaux envoyé sur le salon ou lu par humalis.gd ne déborde pas la pile GDScript, et les exposants/allocations extrêmes sont bornés', async () => {
    const clients: ClientWebsocket[] = [];
    const srv: Server = createServer((_req, res) => res.writeHead(404).end());
    srv.on('upgrade', (req, socket, tete) => {
      const ws = accepterWebsocket(req, socket, tete, {
        message(texte) {
          const lu = JSON.parse(texte) as { t?: string };
          if (lu.t === 'entrer') {
            // Bombe de profondeur JSON (2,2 Ko, 1 100 crochets imbriqués > pile GDScript de 1 024 appels).
            ws.envoyer('['.repeat(1100) + ']'.repeat(1100));
            // Exposant dépassant int64 dans lire_decimal.
            ws.envoyer('{"t":"ping","h":1e9999999999999999999999999}');
            ws.envoyer(JSON.stringify({ t: 'entre', id: 'j1', nom: 'Joueur 1', code: 'ABCDEF', jeton: 'jeton-ok', cadence: 20, s: 0 }));
          }
        },
        fin() { /* rien */ },
      });
      clients.push(ws);
    });
    const port = await new Promise<number>((ok) => srv.listen(0, '127.0.0.1', () => ok((srv.address() as { port: number }).port)));

    const dossierJeu = mkdtempSync(join(tmpdir(), 'humalis-r410-g4-json-'));
    try {
      const r = compiler(SOURCE);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const { fichiers } = genererProjetGodot(r.application!, {
        nom: 'arene',
        source: 'arene.humalis',
        serveur: `http://127.0.0.1:${port}`,
      });
      expect(importerProjet(godot, fichiers, dossierJeu)).toBe(0);

      const sonde = String.raw`extends SceneTree
const H = preload("res://humalis.gd")
var jeu: Node
var image := 0

func _verifier_primitives() -> Dictionary:
	# 1. Profondeur JSON > plafond : erreur rattrapable, pas de débordement de pile.
	H.e = false
	var profond := "[".repeat(1100) + "]".repeat(1100)
	var _lu = H.lire_json(profond)
	var json_profond_refuse := H.e
	H.e = false

	# 2. Exposants décimaux au-delà de int64 : +INF et 0.0 sans débordement entier.
	var grand := H.lire_decimal("1e9223372036854775807")
	var enorme := H.lire_decimal("1e9999999999999999999999999")
	var minuscule := H.lire_decimal("1e-9999999999999999999999999")

	# 3. Chaîne JSON longue (250 000 caractères) en temps linéaire.
	var t0 := Time.get_ticks_msec()
	var longue := "\"" + "a".repeat(250000) + "\\nfin\""
	var chaine_lue = H.lire_json(longue)
	var ms_chaine := Time.get_ticks_msec() - t0
	var chaine_ok: bool = not H.e and typeof(chaine_lue) == TYPE_STRING and String(chaine_lue).length() == 250004
	H.e = false

	# 4. Cycle / profondeur excessive dans H.json et H.egal : pas de Stack overflow.
	var cyc_a := []
	cyc_a.append(cyc_a)
	var _j_cyc := H.json(cyc_a, false)
	var json_cycle_refuse := H.e
	H.e = false
	var cyc_b := []
	cyc_b.append(cyc_b)
	var _eg := H.egal(cyc_a, cyc_b)

	# 5. Allocations démesurées et quitter hors int64.
	H.e = false
	H.liste_repetee(1e20, 0)
	var rep_refuse := H.e
	H.e = false
	H.identite(1000000.0)
	var id_refuse := H.e
	H.e = false
	H.quitter(1e30)
	var code_borne := H.code_quitter
	H.quitte = false
	H.e = false
	H.code_quitter = 0

	# 6. Essai négatif : JSON valide imbriqué raisonnablement (32 niveaux) et nombres exacts.
	var ok32 = H.lire_json("[".repeat(32) + "42.5" + "]".repeat(32))
	var ok32_valide := not H.e and typeof(ok32) == TYPE_ARRAY
	H.e = false

	return {
		"json_profond_refuse": json_profond_refuse,
		"grand_inf": is_inf(grand) and grand > 0.0,
		"enorme_inf": is_inf(enorme) and enorme > 0.0,
		"minuscule_zero": minuscule == 0.0,
		"chaine_ok": chaine_ok,
		"ms_chaine": ms_chaine,
		"json_cycle_refuse": json_cycle_refuse,
		"rep_refuse": rep_refuse,
		"id_refuse": id_refuse,
		"code_borne": code_borne,
		"ok32_valide": ok32_valide,
	}

func _initialize() -> void:
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)

func _physics_process(_delta: float) -> bool:
	image += 1
	if image == 5:
		for n in jeu.get_node("Interface").find_children("*", "Button", true, false):
			if n.text == "Entrer":
				n.pressed.emit()
	if image >= 45:
		var prim := _verifier_primitives()
		prim["entree"] = jeu.etat_entree
		prim["connecte"] = jeu._salon.connecte
		print("BILAN_EXEC " + JSON.stringify(prim))
		jeu.free()
		return true
	return false
`;
      writeFileSync(join(dossierJeu, 'sonde_exec.gd'), sonde);
      const fini = await lancerGodot(['--headless', '--path', dossierJeu, '-s', 'res://sonde_exec.gd']);
      const sortie = `${fini.stdout}\n${fini.stderr}`;
      expect(sortie).not.toMatch(/Stack overflow|SCRIPT ERROR|USER SCRIPT ERROR|ERROR:/);
      const ligne = sortie.split('\n').find((l) => l.startsWith('BILAN_EXEC '));
      expect(ligne, sortie).toBeDefined();
      const bilan = JSON.parse(ligne!.slice('BILAN_EXEC '.length)) as Record<string, unknown>;
      expect(bilan.entree).toBe('ok');
      expect(bilan.connecte).toBe(true);
      expect(bilan.json_profond_refuse).toBe(true);
      expect(bilan.grand_inf).toBe(true);
      expect(bilan.enorme_inf).toBe(true);
      expect(bilan.minuscule_zero).toBe(true);
      expect(bilan.chaine_ok).toBe(true);
      expect(Number(bilan.ms_chaine)).toBeLessThan(2000);
      expect(bilan.json_cycle_refuse).toBe(true);
      expect(bilan.rep_refuse).toBe(true);
      expect(bilan.id_refuse).toBe(true);
      expect(bilan.ok32_valide).toBe(true);
    } finally {
      for (const c of clients) c.fermer();
      srv.close();
      rmSync(dossierJeu, { recursive: true, force: true });
    }
  }, 90_000);
});
