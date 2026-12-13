import { afterEach, describe, expect, it, vi } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { cheminMalLuParUnreal, trouverBlender, trouverFfmpeg } from '../../src/cibles/unreal/outils.js';
import { codeRecuDansLeProjet } from '../../src/cibles/unreal/code-recu.js';
import { COPIES_DES_MOTEURS } from '../../src/outils/ecriture.js';

// Un essai lance la commande complète cinq ou six fois : sur une machine chargée, les 5 secondes de départ ne suffisent pas.
vi.setConfig({ testTimeout: 120_000 });

// Revue 4.1.0, recherche d'attaques sur la cible Unreal (projet, rendu, vidéo, import Blender). Chaque essai joue la vraie
// commande (dist/cli.js) : « npm run build » d'abord.

const cli = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
const nom = 'scène [1] été';
const dossiers: string[] = [];
function dossier(): string {
  const d = mkdtempSync(join(tmpdir(), nom + '-'));
  dossiers.push(d);
  return d;
}
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

const SCENE = `page "salon" :
    titre "${nom}"
    scene 3d "${nom}" de 320 par 180 avec description "${nom}" :
        camera a 0, 2, 6 regardant 0, 0, 0
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "${nom}" de 320 par 180 a 24 images par seconde :
        plan "${nom}" de 0 a 1 secondes :
            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0
`;

const humalis = (args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) =>
  spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 110_000, ...options });

const compilerUnreal = (entree: string, sortie: string, cwd?: string) =>
  humalis(['compile', entree, '--cible', 'unreal', '--sans-importer', '--sortie', sortie], cwd ? { cwd } : {});

/** Un faux Unreal Engine : il écrit les images et le rapport demandés. */
function fauxUnreal(d: string): string {
  const racine = join(d, 'UE_5.9');
  const plateforme = process.platform === 'darwin' ? 'Mac' : 'Linux';
  const bin = join(racine, 'Engine', 'Binaries', plateforme, 'UnrealEditor-Cmd');
  mkdirSync(join(bin, '..'), { recursive: true });
  mkdirSync(join(racine, 'Engine', 'Build', 'BatchFiles'), { recursive: true });
  writeFileSync(join(racine, 'Engine', 'Build', 'Build.version'), JSON.stringify({ MajorVersion: 5, MinorVersion: 9, PatchVersion: 0 }));
  writeFileSync(bin, `#!/bin/sh
d="$HUMALIS_DOSSIER_IMAGES"; projet=$(dirname "$1")
"${trouverFfmpeg()!.chemin}" -v error -f lavfi -i "color=c=red:duration=1:size=320x180:rate=24" -start_number 0 "$d/image_%04d.png" || exit 1
mkdir -p "$projet/Saved"
printf '{"succes":true,"sequence":"%s","actif":"Scene1Ete","cadence":24,"largeur":320,"hauteur":180,"nb_images_ecrites":24,"dossier_images":"%s"}' "$HUMALIS_SEQUENCE" "$d" > "$projet/Saved/humalis-rendu.json"
`, { mode: 0o755 });
  return racine;
}

