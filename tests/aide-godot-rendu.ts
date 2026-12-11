/**
 * Comparer en images le moteur de Humalis et Godot (cible Godot, étape G7) : la même scène, à la même image du jeu.
 *
 * - Godot : le projet produit, lancé dans une vraie fenêtre ; un script de lancement laisse passer N pas de 1/60 s
 *   (`--fixed-fps 60`) et enregistre l'image de la fenêtre.
 * - Le moteur de Humalis : `humalis lancer` sert le jeu, Chromium (par Playwright) l'ouvre, et l'horloge des images est
 *   tenue à la main : chaque `requestAnimationFrame` avance de 1/60 s, la première ne fait pas de pas (comme la
 *   boucle du moteur), puis N images font N pas ; la peinture du dernier pas part dans l'image qui suit. Les fichiers
 *   (modèles, terrains) arrivent avant la première image.
 * - L'écart : Godot relit les deux images et mesure la différence moyenne des composantes (0 à 255), et la part des
 *   pixels qui diffèrent de plus de 8, 16 et 32 (le plus grand écart de leurs trois composantes).
 */
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { avecChromiumComplet } from './aide-chromium.js';

/**
 * Playwright, cherché dans HUMALIS_PLAYWRIGHT (le dossier du module), puis NODE_PATH ; undefined s'il manque.
 * Sans canal choisi, « launch » prend le Chromium complet sans fenêtre (voir aide-chromium.ts).
 */
export function playwright(): { chromium: { launch(o: unknown): Promise<any> } } | undefined {
  const dossiers = [process.env.HUMALIS_PLAYWRIGHT, ...(process.env.NODE_PATH ?? '').split(':').filter(Boolean).map((d) => join(d, 'playwright'))].filter((d): d is string => Boolean(d));
  for (const d of dossiers) {
    if (existsSync(join(d, 'package.json'))) return avecChromiumComplet(createRequire(join(d, 'x.js'))(d));
  }
  return undefined;
}

/** Le script de lancement de Godot : N pas, puis l'image de la fenêtre. Arguments : le fichier, N. */
const CAPTURE_GD = String.raw`extends SceneTree
## Capture : principale.tscn, N images (un pas de 1/60 s chacune), puis l'image de la fenêtre.
var jeu: Node
var n := 0
var cible := 60
var sortie := ""
func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	sortie = args[0]
	cible = int(args[1])
	jeu = load("res://principale.tscn").instantiate()
	root.add_child(jeu)
func _process(_d: float) -> bool:
	n += 1
	if n == cible + 1:
		root.get_texture().get_image().save_png(sortie)
		return true
	return false
`;

/** Capture l'image N du projet Godot (déjà importé) dans une vraie fenêtre. Rend la sortie d'erreur de Godot. */
export function capturerGodot(godot: string, dossier: string, image: number, sortie: string): string {
  writeFileSync(join(dossier, 'capture_rendu.gd'), CAPTURE_GD);
  const fini = spawnSync(godot, ['--path', dossier, '--fixed-fps', '60', '-s', 'res://capture_rendu.gd', '--', sortie, String(image)], { encoding: 'utf8', timeout: 300_000 });
  if (!existsSync(sortie)) throw new Error(`Godot n'a pas capturé l'image ${image} :\n${fini.stderr}`);
  return fini.stderr;
}

async function portLibre(): Promise<number> {
  return new Promise((ok) => {
    const s = createServer();
    s.listen(0, () => {
      const port = (s.address() as { port: number }).port;
      s.close(() => ok(port));
    });
  });
}

/**
 * Capture l'image N du jeu sur le moteur de Humalis (`humalis lancer`, la commande construite dans dist/), dans
 * Chromium, la toile à `largeur` points. Rend les erreurs de la page.
 */
