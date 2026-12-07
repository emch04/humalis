import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, spawnSync, execFileSync, type ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, copyFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { octetsAEcrire } from '../../src/cibles/binaire.js';
import { interpolerSalon } from '../../src/cibles/commun/salons-interpolation.js';
import { importerProjet } from '../aide-godot-jeux.js';
import { ESSAI_SALON_GD } from '../aide-godot-salons.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { playwright } from '../aide-godot-rendu.js';

// La cible Godot, étape G8 : le multijoueur. Le projet de l'arène (exemples/jeux/salon) se branche sur les salons du
// serveur produit par Humalis, par le WebSocketPeer de Godot ; deux Godot jouent dans le même salon, avec le vrai
// serveur (--cible serveur) lancé sur cette machine. Godot ne tourne que si HUMALIS_GODOT donne son exécutable ;
// HUMALIS_GODOT_FENETRE=1 ouvre deux vraies fenêtres (côte à côte), et HUMALIS_CAPTURES=<dossier> garde leurs captures.

const godot = process.env.HUMALIS_GODOT;
const avecGodot = Boolean(godot && existsSync(godot));
const fenetre = process.env.HUMALIS_GODOT_FENETRE === '1';
const dossierCaptures = process.env.HUMALIS_CAPTURES;
const source = readFileSync(new URL('../../exemples/jeux/salon/salon.humalis', import.meta.url), 'utf8');

function compile(texte: string) {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
}

describe('cible Godot (G8) — le projet de l’arène : salons, interface et événements', () => {
  const { fichiers, diagnostics } = genererProjetGodot(compile(source), { nom: 'arene', source: 'salon.humalis', serveur: 'http://127.0.0.1:4993' });
  const jeu = fichiers.get('jeu.gd')!;

  it('se traduit sans refus ni avertissement', () => {
    expect(diagnostics).toEqual([]);
    expect([...fichiers.keys()]).toEqual(expect.arrayContaining(['humalis_interface.gd', 'humalis_salons.gd']));
    expect(fichiers.get('humalis_salons.gd')).toContain('const SERVEUR := "http://127.0.0.1:4993"');
  });

  it('les événements qui attendent le serveur partent en tâches ; les autres sont appelés tels quels', () => {
    expect(jeu).toContain('"bouton_creer_un_salon":\n\t\t\tH.lancer_evenement(Callable(self, "_quand_clic_2")');
    expect(jeu).toContain('"bouton_faire_signe":\n\t\t\t_quand_clic_4()');
    expect(jeu).toContain('await _salon.creer("arene")');
    expect(jeu).toContain('await _salon.rejoindre("arene", _ui.champ("champ_code_du_salon"))');
    expect(jeu).toContain('_salon.envoyer("signe")');
    expect(jeu).toContain('func _evenement_salon(nom: String) -> void:');
    expect(jeu).toContain('if H.est_vrai(_salon.connecte):\n\t\tH.ligne = 80; _salon.partager(moi)');
    expect(jeu).toContain('for j_ in J.a_parcourir(_salon.joueurs):');
  });

  it('l’interface : la page en haut à gauche, « par-dessus la scene » à ses places', () => {
    expect(jeu).toContain('"place": "page", "id": "champ_code_du_salon", "options": {}, "genre": "champ", "texte": "Code du salon"');
    expect(jeu).toContain('"place": "bas-gauche", "id": "bouton_faire_signe", "options": {"fond": "noir", "texte": "blanc"}, "genre": "bouton"');
    const scene = fichiers.get('principale.tscn')!;
    expect(scene).toContain('[node name="Interface" type="CanvasLayer" parent="."]');
    expect(scene).toContain('[node name="BasDroite" type="VBoxContainer" parent="Interface/Cadre"]');
    expect(scene).toContain('[node name="Page" type="PanelContainer" parent="Interface/Cadre/HautGauche"]');
  });
});