describe.skipIf(process.platform === 'win32')('un dossier de sortie reçu avec le projet : ses liens symboliques ne font rien écrire ni retirer ailleurs', () => {
  /** Le projet reçu : le programme, et un dossier « sortie » déjà rempli, avec la marque de Humalis. */
  function projetRecu() {
    const d = dossier();
    const projet = join(d, 'projet reçu');
    const victime = join(d, 'ailleurs');
    mkdirSync(join(projet, 'sortie'), { recursive: true });
    mkdirSync(join(victime, 'dossier'), { recursive: true });
    writeFileSync(join(projet, 'film.humalis'), SCENE);
    writeFileSync(join(projet, 'sortie', '.humalis-unreal'), 'Ce dossier a été produit par Humalis.\n');
    writeFileSync(join(victime, 'profil.txt'), 'à moi');
    writeFileSync(join(victime, 'dossier', 'garde.txt'), 'à garder');
    return { d, projet, victime, sortie: join(projet, 'sortie') };
  }

  it('un fichier produit remplacé par un lien : rien n\'est écrit, le fichier visé reste intact', () => {
    const p = projetRecu();
    symlinkSync(join(p.victime, 'profil.txt'), join(p.sortie, 'construire.sh'));
    const r = compilerUnreal('film.humalis', 'sortie', p.projet);
    expect(readFileSync(join(p.victime, 'profil.txt'), 'utf8')).toBe('à moi');
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/construire\.sh.*lien symbolique/);
    expect(readdirSync(p.sortie).sort()).toEqual(['.humalis-unreal', 'construire.sh']);
  });

  it('un dossier produit remplacé par un lien : rien n\'est écrit dans le dossier visé', () => {
    const p = projetRecu();
    symlinkSync(join(p.victime, 'dossier'), join(p.sortie, 'Config'));
    const r = compilerUnreal('film.humalis', 'sortie', p.projet);
    expect(readdirSync(join(p.victime, 'dossier'))).toEqual(['garde.txt']);
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/Config.*lien symbolique/);
  });

  it('la liste des fichiers produits, écrite par un autre : elle ne fait rien retirer au travers d\'un lien, ni ne s\'écrit au travers', () => {
    const p = projetRecu();
    symlinkSync(join(p.victime, 'dossier'), join(p.sortie, 'Anciens'));
    writeFileSync(join(p.sortie, '.humalis-fichiers.json'), JSON.stringify(['Anciens/garde.txt', 'vieux.txt']));
    writeFileSync(join(p.sortie, 'vieux.txt'), 'un ancien fichier produit');
    const r = compilerUnreal('film.humalis', 'sortie', p.projet);
    expect(readdirSync(join(p.victime, 'dossier'))).toEqual(['garde.txt']);
    // Le reste de la compilation se fait : un ancien fichier du dossier est bien retiré.
    expect(r.status, r.stderr).toBe(0);
    expect(existsSync(join(p.sortie, 'vieux.txt'))).toBe(false);
    expect(existsSync(join(p.sortie, 'LISEZMOI.md'))).toBe(true);

    const q = projetRecu();
    symlinkSync(join(q.victime, 'profil.txt'), join(q.sortie, '.humalis-fichiers.json'));
    const s = compilerUnreal('film.humalis', 'sortie', q.projet);
    expect(readFileSync(join(q.victime, 'profil.txt'), 'utf8')).toBe('à moi');
    expect(s.status, s.stderr).toBe(1);
  });

  it.skipIf(!trouverFfmpeg())('filmer dans un projet gardé : la prise d\'une séquence ne remplace pas un dossier visé par un lien', () => {
    const p = projetRecu();
    mkdirSync(join(p.victime, 'photos', 'images'), { recursive: true });
    writeFileSync(join(p.victime, 'photos', 'images', 'vacances.png'), 'photo');
    mkdirSync(join(p.sortie, 'Rendus'));
    symlinkSync(join(p.victime, 'photos'), join(p.sortie, 'Rendus', 'Scene1Ete'));
    const r = humalis(['filmer', 'film.humalis', '--sortie', 'film.mp4', '--projet', 'sortie', '--sans-importer'], { cwd: p.projet, env: { ...process.env, HUMALIS_UNREAL: fauxUnreal(p.d) } });
    expect(readdirSync(join(p.victime, 'photos', 'images'))).toEqual(['vacances.png']);
    expect(readdirSync(join(p.victime, 'photos'))).toEqual(['images']);
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/Rendus.*lien symbolique/);
    expect(existsSync(join(p.projet, 'film.mp4'))).toBe(false);
  });

  it('les moteurs copiés à côté du projet (HiGHS, DLL, OR-Tools…) ne passent pas non plus par un lien, dans aucune cible', () => {
    const p = projetRecu();
    writeFileSync(join(p.projet, 'calcul.humalis'), `programme :
    variable plan = optimiser :
        choisir x (nombre entier entre 0 et 9)
        maximiser x
        en au plus 5 secondes
    afficher "{plan.objectif}"
`);
    const compiler = (sortie: string) => humalis(['compile', 'calcul.humalis', '--cible', 'programme', '--sortie', sortie], { cwd: p.projet });
    const marque = compiler('neuf');
    expect(marque.status, marque.stderr).toBe(0);
    expect(existsSync(join(p.projet, 'neuf', 'highs', 'highs.mjs'))).toBe(true);
    // Le dossier du moteur est un lien, puis un fichier du moteur en est un : le fichier visé ne change pas.
    rmSync(join(p.projet, 'neuf', 'highs'), { recursive: true });
    symlinkSync(join(p.victime, 'dossier'), join(p.projet, 'neuf', 'highs'));
    const dossierLie = compiler('neuf');
    expect(readdirSync(join(p.victime, 'dossier'))).toEqual(['garde.txt']);
    expect(dossierLie.status, dossierLie.stderr).toBe(1);
    expect(dossierLie.stderr).toMatch(/highs.*lien symbolique/);
    rmSync(join(p.projet, 'neuf', 'highs'));
    mkdirSync(join(p.projet, 'neuf', 'highs'));
    symlinkSync(join(p.victime, 'profil.txt'), join(p.projet, 'neuf', 'highs', 'highs.mjs'));
    const fichierLie = compiler('neuf');
    expect(readFileSync(join(p.victime, 'profil.txt'), 'utf8')).toBe('à moi');
    expect(fichierLie.status, fichierLie.stderr).toBe(1);
    // Usage normal : recompiler dans le même dossier.
    rmSync(join(p.projet, 'neuf', 'highs'), { recursive: true });
    expect(compiler('neuf').status).toBe(0);
    expect(compiler('neuf').status).toBe(0);
  }, 60_000);

  it('chaque copie de moteur écrite par la commande est dans la liste vérifiée', () => {
    const racine = join(import.meta.dirname, '../..');
    const sources = ['src/cli.ts', 'src/cibles/commun/ia-natif.ts', 'src/cibles/commun/whisper-natif.ts', 'src/cibles/windows/dll-pretes.ts'].map((f) => readFileSync(join(racine, f), 'utf8')).join('\n');
    // Ce que la commande ne fait que lire ou nommer dans un message. Tout autre chemin du dossier de sortie est une copie.
    const lusSeulement = new Set(['LISEZMOI.md', 'app/src/main/cpp/llama/CMakeLists.txt', 'construire.sh', 'entree', 'index.html', 'jouer.sh', 'lancer.mjs', 'micrologiciel', 'node_modules', 'package.json', 'programme.mjs', 'publier.sh', 'src/pages']);
    const copies = new Set<string>();
    for (const m of sources.matchAll(/join\(sortie, ((?:'[^']+'(?:, )?)+)(?:, abi)?\)/g)) {
      const chemin = [...m[1]!.matchAll(/'([^']+)'/g)].map((c) => c[1]).join('/');
      if (!lusSeulement.has(chemin)) copies.add(chemin);
    }
    expect(copies.size).toBeGreaterThanOrEqual(15);
    expect([...copies].filter((c) => !COPIES_DES_MOTEURS.includes(c))).toEqual([]);
  });

  it('usage normal : un dossier de sortie qui est lui-même un lien, un dossier repris, un lien que Humalis n\'écrit pas', () => {
    const d = dossier();
    writeFileSync(join(d, 'film.humalis'), SCENE);
    // Le dossier de sortie est un lien choisi par celui qui lance la commande (un autre disque, par exemple).
    mkdirSync(join(d, 'autre disque', nom), { recursive: true });
    symlinkSync(join(d, 'autre disque', nom), join(d, 'sortie'));
    const un = compilerUnreal('film.humalis', 'sortie', d);
    expect(un.status, un.stderr).toBe(0);
    expect(existsSync(join(d, 'autre disque', nom, 'Scripts', 'donnees_scene.json'))).toBe(true);
    // Un lien posé dans le projet à un endroit que Humalis n'écrit pas (le contenu d'Unreal sur un autre disque) ne gêne pas.
    mkdirSync(join(d, 'contenu'));
    symlinkSync(join(d, 'contenu'), join(d, 'sortie', 'Content'));
    const deux = compilerUnreal('film.humalis', 'sortie', d);
    expect(deux.status, deux.stderr).toBe(0);
    expect(readdirSync(join(d, 'contenu'))).toEqual([]);
  });
});

describe('une scène démesurée : la compilation refuse avec une ligne, sans épuiser la mémoire', () => {
  /** Des boucles « pour chaque » imbriquées sur une liste écrite : cote ** niveaux cubes. */
  function boucles(cote: number, niveaux: number, corps = 'cube a v0, 0, 0 de 1 par 1 par 1'): string {
    let source = `page "p" :\n    variable l = [${Array.from({ length: cote }, (_, i) => i).join(', ')}]\n    titre "${nom}"\n    scene 3d "${nom}" de 640 par 360 avec description "${nom}" :\n        camera a 0, 2, 8 regardant 0, 0, 0\n`;
    let retrait = '        ';
    for (let i = 0; i < niveaux; i++) {
      source += `${retrait}pour chaque v${i} dans l :\n`;
      retrait += '    ';
    }
    return `${source}${retrait}${corps}\n`;
  }
  // La mémoire de l'essai est bornée : sans la limite, la commande s'arrête sur « heap out of memory » (code 134).
  const env = { ...process.env, NODE_OPTIONS: '--max-old-space-size=1024' };

  it('cinq boucles imbriquées de 60 éléments (632 octets, 777 millions de cubes) : une erreur avec sa ligne, rien d\'écrit', () => {
    const d = dossier();
    writeFileSync(join(d, 'p.humalis'), boucles(60, 5));
    const r = humalis(['compile', 'p.humalis', '--cible', 'unreal', '--sans-importer', '--sortie', 'sortie'], { cwd: d, env });
    expect(r.status, r.stderr.slice(0, 600)).toBe(1);
    expect(r.stderr).toMatch(/ligne \d+ : la scène « scène \[1\] été » pose plus de 500[\s  ]000 éléments/);
    expect(existsSync(join(d, 'sortie'))).toBe(false);
  });

  it('des boucles dont le corps est une condition s\'arrêtent aussi', () => {
    const d = dossier();
    writeFileSync(join(d, 'p.humalis'), boucles(60, 5, 'si v0 est plus grand que 100 :\n' + ' '.repeat(32) + 'cube a v0, 0, 0 de 1 par 1 par 1'));
    const r = humalis(['compile', 'p.humalis', '--cible', 'unreal', '--sans-importer', '--sortie', 'sortie'], { cwd: d, env });
    expect(r.status, r.stderr.slice(0, 600)).toBe(1);
    expect(r.stderr).toMatch(/pose plus de 500[\s  ]000 éléments/);
  });

  it('usage normal : un grand décor de 90 000 cubes (deux boucles de 300) se compile, pour Unreal comme pour le web', () => {
    const d = dossier();
    writeFileSync(join(d, `${nom}.humalis`), boucles(300, 2));
    const r = humalis(['compile', `${nom}.humalis`, '--cible', 'unreal', '--sans-importer', '--sortie', nom], { cwd: d, env });
    expect(r.status, r.stderr.slice(0, 600)).toBe(0);
    const donnees = JSON.parse(readFileSync(join(d, nom, 'Scripts', 'donnees_scene.json'), 'utf8')) as { formes: unknown[] };
    expect(donnees.formes).toHaveLength(90_000);
  });
});

// ─── importer-blender : un fichier Blender reçu ───

const blender = trouverBlender();

/** Un PNG uni, écrit à la main. */
function png(largeur: number, hauteur: number, rvb: [number, number, number]): Buffer {
  const lignes = Buffer.concat(Array.from({ length: hauteur }, () => Buffer.concat([Buffer.from([0]), ...Array.from({ length: largeur }, () => Buffer.from(rvb))])));
  const bloc = (type: string, donnees: Buffer) => {
    const corps = Buffer.concat([Buffer.from(type, 'latin1'), donnees]);
    const taille = Buffer.alloc(4);
    taille.writeUInt32BE(donnees.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(corps));
    return Buffer.concat([taille, corps, crc]);
  };
  const entete = Buffer.alloc(13);
  entete.writeUInt32BE(largeur, 0);
  entete.writeUInt32BE(hauteur, 4);
  entete.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloc('IHDR', entete), bloc('IDAT', deflateSync(lignes)), bloc('IEND', Buffer.alloc(0))]);
}