export async function capturerWeb(cli: string, fichier: string, image: number, largeur: number, sortie: string): Promise<string[]> {
  const pw = playwright();
  if (!pw) throw new Error('Playwright est introuvable (HUMALIS_PLAYWRIGHT ou NODE_PATH).');
  const port = await portLibre();
  const serveur = spawn(process.execPath, [cli, 'lancer', fichier, '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    await new Promise<void>((ok, ko) => {
      const fin = setTimeout(() => ko(new Error('humalis lancer ne répond pas')), 60_000);
      const lire = (d: Buffer) => {
        if (String(d).includes(`localhost:${port}`)) {
          clearTimeout(fin);
          ok();
        }
      };
      serveur.stdout!.on('data', lire);
      serveur.stderr!.on('data', lire);
    });
    const navigateur = await pw.chromium.launch({ headless: true, channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
    try {
      const page = await navigateur.newPage({ viewport: { width: largeur + 400, height: 1200 }, deviceScaleFactor: 1 });
      const erreurs: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      await page.addInitScript(() => {
        let file: { id: number; f: (t: number) => void }[] = [];
        let id = 0;
        let t = 1000;
        const w = window as unknown as Record<string, unknown>;
        w.requestAnimationFrame = (f: (t: number) => void) => {
          file.push({ id: ++id, f });
          return id;
        };
        w.cancelAnimationFrame = (n: number) => {
          file = file.filter((x) => x.id !== n);
        };
        w.__image = () => {
          t += 1000 / 60;
          const tour = file;
          file = [];
          for (const x of tour) x.f(t);
        };
      });
      await page.goto(`http://localhost:${port}/`);
      await page.waitForSelector('canvas.humalis-scene');
      await page.addStyleTag({ content: `canvas.humalis-scene { width: ${largeur}px !important; max-width: none !important; }` });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(1500);
      // L'image 0 : la boucle note l'heure, sans pas ; puis N images, N pas. La peinture d'un pas part dans l'image qui
      // suit (requestAnimationFrame) : une image de plus la montre.
      for (let k = 0; k <= image + 1; k++) {
        await page.evaluate(() => (window as unknown as { __image: () => void }).__image());
        if (k % 30 === 0) await page.waitForTimeout(30);
      }
      await page.waitForTimeout(300);
      const toile = await page.$('canvas.humalis-scene');
      await toile.screenshot({ path: sortie });
      return erreurs;
    } finally {
      await navigateur.close();
    }
  } finally {
    serveur.kill();
  }
}

/** L'écart entre deux images, mesuré par Godot (relu en PNG) : sans les `masque` premières lignes. */
const ECART_GD = String.raw`extends SceneTree
func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var a := Image.load_from_file(args[0])
	var b := Image.load_from_file(args[1])
	var masque := int(args[2])
	a.convert(Image.FORMAT_RGB8)
	b.convert(Image.FORMAT_RGB8)
	# La toile du web peut avoir une ligne de plus (l'arrondi de sa hauteur) : sa première ligne est alors celle de la page.
	var haut := maxi(0, a.get_height() - b.get_height())
	var l := mini(a.get_width(), b.get_width())
	var h := mini(a.get_height() - haut, b.get_height())
	var somme := 0.0
	var plus := [0, 0, 0]
	var n := 0
	var pa := a.get_data()
	var pb := b.get_data()
	for y in range(masque, h):
		for x in l:
			var ia := ((y + haut) * a.get_width() + x) * 3
			var ib := (y * b.get_width() + x) * 3
			var m := 0
			for c in 3:
				var d: int = absi(pa[ia + c] - pb[ib + c])
				somme += d
				m = maxi(m, d)
			if m > 8:
				plus[0] += 1
			if m > 16:
				plus[1] += 1
			if m > 32:
				plus[2] += 1
			n += 1
	print("ECART " + JSON.stringify({"moyenne": somme / (n * 3), "plus_de_8": 100.0 * plus[0] / n, "plus_de_16": 100.0 * plus[1] / n, "plus_de_32": 100.0 * plus[2] / n}))
	quit(0)
`;

export interface Ecart {
  moyenne: number;
  plus_de_8: number;
  plus_de_16: number;
  plus_de_32: number;
}

/** L'écart des deux images (web, Godot), sans les `masque` premières lignes (le texte de la page, que Godot pose dessus). */
export function ecartImages(godot: string, dossier: string, web: string, image: string, masque: number): Ecart {
  writeFileSync(join(dossier, 'ecart_rendu.gd'), ECART_GD);
  const fini = spawnSync(godot, ['--headless', '--path', dossier, '-s', 'res://ecart_rendu.gd', '--', web, image, String(masque)], { encoding: 'utf8', timeout: 300_000 });
  const ligne = fini.stdout.split('\n').find((x) => x.startsWith('ECART '));
  if (!ligne) throw new Error(`Godot n'a pas mesuré l'écart :\n${fini.stderr}`);
  return JSON.parse(ligne.slice('ECART '.length)) as Ecart;
}

/** La couleur moyenne d'un rectangle d'une image (x, y, largeur, hauteur), mesurée par Godot. */
export function couleurMoyenne(godot: string, dossier: string, fichier: string, x: number, y: number, l: number, h: number): number[] {
  writeFileSync(join(dossier, 'couleur_rendu.gd'), String.raw`extends SceneTree
func _initialize() -> void:
	var i := Image.load_from_file("${fichier}")
	var s := [0.0, 0.0, 0.0]
	for yy in range(${y}, ${y + h}):
		for xx in range(${x}, ${x + l}):
			var c := i.get_pixel(xx, yy)
			s[0] += c.r8
			s[1] += c.g8
			s[2] += c.b8
	print("COULEUR " + JSON.stringify([s[0] / ${l * h}, s[1] / ${l * h}, s[2] / ${l * h}]))
	quit(0)
`);
  const fini = spawnSync(godot, ['--headless', '--path', dossier, '-s', 'res://couleur_rendu.gd'], { encoding: 'utf8', timeout: 120_000 });
  const ligne = fini.stdout.split('\n').find((x) => x.startsWith('COULEUR '));
  if (!ligne) throw new Error(`Godot n'a pas mesuré la couleur :\n${fini.stderr}`);
  return JSON.parse(ligne.slice('COULEUR '.length)) as number[];
}