describe.skipIf(!avecGodot)('cible Godot (G8) — le lissage des autres joueurs, comme le moteur de Humalis', () => {
  it('humalis_salons.gd interpole comme interpolerSalon (x, y, z au prorata, rotation par le plus court chemin)', () => {
    const projet = mkdtempSync(join(tmpdir(), 'humalis-godot-lissage-'));
    try {
      const { fichiers } = genererProjetGodot(compile(source), { nom: 'arene', source: 'salon.humalis' });
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(dirname(join(projet, chemin)), { recursive: true });
        writeFileSync(join(projet, chemin), contenu);
      }
      let graine = 7;
      const hasard = () => ((graine = (Math.imul(graine, 1103515245) + 12345) >>> 0) / 4294967296);
      const cas: { e: { h: number; d: Record<string, unknown> }[]; t: number }[] = [];
      for (let i = 0; i < 400; i++) {
        const n = Math.floor(hasard() * 4);
        let h = 1_700_000_000_000 + Math.floor(hasard() * 1000);
        const e = [];
        for (let k = 0; k < n; k++) {
          h += Math.floor(hasard() * 80);
          e.push({ h, d: { x: hasard() * 800, y: hasard() * 600, rotation: hasard() * 720 - 360, nom: `J${k}`, ...(hasard() < 0.5 ? { z: hasard() * 10 } : {}) } });
        }
        cas.push({ e, t: 1_700_000_000_000 + Math.floor(hasard() * 1300) - 100 });
      }
      writeFileSync(join(projet, 'cas.json'), JSON.stringify(cas));
      writeFileSync(join(projet, 'lissage.gd'), [
        'extends SceneTree',
        'const S = preload("res://humalis_salons.gd")',
        'const H = preload("res://humalis.gd")',
        'func _initialize() -> void:',
        '\tvar sortie := []',
        '\tfor c in H.lire_json(FileAccess.get_file_as_string("res://cas.json")):',
        '\t\tsortie.append(H.json(S.interpoler(c.e, c.t), false))',
        '\tprint("LISSAGE " + "|".join(sortie))',
        '\tquit(0)',
        '',
      ].join('\n'));
      const fini = spawnSync(godot!, ['--headless', '--path', projet, '-s', 'res://lissage.gd'], { encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024 });
      expect(fini.stderr).toBe('');
      const lus = fini.stdout.split('\n').find((l) => l.startsWith('LISSAGE '))!.slice('LISSAGE '.length).split('|');
      expect(lus.map((t) => JSON.parse(t))).toEqual(cas.map((c) => interpolerSalon(c.e, c.t)));
    } finally {
      rmSync(projet, { recursive: true, force: true });
    }
  }, 180_000);
});

interface Releve {
  role: string;
  notes: Record<string, unknown> & { erreur?: string };
  releve: { i: number; t: number; etape: string; connecte: boolean; x: number; y: number; autres: { id: string; nom: string; x: number; y: number }[]; nouvelles: string }[];
  captures: Record<string, number>;
}