/**
 * Fabrique « <dossier>/<nom>.blend » : un cube dont la matière lit l'image donnée (chemin absolu sur le disque), nommée
 * dans le fichier par « cheminEcrit » (« //… » : relatif au fichier Blender), empaquetée ou non.
 */
function fabriquerBlend(blend: string, image: string, cheminEcrit: string, empaqueter = false): void {
  const script = [
    'import bpy, os',
    'bpy.ops.wm.read_factory_settings(use_empty=True)',
    'bpy.ops.mesh.primitive_cube_add()',
    'cube = bpy.context.active_object',
    'img = bpy.data.images.load(os.environ["IMAGE"])',
    ...(empaqueter ? ['img.pack()'] : []),
    'img.filepath = os.environ["CHEMIN_ECRIT"]',
    'm = bpy.data.materials.new("M"); m.use_nodes = True',
    't = m.node_tree.nodes.new("ShaderNodeTexImage"); t.image = img',
    'b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")',
    'm.node_tree.links.new(t.outputs["Color"], b.inputs["Base Color"])',
    'cube.data.materials.append(m)',
    'bpy.ops.wm.save_as_mainfile(filepath=os.environ["BLEND"])',
  ].join('\n');
  const r = spawnSync(blender!.chemin, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python-expr', script], {
    encoding: 'utf8', timeout: 120_000, env: { ...process.env, IMAGE: image, CHEMIN_ECRIT: cheminEcrit, BLEND: blend },
  });
  expect(r.status, r.stderr).toBe(0);
}

describe.skipIf(!blender)('importer-blender : un fichier Blender reçu ne fait pas entrer dans le modèle un fichier pris hors de son dossier', () => {
  it('une image hors du dossier du fichier Blender (« //../secret/photo.png ») : refus qui la nomme, rien d\'écrit', () => {
    const d = dossier();
    mkdirSync(join(d, 'pack'));
    mkdirSync(join(d, 'secret'));
    const photo = png(4, 4, [200, 10, 10]);
    writeFileSync(join(d, 'secret', 'photo.png'), photo);
    fabriquerBlend(join(d, 'pack', 'modele.blend'), join(d, 'secret', 'photo.png'), '//../secret/photo.png');
    for (const sortie of ['modele.glb', 'modele.gltf']) {
      const r = humalis(['importer-blender', join('pack', 'modele.blend'), '--sortie', join('sortie', sortie)], { cwd: d });
      const ecrits = existsSync(join(d, 'sortie')) ? readdirSync(join(d, 'sortie')) : [];
      // Sans le refus, les octets de la photo se retrouvaient dans le modèle (ou à côté, pour un .gltf).
      expect(ecrits.some((f) => readFileSync(join(d, 'sortie', f)).includes(photo))).toBe(false);
      expect(r.status, r.stderr).toBe(1);
      expect(r.stderr).toMatch(/hors de son dossier/);
      expect(r.stderr).toContain(join('secret', 'photo.png'));
      expect(ecrits).toEqual([]);
    }
  }, 240_000);

  it('--avec-fichiers-exterieurs : la même image entre dans le modèle, et la commande la nomme ; une variable de la machine ne suffit pas', () => {
    const d = dossier();
    mkdirSync(join(d, 'pack'));
    mkdirSync(join(d, 'textures'));
    const photo = png(4, 4, [200, 10, 10]);
    writeFileSync(join(d, 'textures', 'bois.png'), photo);
    fabriquerBlend(join(d, 'pack', 'modele.blend'), join(d, 'textures', 'bois.png'), '//../textures/bois.png');
    const sans = humalis(['importer-blender', join('pack', 'modele.blend'), '--sortie', 'sans.glb'], { cwd: d, env: { ...process.env, HUMALIS_BLENDER_EXTERIEURS: '1' } });
    expect(sans.status, sans.stderr).toBe(1);
    expect(sans.stderr).toContain('--avec-fichiers-exterieurs');
    expect(existsSync(join(d, 'sans.glb'))).toBe(false);
    const avec = humalis(['importer-blender', join('pack', 'modele.blend'), '--avec-fichiers-exterieurs', '--sortie', 'avec.glb'], { cwd: d });
    expect(avec.status, avec.stderr).toBe(0);
    expect(readFileSync(join(d, 'avec.glb')).includes(photo)).toBe(true);
    expect(avec.stderr).toContain(join('textures', 'bois.png'));
  }, 240_000);

  /** Lance un script dans Blender (sans exécution automatique), avec des variables d'environnement. */
  const blenderScript = (lignes: string[], env: Record<string, string>) => {
    const r = spawnSync(blender!.chemin, ['--background', '--factory-startup', '--disable-autoexec', '--python-exit-code', '1', '--python-expr', lignes.join('\n')], { encoding: 'utf8', timeout: 120_000, env: { ...process.env, ...env } });
    expect(r.status, r.stderr).toBe(0);
  };

  it('une bibliothèque liée hors du dossier (un autre fichier Blender de la machine) : refus qui la nomme', () => {
    const d = dossier();
    mkdirSync(join(d, 'pack'));
    mkdirSync(join(d, 'ailleurs'));
    blenderScript(['import bpy, os', 'bpy.ops.wm.save_as_mainfile(filepath=os.environ["BIBLIOTHEQUE"])'], { BIBLIOTHEQUE: join(d, 'ailleurs', 'prive.blend') });
    blenderScript([
      'import bpy, os',
      'bpy.ops.wm.read_factory_settings(use_empty=True)',
      'with bpy.data.libraries.load(os.environ["BIBLIOTHEQUE"], link=True) as (source, lie):',
      '    lie.objects = list(source.objects)',
      'for objet in lie.objects:',
      '    bpy.context.scene.collection.objects.link(objet)',
      'bpy.ops.wm.save_as_mainfile(filepath=os.environ["BLEND"])',
    ], { BIBLIOTHEQUE: join(d, 'ailleurs', 'prive.blend'), BLEND: join(d, 'pack', 'lie.blend') });
    const r = humalis(['importer-blender', join('pack', 'lie.blend')], { cwd: d });
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toContain(join('ailleurs', 'prive.blend'));
    expect(readdirSync(join(d, 'pack'))).toEqual(['lie.blend']);
  }, 240_000);

  it('usage normal : un texte en relief écrit avec une police rangée ailleurs sur la machine s\'exporte', () => {
    const d = dossier();
    mkdirSync(join(d, 'pack'));
    mkdirSync(join(d, 'polices'));
    blenderScript([
      'import bpy, glob, os, shutil',
      'police = os.path.join(bpy.utils.system_resource("DATAFILES"), "fonts", "Inter.woff2")',
      'shutil.copy(police, os.environ["POLICE"])',
      'bpy.ops.wm.read_factory_settings(use_empty=True)',
      'bpy.ops.object.text_add()',
      'bpy.context.active_object.data.font = bpy.data.fonts.load(os.environ["POLICE"])',
      'bpy.ops.wm.save_as_mainfile(filepath=os.environ["BLEND"])',
    ], { POLICE: join(d, 'polices', 'police.woff2'), BLEND: join(d, 'pack', 'texte.blend') });
    const r = humalis(['importer-blender', join('pack', 'texte.blend')], { cwd: d });
    expect(r.status, r.stderr).toBe(0);
    expect(existsSync(join(d, 'pack', 'texte.glb'))).toBe(true);
  }, 240_000);

  it('un pilote Python (« driver ») du fichier n\'est jamais évalué par importer-blender', () => {
    const d = dossier();
    const temoin = join(d, 'temoin.txt');
    const blend = join(d, 'pilote.blend');
    const script = [
      'import bpy, os',
      'bpy.ops.mesh.primitive_cube_add()',
      'pilote = bpy.context.active_object.driver_add("location", 0).driver',
      'pilote.type = "SCRIPTED"',
      'pilote.expression = "open(" + repr(os.environ["TEMOIN"]) + ", \'w\').close() or 1"',
      'bpy.ops.wm.save_as_mainfile(filepath=os.environ["BLEND"])',
    ].join('\n');
    const lancer = (args: string[]) => spawnSync(blender!.chemin, ['--background', '--factory-startup', ...args], { encoding: 'utf8', timeout: 120_000, env: { ...process.env, TEMOIN: temoin, BLEND: blend } });
    expect(lancer(['--python-exit-code', '1', '--python-expr', script]).status).toBe(0);
    expect(existsSync(temoin)).toBe(false);
    // Le piège est réel : Blender l'évalue quand on lui permet l'exécution automatique.
    lancer(['--enable-autoexec', blend, '--python-expr', 'import bpy; bpy.context.view_layer.update(); bpy.context.scene.frame_set(2); bpy.context.view_layer.update()']);
    expect(existsSync(temoin)).toBe(true);
    rmSync(temoin);
    const r = humalis(['importer-blender', 'pilote.blend'], { cwd: d });
    expect(r.status, r.stderr).toBe(0);
    expect(existsSync(join(d, 'pilote.glb'))).toBe(true);
    expect(existsSync(temoin)).toBe(false);
  }, 240_000);

  it('usage normal : une image à côté du fichier, une image empaquetée, une image absente de cette machine', () => {
    const d = dossier();
    const pack = join(d, nom);
    mkdirSync(join(pack, 'textures'), { recursive: true });
    mkdirSync(join(d, 'ailleurs'));
    const bois = png(4, 4, [120, 80, 40]);
    writeFileSync(join(pack, 'textures', 'bois clair.png'), bois);
    writeFileSync(join(d, 'ailleurs', 'peinture.png'), png(4, 4, [10, 10, 200]));
    // À côté du fichier Blender, dans un sous-dossier.
    fabriquerBlend(join(pack, 'voisine.blend'), join(pack, 'textures', 'bois clair.png'), '//textures/bois clair.png');
    const un = humalis(['importer-blender', join(nom, 'voisine.blend')], { cwd: d });
    expect(un.status, un.stderr).toBe(0);
    expect(readFileSync(join(pack, 'voisine.glb')).includes(bois)).toBe(true);
    // Empaquetée dans le fichier Blender : l'image d'origine, hors du dossier, n'est plus lue.
    fabriquerBlend(join(pack, 'empaquetee.blend'), join(d, 'ailleurs', 'peinture.png'), '//../ailleurs/peinture.png', true);
    const deux = humalis(['importer-blender', join(nom, 'empaquetee.blend')], { cwd: d });
    expect(deux.status, deux.stderr).toBe(0);
    // Un chemin de la machine de l'auteur, qui n'existe pas ici : rien à lire, donc rien à refuser.
    fabriquerBlend(join(pack, 'absente.blend'), join(pack, 'textures', 'bois clair.png'), '/dossier/qui/n/existe/pas/bois.png');
    const trois = humalis(['importer-blender', join(nom, 'absente.blend')], { cwd: d });
    expect(trois.status, trois.stderr).toBe(0);
  }, 300_000);
});