describe.skipIf(!avecGodot)('cible Godot (G8) — deux Godot jouent dans le même salon, avec le serveur produit par Humalis', () => {
  let serveur: ChildProcess | undefined;
  let port = 0;
  let projet = '';
  const partage = mkdtempSync(join(tmpdir(), 'humalis-godot-salon-'));

  beforeAll(async () => {
    // Le serveur de l'arène, produit par Humalis (--cible serveur), lancé sur cette machine.
    const application = compile(source);
    const dossier = dossierDEssai('humalis-salons-godot');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application.serveurs[0]!, { nom: 'arene', source: 'salon.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    port = 6100 + Math.floor(Math.random() * 800);
    serveur = spawn('node', ['dist/src/demarrer.js'], { cwd: dossier, env: { ...process.env, JWT_SECRET: randomBytes(32).toString('hex'), HOST: '127.0.0.1', PORT: String(port) }, stdio: 'pipe' });
    const fin = Date.now() + 60_000;
    for (;;) {
      try {
        if ((await fetch(`http://127.0.0.1:${port}/sante`)).status < 500) break;
      } catch {
        // pas encore prêt
      }
      if (Date.now() > fin) throw new Error('le serveur des salons ne démarre pas');
      await new Promise((ok) => setTimeout(ok, 200));
    }
    // Le jeu, compilé pour Godot avec l'adresse de ce serveur, puis importé comme à la première ouverture.
    projet = join(partage, 'arene-godot');
    const { fichiers } = genererProjetGodot(application, { nom: 'arene', source: 'salon.humalis', serveur: `http://127.0.0.1:${port}` });
    fichiers.set('essai_salon.gd', ESSAI_SALON_GD);
    expect(importerProjet(godot!, fichiers, projet)).toBe(0);
  }, 300_000);

  afterAll(() => {
    serveur?.kill();
    rmSync(partage, { recursive: true, force: true });
  });

  /** Un joueur : un Godot (sans écran, ou dans une vraie fenêtre), jusqu'à la fin de son rôle. */
  const joueur = (role: string) => new Promise<{ code: number | null; erreur: string }>((ok) => {
    const p = spawn(godot!, [...(fenetre ? [] : ['--headless']), '--path', projet, '-s', 'res://essai_salon.gd', '--', role, partage, ...(fenetre ? ['fenetre'] : [])], { stdio: 'pipe' });
    let erreur = '';
    p.stderr.on('data', (m) => (erreur += String(m)));
    const minuterie = setTimeout(() => p.kill(), 150_000);
    p.on('exit', (code) => {
      clearTimeout(minuterie);
      ok({ code, erreur });
    });
  });

  it('A crée le salon, B le rejoint par son code ; chacun voit l’autre bouger sans saccade ; le signe et le départ arrivent', async () => {
    // Dans de vraies fenêtres, la seconde part deux secondes après la première : deux Godot qui ouvrent leur fenêtre au
    // même instant se disputent la création du cache des nuanceurs.
    const [a, b] = await Promise.all([joueur('a'), new Promise<void>((ok) => setTimeout(ok, fenetre ? 2000 : 0)).then(() => joueur('b'))]);
    expect(a.erreur).toBe('');
    expect(b.erreur).toBe('');
    expect([a.code, b.code]).toEqual([0, 0]);
    const ra = JSON.parse(readFileSync(join(partage, 'releve-a.json'), 'utf8')) as Releve;
    const rb = JSON.parse(readFileSync(join(partage, 'releve-b.json'), 'utf8')) as Releve;
    expect(ra.notes.erreur).toBeUndefined();
    expect(rb.notes.erreur).toBeUndefined();

    // Le même salon : B est entré par le code que A a créé.
    expect(String(ra.notes.code)).toMatch(/^[A-Z0-9]{6}$/);
    expect(rb.notes.code_salon).toBe(ra.notes.code);

    // Chacun a bougé : A de 260 vers la droite (une seconde à 260 par seconde), B de 260 vers le bas, bornés à l'arène.
    const da = ra.notes.depart as { x: number; y: number };
    const aa = ra.notes.arrivee as { x: number; y: number };
    const db = rb.notes.depart as { x: number; y: number };
    const ab = rb.notes.arrivee as { x: number; y: number };
    // (La touche est tenue 60 images du banc ; le jeu en voit 58 à 60 selon l'ordre des deux _physics_process.)
    const unPas = 260 / 60;
    expect(Math.abs(aa.x - Math.min(778, da.x + 260))).toBeLessThanOrEqual(2 * unPas + 1e-9);
    expect(aa.y).toBe(da.y);
    expect(Math.abs(ab.y - Math.min(578, db.y + 260))).toBeLessThanOrEqual(2 * unPas + 1e-9);
    expect(ab.x).toBe(db.x);

    // Au repos (trois quarts de seconde après), chacun voit l'autre à sa place exacte, au bit près : le lissage tient le
    // dernier état reçu, et les nombres passent par le JSON sans rien perdre.
    const vuParB = rb.notes.vu_au_repos as { x: number; y: number }[];
    const vuParA = ra.notes.vu_au_repos as { x: number; y: number }[];
    expect(vuParB).toHaveLength(1);
    expect(vuParA).toHaveLength(1);
    expect({ x: vuParB[0]!.x, y: vuParB[0]!.y }).toEqual(ra.notes.moi_au_repos);
    expect({ x: vuParA[0]!.x, y: vuParA[0]!.y }).toEqual(rb.notes.moi_au_repos);

    // Sans saccade : la place de A vue par B avance sans jamais reculer ; aucun pas ne dépasse, avec une marge, ce que A
    // parcourt entre deux états du serveur (50 ms à 260 par seconde) ou pendant le temps écoulé chez B s'il est plus
    // long (B peut sauter des images quand la machine est chargée) ; et elle prend plus de places distinctes que B ne
    // reçoit d'états (20 par seconde pendant la seconde où A bouge) : elle est lissée entre deux états, pas posée d'un
    // état à l'autre. (Avant que le premier état de A
    // n'arrive au serveur, B voit A sans place, comme sur le web : on mesure pendant que A bouge puis se repose.)
    const vues = rb.releve.filter((r) => ['mouvement', 'repos'].includes(r.etape) && r.autres.length === 1 && typeof r.autres[0]!.x === 'number').map((r) => ({ x: r.autres[0]!.x, t: r.t }));
    const pas = vues.slice(1).map((v, i) => ({ dx: v.x - vues[i]!.x, dt: v.t - vues[i]!.t }));
    expect(Math.min(...pas.map((p) => p.dx))).toBeGreaterThanOrEqual(-1e-9);
    for (const p of pas) expect(p.dx, JSON.stringify(p)).toBeLessThanOrEqual((260 * Math.max(p.dt, 50)) / 1000 * 1.5 + 2);
    expect(pas.filter((p) => p.dx > 0).length, JSON.stringify(pas.map((p) => Math.round(p.dx * 100) / 100))).toBeGreaterThan(20);

    // Le signe de B arrive chez A ; le départ de B est annoncé, et A ne voit plus personne.
    expect(String(ra.notes.signe_recu)).toMatch(/^Joueur \d fait signe !$/);
    expect(Number(ra.notes.autre_signe)).toBeGreaterThan(0);
    expect(String(ra.notes.depart_annonce)).toMatch(/^Joueur \d quitte l'arène\.$/);
    expect(ra.notes.joueurs_apres_depart).toBe(0);
    expect(rb.notes.apres_depart).toEqual({ connecte: false, nouvelles: 'Vous avez quitté le salon.' });

    if (fenetre && dossierCaptures) {
      mkdirSync(dossierCaptures, { recursive: true });
      for (const f of readdirSync(partage).filter((n) => n.startsWith('capture-'))) copyFileSync(join(partage, f), join(dossierCaptures, f));
      writeFileSync(join(dossierCaptures, 'releve-a.json'), JSON.stringify(ra));
      writeFileSync(join(dossierCaptures, 'releve-b.json'), JSON.stringify(rb));
    }
  }, 240_000);

  // Le même salon, un Godot et une page du moteur de Humalis (le web, dans Chromium) : la page rejoint le salon que
  // Godot a créé, voit le joueur de Godot bouger et s'arrêter à sa place, lui fait signe, puis s'en va. Il faut
  // Playwright (HUMALIS_PLAYWRIGHT : le dossier du module ; PLAYWRIGHT_BROWSERS_PATH : ses navigateurs).
  it.skipIf(!playwright())('un Godot et une page web (le moteur de Humalis) jouent dans le même salon', async () => {
    const pw = playwright()!;
    const mixte = join(partage, 'mixte');
    mkdirSync(mixte, { recursive: true });
    // La page web de l'arène, servie par Vite, qui relaie /humalis/salons vers le serveur produit.
    const web = dossierDEssai('humalis-salons-web-godot');
    for (const [chemin, contenu] of genererProjetMoteur(compile(source), { nom: 'arene', source: 'salon.humalis' })) {
      mkdirSync(dirname(join(web, chemin)), { recursive: true });
      writeFileSync(join(web, chemin), octetsAEcrire(contenu));
    }
    installerSiBesoin(web);
    execFileSync('npx', ['vite', 'build', '--logLevel', 'error'], { cwd: web, stdio: 'pipe' });
    const portWeb = port + 1000;
    const vite = spawn(join(web, 'node_modules', '.bin', 'vite'), ['preview', '--port', String(portWeb), '--strictPort'], { cwd: web, env: { ...process.env, HUMALIS_SERVEUR: `http://127.0.0.1:${port}` }, stdio: 'pipe' });
    // Le Chromium complet de Playwright : son navigateur sans écran allégé (« headless shell », Playwright 1.65) ne fait
    // tourner aucun requestAnimationFrame, et la page ne jouerait pas. Sans le Chromium complet, le navigateur par défaut.
    const navigateur = await pw.chromium.launch({ channel: 'chromium' }).catch(() => pw.chromium.launch({}));
    try {
      // Un navigateur qui ne dessine aucune image fausserait l'essai : on le dit, au lieu d'accuser la page ou Godot.
      const vide = await navigateur.newPage();
      const dessine = await vide.evaluate(() => Promise.race([new Promise((ok) => requestAnimationFrame(() => ok(true))), new Promise((ok) => setTimeout(() => ok(false), 3000))]));
      await vide.close();
      if (!dessine) throw new Error(`ce Chromium (${navigateur.version()}) ne dessine aucune image (requestAnimationFrame ne tourne pas, même sur une page vide) : la page de l'arène ne peut pas jouer. Prenez le Chromium complet de Playwright (npx playwright install chromium).`);
      for (let essai = 0; ; essai++) {
        try {
          if ((await fetch(`http://localhost:${portWeb}/`)).ok) break;
        } catch {
          // pas encore prêt
        }
        if (essai > 150) throw new Error('la page web ne démarre pas');
        await new Promise((ok) => setTimeout(ok, 200));
      }
      const godotA = new Promise<{ code: number | null; erreur: string }>((ok) => {
        const p = spawn(godot!, [...(fenetre ? [] : ['--headless']), '--path', projet, '-s', 'res://essai_salon.gd', '--', 'a', mixte, ...(fenetre ? ['fenetre'] : [])], { stdio: 'pipe' });
        let erreur = '';
        p.stderr.on('data', (m) => (erreur += String(m)));
        p.on('exit', (code) => ok({ code, erreur }));
      });
      const page = await navigateur.newPage({ viewport: { width: 1000, height: 900 } });
      const erreursPage: string[] = [];
      page.on('pageerror', (e: Error) => erreursPage.push(e.message));
      await page.goto(`http://localhost:${portWeb}/`);
      const fichier = (nom: string) => join(mixte, nom);
      const attendre = async (condition: () => boolean, ms = 30_000) => {
        const fin = Date.now() + ms;
        while (!condition()) {
          if (Date.now() > fin) throw new Error('attente trop longue');
          await new Promise((ok) => setTimeout(ok, 50));
        }
      };
      // Le rond bleu (l'autre joueur) dans le canevas : son centre, en unités de la scène. `pas` : un point sur `pas`
      // (plus rapide pendant le mouvement ; chaque point au repos, pour la place exacte).
      const autre = (pas = 1) => page.evaluate((p: number) => {
        const toile = document.querySelector('canvas')!;
        const d = toile.getContext('2d')!.getImageData(0, 0, toile.width, toile.height).data;
        let n = 0, sx = 0, sy = 0;
        for (let y = 0; y < toile.height; y += p) for (let x = 0; x < toile.width; x += p) {
          const i = (y * toile.width + x) * 4;
          if (Math.abs(d[i]! - 0x2a) < 6 && Math.abs(d[i + 1]! - 0x6f) < 6 && Math.abs(d[i + 2]! - 0x97) < 6) { n++; sx += x + 0.5; sy += y + 0.5; }
        }
        return n < 50 / (p * p) ? null : { x: (sx / n) * 800 / toile.width, y: (sy / n) * 600 / toile.height };
      }, pas);
      await attendre(() => existsSync(fichier('code.txt')));
      const code = readFileSync(fichier('code.txt'), 'utf8');
      await page.getByLabel('Code du salon').fill(code);
      await page.getByRole('button', { name: 'Rejoindre' }).click();
      await page.getByText(new RegExp(`Code du salon\\s:\\s${code}`)).first().waitFor({ timeout: 10_000 });
      for (let i = 0; i < 100 && (await autre()) === null; i++) await page.waitForTimeout(50);
      // La place de départ, relevée avant que Godot ne bouge (il attend le fichier pret-b).
      await page.waitForTimeout(300);
      const depart = await autre(2);
      writeFileSync(fichier('pret-b.txt'), '1');
      // Godot bouge : la page le voit avancer, sans reculer.
      const vues: number[] = depart ? [depart.x] : [];
      while (!existsSync(fichier('repos-a.txt'))) {
        const v = await autre(2);
        if (v) vues.push(v.x);
        await page.waitForTimeout(16);
      }
      await page.waitForTimeout(300);
      const auRepos = await autre();
      if (fenetre && dossierCaptures) await page.screenshot({ path: join(dossierCaptures, 'web-mixte-repos.png') });
      writeFileSync(fichier('repos-b.txt'), '1');
      await page.getByRole('button', { name: 'Faire signe' }).click();
      await page.waitForTimeout(1500);
      await page.getByRole('button', { name: 'Quitter le salon' }).click();
      const a = await godotA;
      expect(a.erreur).toBe('');
      expect(erreursPage).toEqual([]);
      const ra = JSON.parse(readFileSync(fichier('releve-a.json'), 'utf8')) as Releve;
      expect(ra.notes.erreur).toBeUndefined();
      // La page voit le joueur de Godot à sa place exacte au repos (au pixel près : elle le lit dans son canevas).
      const moi = ra.notes.moi_au_repos as { x: number; y: number };
      expect(Math.abs(auRepos!.x - moi.x)).toBeLessThan(1);
      expect(Math.abs(auRepos!.y - moi.y)).toBeLessThan(1);
      const pas = vues.slice(1).map((x, i) => x - vues[i]!);
      expect(Math.min(...pas)).toBeGreaterThan(-1);
      expect(vues.at(-1)! - vues[0]!).toBeGreaterThan(200);
      // Le signe de la page arrive chez Godot ; son départ y est annoncé.
      expect(String(ra.notes.signe_recu)).toMatch(/^Joueur \d fait signe !$/);
      expect(String(ra.notes.depart_annonce)).toMatch(/^Joueur \d quitte l'arène\.$/);
      if (fenetre && dossierCaptures) {
        for (const f of readdirSync(mixte).filter((n) => n.startsWith('capture-'))) copyFileSync(join(mixte, f), join(dossierCaptures, `mixte-${f}`));
      }
    } finally {
      await navigateur.close();
      vite.kill();
    }
  }, 300_000);
});