describe.skipIf(!blender)('importer-blender vers un .gltf : une texture nommée par le fichier Blender ne remplace pas un fichier déjà là', () => {
  /** Le fichier Blender reçu : sa matière lit « logo.png », rangé à côté de lui. */
  function recu() {
    const d = dossier();
    mkdirSync(join(d, 'pack'));
    mkdirSync(join(d, 'mon projet'));
    writeFileSync(join(d, 'pack', 'logo.png'), png(2, 2, [10, 200, 10]));
    fabriquerBlend(join(d, 'pack', 'modele.blend'), join(d, 'pack', 'logo.png'), '//logo.png');
    return d;
  }

  it('« logo.png » existe à côté de la sortie : il reste intact, l\'export est refusé et rien n\'est écrit', () => {
    const d = recu();
    const monLogo = png(8, 8, [10, 10, 200]);
    writeFileSync(join(d, 'mon projet', 'logo.png'), monLogo);
    const r = humalis(['importer-blender', join('pack', 'modele.blend'), '--sortie', join('mon projet', 'modele.gltf')], { cwd: d });
    expect(readFileSync(join(d, 'mon projet', 'logo.png')).equals(monLogo)).toBe(true);
    expect(r.status, r.stderr).toBe(1);
    expect(r.stderr).toMatch(/« logo\.png ».*existe déjà/);
    expect(readdirSync(join(d, 'mon projet'))).toEqual(['logo.png']);
  }, 240_000);

  it('usage normal : un dossier neuf, un second export au même endroit, un export à côté de la texture d\'origine', () => {
    const d = recu();
    const sortie = join(nom, 'modele.gltf');
    const un = humalis(['importer-blender', join('pack', 'modele.blend'), '--sortie', sortie], { cwd: d });
    expect(un.status, un.stderr).toBe(0);
    expect(readdirSync(join(d, nom)).sort()).toEqual(['logo.png', 'modele.bin', 'modele.gltf']);
    // Le second export remplace les fichiers du premier : l'ancien .gltf les nomme.
    writeFileSync(join(d, nom, 'logo.png'), png(2, 2, [1, 2, 3]));
    const deux = humalis(['importer-blender', join('pack', 'modele.blend'), '--sortie', sortie], { cwd: d });
    expect(deux.status, deux.stderr).toBe(0);
    expect(readFileSync(join(d, nom, 'logo.png')).equals(readFileSync(join(d, 'pack', 'logo.png')))).toBe(true);
    // Exporter à côté du fichier Blender : la texture d'origine est déjà là, identique.
    const trois = humalis(['importer-blender', join('pack', 'modele.blend'), '--sortie', join('pack', 'modele.gltf')], { cwd: d });
    expect(trois.status, trois.stderr).toBe(0);
    expect(readdirSync(join(d, 'pack')).sort()).toEqual(['logo.png', 'modele.bin', 'modele.blend', 'modele.gltf']);
  }, 300_000);
});

// ─── Ce que l'éditeur d'Unreal ouvre sur le réseau ───

const SCENE_JEU = `page "p" :
    variable heros = fiche avec x 0 et y 0 et z -2 et au_sol faux
    titre "${nom}"
    scene 3d "${nom}" de 800 par 500 avec description "${nom}" :
        camera qui suit heros a 6 metres derriere
        plan a 0, 0, 0 de 30 par 30 avec couleur "#8d8a84"
        personnage a heros.x, heros.y, heros.z de 1,8 metres
    sequence "${nom}" de 320 par 180 :
        plan "${nom}" de 0 a 1 secondes :
            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0
    a chaque image :
        si la touche "espace" est enfoncee :
            afficher "x"
`;

function projetProduit(source: string): Map<string, string> {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetUnreal(r.application!, { nom, source: `${nom}.humalis` }).fichiers;
}

describe('le bus de messages de l\'éditeur (UDP, réseau local) reste fermé', () => {
  it('le projet produit le ferme dans ses réglages, pour une scène comme pour un jeu', () => {
    for (const source of [SCENE, SCENE_JEU]) {
      const ini = projetProduit(source).get('Config/DefaultEngine.ini')!;
      const section = ini.split(/\n(?=\[)/).find((bloc) => bloc.startsWith('[/Script/UdpMessaging.UdpMessagingSettings]'));
      expect(section, ini.slice(0, 400)).toBeDefined();
      expect(section!.split('\n').slice(1).filter(Boolean)).toEqual(['EnableTransport=False', 'EnableTunnel=False']);
    }
  });

  it('chaque lancement d\'Unreal écrit dans les scripts du projet porte l\'option qui le ferme', () => {
    const fichiers = projetProduit(SCENE_JEU);
    for (const script of ['construire.sh', 'construire.ps1', 'filmer.sh', 'filmer.ps1']) {
      const lancements = fichiers.get(script)!.split('\n').filter((ligne) => /-Unattended/.test(ligne));
      expect(lancements.length, script).toBeGreaterThan(0);
      for (const ligne of lancements) {
        expect(ligne, script).toMatch(/(^|[\s'"])-UDPMESSAGING_TRANSPORT_ENABLE=0($|[\s'"])/);
        // Le serveur de traces d'Unreal (ports 1981 et 1989, ouverts au réseau) n'est pas lancé non plus.
        expect(ligne, script).toMatch(/(^|[\s'"])-notraceserver($|[\s'"])/);
        // Les statistiques d'usage d'Epic sont coupées pour ce lancement ; entre apostrophes, à cause des crochets.
        expect(ligne, script).toContain("'-ini:Engine:[HTTP]:bEnableHttp=False'");
        // Jamais par le réglage du compte : l'éditeur y effacerait le « non » déjà enregistré de l'utilisateur.
        expect(ligne, script).not.toContain('bSendUsageData');
      }
      expect(fichiers.get(script)).not.toContain('OPTION_UNREAL');
      if (script.endsWith('.sh')) expect(spawnSync('sh', ['-n'], { input: fichiers.get(script)! }).status).toBe(0);
    }
    expect(fichiers.get('construire.sh')!.split('\n').filter((ligne) => /-Unattended/.test(ligne))).toHaveLength(3);
  });
});

// ─── Un chemin de projet qu'Unreal lirait de travers ───

describe.skipIf(process.platform === 'win32')('un dossier dont le chemin porte « .py » ou un guillemet : Unreal n\'y est jamais lancé', () => {
  /** Un faux Unreal qui note chaque lancement (un témoin par appel) et réussit. */
  function fauxUnrealTemoin(d: string): { racine: string; lancements: () => string[] } {
    const racine = fauxUnreal(d);
    const journal = join(d, 'lancements.txt');
    const plateforme = process.platform === 'darwin' ? 'Mac' : 'Linux';
    writeFileSync(join(racine, 'Engine', 'Binaries', plateforme, 'UnrealEditor-Cmd'), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${journal}"\n`, { mode: 0o755 });
    return { racine, lancements: () => (existsSync(journal) ? readFileSync(journal, 'utf8').split('\n').filter(Boolean) : []) };
  }

  it('la règle : « .py » où qu\'il soit dans le chemin, ou un guillemet ; pas les accents, les espaces, les crochets, « py » sans point', () => {
    for (const refuse of ['/projets/demo.py films/sortie', '/projets/outils.python/sortie', '/projets/Mon.PY/sortie', '/projets/a" -run=x/sortie', '/projets/v=2 final/sortie']) {
      expect(cheminMalLuParUnreal(refuse), refuse).toBeDefined();
    }
    for (const accepte of [`/projets/${nom}/sortie`, '/projets/python/sortie', '/projets/copy/jeu.final', '/projets/l\'été (2)/sortie', '/projets/50% [brouillon] {x}/sortie', '/projets/v=2/sortie', '/projets/mes films/v=2/sortie']) {
      expect(cheminMalLuParUnreal(accepte), accepte).toBeUndefined();
    }
  });

  it('humalis compile et filmer refusent avant d\'écrire ; --sans-importer écrit sans lancer Unreal', () => {
    const d = dossier();
    const ici = join(d, 'demo.py films');
    mkdirSync(ici);
    writeFileSync(join(ici, 'film.humalis'), SCENE);
    const faux = fauxUnrealTemoin(d);
    const env = { ...process.env, HUMALIS_UNREAL: faux.racine };
    const compile = humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'sortie'], { cwd: ici, env });
    expect(compile.status, compile.stderr).toBe(1);
    expect(compile.stderr).toMatch(/demo\.py films.*« \.py »/);
    // « v=2 final » : dans le vrai moteur, l'import échoue (Unreal ne retrouve plus le projet) ; refusé avec un message clair.
    mkdirSync(join(d, 'v=2 final'));
    writeFileSync(join(d, 'v=2 final', 'film.humalis'), SCENE);
    const egal = humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'sortie'], { cwd: join(d, 'v=2 final'), env });
    expect(egal.status, egal.stderr).toBe(1);
    expect(egal.stderr).toMatch(/« = » suivi d'une espace/);
    expect(existsSync(join(d, 'v=2 final', 'sortie'))).toBe(false);
    expect(existsSync(join(ici, 'sortie'))).toBe(false);
    const filmer = humalis(['filmer', 'film.humalis', '--projet', 'projet', '--sortie', 'film.mp4'], { cwd: ici, env });
    expect(filmer.status, filmer.stderr).toBe(1);
    expect(filmer.stderr).toMatch(/« \.py »/);
    expect(existsSync(join(ici, 'projet'))).toBe(false);
    expect(faux.lancements()).toEqual([]);
    // Sans Unreal, le projet s'écrit : ses scripts refuseront là, et marcheront une fois le dossier déplacé.
    const sans = humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'sortie', '--sans-importer'], { cwd: ici, env });
    expect(sans.status, sans.stderr).toBe(0);
    expect(faux.lancements()).toEqual([]);
  });

  it('usage normal : « scène [1] été » se compile et Unreal y est lancé sur le script du projet', () => {
    const d = dossier();
    const ici = join(d, nom);
    mkdirSync(ici);
    writeFileSync(join(ici, 'film.humalis'), SCENE);
    const faux = fauxUnrealTemoin(d);
    const r = humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'sortie'], { cwd: ici, env: { ...process.env, HUMALIS_UNREAL: faux.racine } });
    expect(r.status, r.stderr).toBe(0);
    expect(faux.lancements()).toHaveLength(1);
    expect(faux.lancements()[0]).toContain(`-script=${join(ici, 'sortie', 'Scripts', 'construire_projet.py')}`);
  });

  it('les scripts joints au projet refusent de même dans un dossier déplacé, et tournent ailleurs', () => {
    const d = dossier();
    const faux = fauxUnrealTemoin(d);
    const fichiers = projetProduit(SCENE);
    for (const [lieu, attendu] of [['demo.py films', 2], ['a" b', 2], ['v=2 final', 2], ['v=2', 0], [nom, 0]] as const) {
      const projet = join(d, lieu);
      mkdirSync(join(projet, 'Scripts'), { recursive: true });
      for (const script of ['construire.sh', 'filmer.sh']) writeFileSync(join(projet, script), fichiers.get(script)!);
      const avant = faux.lancements().length;
      const r = spawnSync('sh', [join(projet, 'construire.sh')], { encoding: 'utf8', env: { ...process.env, HUMALIS_UNREAL: faux.racine } });
      expect(r.status, `${lieu} : ${r.stderr}`).toBe(attendu);
      expect(faux.lancements().length - avant, lieu).toBe(attendu === 0 ? 1 : 0);
      if (attendu !== 0) {
        expect(r.stderr).toContain('Déplacez le projet');
        const f = spawnSync('sh', [join(projet, 'filmer.sh')], { encoding: 'utf8', env: { ...process.env, HUMALIS_UNREAL: faux.racine } });
        expect(f.status, f.stderr).toBe(2);
        expect(faux.lancements().length - avant).toBe(0);
      }
    }
    for (const script of ['construire.ps1', 'filmer.ps1']) expect(fichiers.get(script)).toContain("if ($Ici -match '\\.py|=.* ') { throw");
  });
});

// ─── Un dossier de projet reçu déjà rempli : le code qu'Unreal lancerait de lui-même ───

describe.skipIf(process.platform === 'win32')('un dossier de projet qui porte du code que Humalis n\'a pas écrit : dit avant de lancer Unreal', () => {
  /** Un faux Unreal qui écrit sur l'erreur standard : sa ligne se range après l'avertissement, s'il est bien dit avant. */
  function preparer(): { d: string; env: NodeJS.ProcessEnv; compile: (...plus: string[]) => ReturnType<typeof humalis>; poser: (relatif: string, contenu: string | Buffer) => void; lancements: () => string } {
    const d = dossier();
    writeFileSync(join(d, 'film.humalis'), SCENE);
    const racine = fauxUnreal(d);
    const journal = join(d, 'lancements.txt');
    writeFileSync(join(racine, 'Engine', 'Binaries', process.platform === 'darwin' ? 'Mac' : 'Linux', 'UnrealEditor-Cmd'), `#!/bin/sh\necho lancé >> "${journal}"\n`, { mode: 0o755 });
    const env = { ...process.env, HUMALIS_UNREAL: racine };
    return {
      d,
      env,
      compile: (...plus) => humalis(['compile', 'film.humalis', '--cible', 'unreal', '--sortie', 'projet', ...plus], { cwd: d, env }),
      poser: (relatif, contenu) => {
        mkdirSync(join(d, 'projet', relatif, '..'), { recursive: true });
        writeFileSync(join(d, 'projet', relatif), contenu);
      },
      lancements: () => (existsSync(journal) ? readFileSync(journal, 'utf8') : ''),
    };
  }

  it('Python de démarrage, greffon, module posé près des scripts, réglages, outil d\'éditeur : chacun est nommé', () => {
    const { compile, poser, lancements } = preparer();
    expect(compile('--sans-importer').status).toBe(0);
    poser('Content/Python/init_unreal.py', 'print("x")');
    poser('Plugins/Outil/Outil.uplugin', '{}');
    poser('Scripts/json.py', 'print("x")');
    poser('Source/Autre.Target.cs', '//');
    poser('Saved/Config/MacEditor/Engine.ini', Buffer.from('\ufeff[/Script/PythonScriptPlugin.PythonScriptPluginSettings]\r\n+StartupScripts=/x/y.py\r\n', 'utf16le'));
    poser('Config/Mac/MacEngine.ini', '[/Script/PythonScriptPlugin.PythonScriptPluginSettings]\nbRemoteExecution=True\n');
    poser('Content/Outils/Demarrage.uasset', Buffer.concat([Buffer.alloc(3000), Buffer.from('bRunEditorUtilityOnStartup\0'), Buffer.alloc(50)]));
    const r = compile();
    expect(r.status, r.stderr).toBe(0);
    expect(lancements()).toBe('lancé\n');
    expect(r.stderr).toMatch(/Attention : .*code que Humalis n'a pas écrit/);
    for (const attendu of ['Content/Python/init_unreal.py', 'Plugins/Outil/Outil.uplugin', 'Scripts/json.py', 'Source/Autre.Target.cs', 'Saved/Config/MacEditor/Engine.ini', 'Config/Mac/MacEngine.ini', 'Content/Outils/Demarrage.uasset']) {
      expect(r.stderr).toContain(attendu);
    }
    // Dit avant l'annonce du lancement.
    expect(r.stderr.indexOf('Attention :')).toBeLessThan(r.stderr.indexOf('Import et assemblage du niveau'));
  });

  it('un dossier de code remplacé par un lien est nommé ; un nom de fichier ne commande pas le terminal', () => {
    const { d, compile, poser } = preparer();
    expect(compile('--sans-importer').status).toBe(0);
    mkdirSync(join(d, 'ailleurs'));
    symlinkSync(join(d, 'ailleurs'), join(d, 'projet', 'Plugins'));
    poser('Content/Python/a\u001b[2J\nb.py', '');
    const r = compile();
    expect(r.stderr).toMatch(/\n {2}Plugins \(/);
    expect(r.stderr).not.toContain('\u001b[2J');
    expect(r.stderr).toContain('a?[2J?b.py');
  });

  it('filmer --projet le dit aussi, même avec --sans-importer', () => {
    const { d, env, compile, poser } = preparer();
    expect(compile('--sans-importer').status).toBe(0);
    poser('Content/Python/init_unreal.py', 'print("x")');
    const r = humalis(['filmer', 'film.humalis', '--projet', 'projet', '--sans-importer', '--sortie', 'film.mp4'], { cwd: d, env });
    expect(r.stderr).toContain('Content/Python/init_unreal.py');
    expect(r.stderr.indexOf('Attention :')).toBeLessThan(r.stderr.indexOf('Rendu Movie Render Queue'));
  });

  it('un fichier que la liste des produits nomme à tort est retiré avant, pas lancé', () => {
    const { d, compile, poser } = preparer();
    expect(compile('--sans-importer').status).toBe(0);
    poser('Content/Python/init_unreal.py', 'print("x")');
    const liste = join(d, 'projet', '.humalis-fichiers.json');
    writeFileSync(liste, JSON.stringify([...(JSON.parse(readFileSync(liste, 'utf8')) as string[]), 'Content/Python/init_unreal.py']));
    const r = compile();
    expect(existsSync(join(d, 'projet', 'Content', 'Python', 'init_unreal.py'))).toBe(false);
    expect(r.stderr).not.toContain('Attention :');
  });

  it('le cache que Python garde des scripts de Humalis, préparé ailleurs, est retiré avant le lancement', () => {
    const { d, compile, poser } = preparer();
    expect(compile('--sans-importer').status).toBe(0);
    poser('Scripts/__pycache__/construire_sequences.cpython-313.pyc', 'x');
    const r = compile();
    expect(existsSync(join(d, 'projet', 'Scripts', '__pycache__'))).toBe(false);
    expect(r.stderr).not.toContain('Attention :');
  });

  it('usage normal : un dossier neuf, un projet repris avec ce qu\'Unreal y écrit, --sans-importer : rien n\'est dit', () => {
    const { d, compile, poser, lancements } = preparer();
    expect(compile().stderr).not.toContain('Attention :');
    poser('Saved/Config/MacEditor/EditorPerProjectUserSettings.ini', '[/Script/PythonScriptPlugin.PythonScriptPluginUserSettings]\nbDeveloperMode=False\n');
    poser('Saved/Config/MacEditor/Engine.ini', '[/Script/PythonScriptPlugin.PythonScriptPluginSettings]\nbRemoteExecution=False\n-StartupScripts=x\n');
    poser('Content/Cartes/Principale.umap', Buffer.alloc(5000));
    poser('Binaries/Mac/UnrealEditor.modules', '{}');
    poser('Scripts/.DS_Store', '');
    expect(compile().stderr).not.toContain('Attention :');
    expect(lancements()).toBe('lancé\nlancé\n');
    expect(codeRecuDansLeProjet(join(d, 'absent'), new Set())).toEqual([]);
    poser('Content/Python/init_unreal.py', '');
    expect(compile('--sans-importer').stderr).not.toContain('Attention :');
  });
});
