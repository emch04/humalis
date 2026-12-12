import { afterEach, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';
import { trouverFfmpeg } from '../../src/cibles/unreal/outils.js';
import { analyserOptionsFilmer, assemblerVideoFfmpeg, argumentsFfmpeg, estimerOctetsImages, MARGE_DISQUE_OCTETS, sonderVideoFfprobe, verifierBornesFilmer, verifierEspaceDisque, verifierEspaceFilmer } from '../../src/cibles/unreal/rendu-video.js';

const cli = fileURLToPath(new URL('../../dist/cli.js', import.meta.url));
const nom = 'scène [1] été';
const dossiers: string[] = [];
function dossier() {
  const d = mkdtempSync(join(tmpdir(), nom + '-'));
  dossiers.push(d);
  return d;
}
afterEach(() => {
  for (const d of dossiers.splice(0)) rmSync(d, { recursive: true, force: true });
});

function fabriquer(...args: string[]) {
  const ffmpeg = trouverFfmpeg();
  if (!ffmpeg) throw new Error('Cet essai nécessite FFmpeg.');
  const r = spawnSync(ffmpeg.chemin, ['-v', 'error', '-f', 'lavfi', '-i', ...args], { encoding: 'utf8', timeout: 10000 });
  expect(r.status, r.stderr).toBe(0);
}

function film(debut = 0) {
  const dossierImages = dossier();
  fabriquer('testsrc=duration=1:size=160x90:rate=24', '-start_number', String(debut), join(dossierImages, 'image_%04d.png'));
  return { dossierImages, cadence: 24, duree: 1, format: 'mp4' as const, qualite: 'apercu' as const, sortie: join(dossierImages, nom + '.mp4') };
}

it.each(['mp4', 'prores'] as const)('conserve les 24 images avec une musique courte en %s', (format) => {
  const p = film();
  const fichier = join(p.dossierImages, nom + '.wav');
  fabriquer('sine=frequency=440:duration=0.25', fichier);
  const sortie = format === 'mp4' ? p.sortie : p.sortie.replace(/mp4$/, 'mov');
  const r = assemblerVideoFfmpeg({ ...p, format, sortie, musique: { fichier, fondu: 0.1, volume: 0.6 } });
  expect(r).toMatchObject({ ok: true, nbImages: 24 });
  const sonde = sonderVideoFfprobe(sortie);
  expect(sonde).toMatchObject({ nbImages: 24, fps: 24, aAudio: true });
  expect(sonde!.duree).toBeCloseTo(1, 1);
});

it('compte aussi les numéros à cinq chiffres à la jonction 9999/10000', () => {
  const p = film(9990);
  expect(assemblerVideoFfmpeg(p)).toMatchObject({ ok: true, nbImages: 24 });
  expect(sonderVideoFfprobe(p.sortie)?.nbImages).toBe(24);
});

it('refuse une suite discontinue sans annoncer un film complet', () => {
  const p = film();
  renameSync(join(p.dossierImages, 'image_0010.png'), join(p.dossierImages, 'brouillon.png'));
  expect(assemblerVideoFfmpeg(p).ok).toBe(false);
  expect(existsSync(p.sortie)).toBe(false);
});

it('un film existant est remplacé d’un coup par le nouveau, et reste intact si l’encodage échoue', () => {
  const p = film();
  writeFileSync(p.sortie, 'montage précédent');
  const fichier = join(p.dossierImages, nom + '.wav');
  writeFileSync(fichier, 'enregistrement incomplet');
  expect(assemblerVideoFfmpeg({ ...p, musique: { fichier, volume: 1, fondu: 0 } }).ok).toBe(false);
  expect(readFileSync(p.sortie, 'utf8')).toBe('montage précédent');
  expect(assemblerVideoFfmpeg(p)).toMatchObject({ ok: true, nbImages: 24 });
  expect(sonderVideoFfprobe(p.sortie)?.nbImages).toBe(24);
  expect(readdirSync(p.dossierImages).filter((f) => !/^image_/.test(f)).sort()).toEqual([nom + '.mp4', nom + '.wav'].sort());
});

it('nettoie un encodage interrompu par une erreur de format', () => {
  const p = film();
  const fichier = join(p.dossierImages, nom + '.wav');
  writeFileSync(fichier, 'enregistrement incomplet');
  expect(assemblerVideoFfmpeg({ ...p, musique: { fichier, volume: 1, fondu: 0 } }).ok).toBe(false);
  expect(readdirSync(p.dossierImages).length).toBe(25);
  expect(existsSync(p.sortie)).toBe(false);
});

it('limite les entrées aux fichiers locaux et aux formats prévus, y compris le son', () => {
  const p = film();
  for (const [extension, demux] of [['wav', 'wav'], ['mp3', 'mp3'], ['m4a', 'mov']]) {
    const fichier = join(p.dossierImages, nom + '.' + extension);
    const args = argumentsFfmpeg({ ...p, musique: { fichier, volume: 1, fondu: 0 } });
    expect(args.flatMap((a, i) => a === '-protocol_whitelist' ? [args[i + 1]] : [])).toEqual(['file', 'file']);
    expect(args.flatMap((a, i) => a === '-f' ? [args[i + 1]] : [])).toEqual(['image2', demux]);
  }
});

it('additionne les besoins sur le même volume, sans réserver les octets', () => {
  const d = dossier();
  const st = statfsSync(d);
  const libre = st.bavail * st.bsize;
  expect(libre).toBeGreaterThan(MARGE_DISQUE_OCTETS);
  const part = Math.ceil((libre - MARGE_DISQUE_OCTETS) * 0.7);
  const lieux = [{ dossier: d, octets: part }, { dossier: join(d, 'sortie'), octets: part }];
  expect(verifierEspaceFilmer(lieux).ok).toBe(false);
  expect(verifierEspaceFilmer(lieux.slice(0, 1)).ok).toBe(true);
});

it('un disque qui ne dit pas sa place ne bloque pas le rendu ; une estimation impossible, si', () => {
  for (const lire of [() => NaN, () => -1, () => { throw new Error('mesure indisponible'); }, () => 2 ** 63]) expect(verifierEspaceDisque(nom, 4096, lire).ok).toBe(true);
  expect(verifierEspaceDisque(nom, 4096, () => MARGE_DISQUE_OCTETS).ok).toBe(false);
  expect(verifierEspaceDisque(nom, NaN, () => 100 * 1024 ** 3).ok).toBe(false);
});

it('réserve au moins le volume des pixels sans compter sur la compression', () => {
  expect(estimerOctetsImages(3840, 2160, 14400, 'haute')).toBeGreaterThanOrEqual(3840 * 2160 * 14400 * 3);
  // Sans exiger le double de ce que pèsent les images : 5 minutes en 4K et 16 bits demandent moins de 400 Go.
  expect(estimerOctetsImages(3840, 2160, 7200, 'cinema')).toBeLessThan(400e9);
});

const grande = { nom, duree: 600, largeur: 7680, hauteur: 4320, cadence: 120 };
it('accepte les grands formats valides et écarte les données numériques invalides', () => {
  expect(verifierBornesFilmer(grande, { dureeMax: 600 }).ok).toBe(true);
  for (const champ of ['largeur', 'hauteur', 'cadence', 'duree']) {
    for (const n of [0, NaN, Infinity, -1]) {
      expect(verifierBornesFilmer({ ...grande, [champ]: n }, { dureeMax: 600 }).ok, champ).toBe(false);
    }
  }
  expect(verifierBornesFilmer(grande, { dureeMax: NaN }).ok).toBe(false);
  expect(analyserOptionsFilmer([nom + '.humalis', '--delai-max', '0.0001']).ok).toBe(false);
});

function scene(duree = 1) {
  return `page "salon" :
    titre "${nom}"
    scene 3d "${nom}" de 320 par 180 avec description "${nom}" :
        camera a 0, 2, 6 regardant 0, 0, 0
        cube a 0, 0, 0 de 1 par 1 par 1
    sequence "${nom}" de 320 par 180 a 24 images par seconde :
        plan "${nom}" de 0 a ${duree} secondes :
            deplacer camera de 0, 2, 6 vers 2, 2, 6 regardant 0, 0, 0
`;
}
function projet() {
  const app = compiler(scene());
  expect(app.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  return genererProjetUnreal(app.application!, { nom, source: nom + '.humalis' }).fichiers;
}

it('le rapport Python compte les seules images du rendu dans un chemin littéral avec crochets', () => {
  const p = film();
  writeFileSync(join(p.dossierImages, 'apercu.png'), 'aperçu');
  const py = projet().get('Scripts/rendre_sequence.py')!;
  // Exécute la fonction de rapport telle que générée, sans importer ni démarrer le moteur.
  const script = `import ast, sys, os, json, re
arbre = ast.parse(sys.stdin.read())
fonction = next(n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "_ecrire_rapport")
_ETAT = {"racine": sys.argv[1], "rapport": {"dossier_images": sys.argv[1], "nb_images_attendues": 24}}
exec(compile(ast.Module(body=[fonction], type_ignores=[]), "rapport", "exec"))
_ecrire_rapport(True)`;
  const r = spawnSync('python3', ['-I', '-c', script, p.dossierImages], { encoding: 'utf8', input: py });
  expect(r.status, r.stderr).toBe(0);
  const rapport = JSON.parse(readFileSync(join(p.dossierImages, 'Saved', 'humalis-rendu.json'), 'utf8'));
  expect(rapport.nb_images_ecrites).toBe(24);
  expect(rapport.images).not.toContain('apercu.png');
});

it('compile une séquence de 14 400 images avec le nom complet et sans moteur', () => {
  const d = dossier();
  const entree = join(d, nom + '.humalis');
  const sortie = join(d, nom);
  writeFileSync(entree, scene(600));
  const r = spawnSync(process.execPath, [cli, 'compile', entree, '--cible', 'unreal', '--sans-importer', '--sortie', sortie], { encoding: 'utf8', timeout: 30000 });
  expect(r.status, r.stderr).toBe(0);
  const seq = JSON.parse(readFileSync(join(sortie, 'Scripts', 'donnees_sequences.json'), 'utf8')).sequences[0];
  expect(seq).toMatchObject({ nom, nbImages: 14400, actif: 'Scene1Ete' });
  expect(seq.camera.clesTransform).toHaveLength(14401);
});

/** Un faux Unreal Engine : il écrit les images et le rapport demandés, ou échoue (FAUX_ECHEC). */
function fauxUnreal(d: string): string {
  const racine = join(d, 'UE_5.9');
  const plateforme = process.platform === 'darwin' ? 'Mac' : 'Linux';
  const bin = join(racine, 'Engine', 'Binaries', plateforme, process.platform === 'darwin' ? 'UnrealEditor-Cmd' : 'UnrealEditor');
  mkdirSync(join(bin, '..'), { recursive: true });
  mkdirSync(join(racine, 'Engine', 'Build', 'BatchFiles'), { recursive: true });
  writeFileSync(join(racine, 'Engine', 'Build', 'Build.version'), JSON.stringify({ MajorVersion: 5, MinorVersion: 9, PatchVersion: 0 }));
  writeFileSync(join(racine, 'Engine', 'Build', 'BatchFiles', 'RunUAT.sh'), '#!/bin/sh\n', { mode: 0o755 });
  writeFileSync(bin, `#!/bin/sh
d="$HUMALIS_DOSSIER_IMAGES"; projet=$(dirname "$1")
[ -z "\${FAUX_ECHEC:-}" ] || exit 1
"${trouverFfmpeg()!.chemin}" -v error -f lavfi -i "color=c=\${COULEUR:-red}:duration=1:size=320x180:rate=24" -start_number 0 "$d/image_%04d.png" || exit 1
mkdir -p "$projet/Saved"
printf '{"succes":true,"sequence":"%s","actif":"Scene1Ete","cadence":24,"largeur":320,"hauteur":180,"nb_images_ecrites":24,"dossier_images":"%s"}' "$HUMALIS_SEQUENCE" "$d" > "$projet/Saved/humalis-rendu.json"
`, { mode: 0o755 });
  return racine;
}
const couleurDuFilm = (fichier: string): number[] =>
  [...spawnSync(trouverFfmpeg()!.chemin, ['-v', 'error', '-i', fichier, '-frames:v', '1', '-vf', 'scale=1:1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']).stdout].map((x) => Math.round(x / 255));

it.skipIf(process.platform === 'win32')('filmer, du programme au film : le second rendu remplace le premier, un échec le laisse, une seule prise est gardée', () => {
  const d = dossier();
  const entree = join(d, nom + '.humalis');
  const sortie = join(d, 'film.mp4');
  const projetGarde = join(d, 'projet');
  writeFileSync(entree, scene());
  const env = { ...process.env, HUMALIS_UNREAL: fauxUnreal(d) };
  const filmer = (plus: Record<string, string>) => spawnSync(process.execPath, [cli, 'filmer', entree, '--sortie', sortie, '--projet', projetGarde, '--sans-importer'], { encoding: 'utf8', env: { ...env, ...plus } });
  const un = filmer({ COULEUR: 'red' });
  expect(un.status, un.stderr).toBe(0);
  expect(couleurDuFilm(sortie)).toEqual([1, 0, 0]);
  const echec = filmer({ FAUX_ECHEC: '1' });
  expect(echec.status).toBe(1);
  expect(couleurDuFilm(sortie)).toEqual([1, 0, 0]);
  const deux = filmer({ COULEUR: 'blue' });
  expect(deux.status, deux.stderr).toBe(0);
  expect(couleurDuFilm(sortie)).toEqual([0, 0, 1]);
  expect(readdirSync(join(projetGarde, 'Rendus', 'Scene1Ete'))).toEqual(['images']);
  expect(readdirSync(join(projetGarde, 'Rendus', 'Scene1Ete', 'images'))).toHaveLength(24);
  // Une suite d'images : les mêmes noms sont repris, et le reste d'un rendu plus long est signalé.
  const suite = join(d, 'suite');
  mkdirSync(suite);
  writeFileSync(join(suite, 'image_0024.png'), 'ancienne');
  writeFileSync(join(suite, 'note.txt'), 'à garder');
  const images = spawnSync(process.execPath, [cli, 'filmer', entree, '--format', 'images', '--sortie', suite, '--sans-importer'], { encoding: 'utf8', env });
  expect(images.status, images.stderr).toBe(0);
  expect(images.stderr).toContain("1 image d'un rendu plus long reste");
  expect(readdirSync(suite)).toHaveLength(26);
  // Un dossier à la place du film : refus avant tout rendu.
  const dans = spawnSync(process.execPath, [cli, 'filmer', entree, '--sortie', join(d, 'dossier.mp4')], { encoding: 'utf8', env: (mkdirSync(join(d, 'dossier.mp4')), env) });
  expect([dans.status, dans.stderr.includes('est un dossier')]).toEqual([1, true]);
}, 120_000);

it.skipIf(process.platform === 'win32').each([['filmer.sh', 'sh'], ['filmer.ps1', process.env.HUMALIS_PWSH ?? '']])('%s : deux films de suite, une seule prise gardée, aucun fichier de travail', (script, interprete) => {
  if (!interprete) return;
  const d = dossier();
  const projetDossier = join(d, 'projet');
  for (const [chemin, contenu] of projet()) {
    mkdirSync(join(projetDossier, chemin, '..'), { recursive: true });
    writeFileSync(join(projetDossier, chemin), contenu);
  }
  const racine = fauxUnreal(d);
  const editeur = join(racine, 'Engine', 'Binaries', process.platform === 'darwin' ? 'Mac' : 'Linux', process.platform === 'darwin' ? 'UnrealEditor-Cmd' : 'UnrealEditor');
  const jouer = (plus: Record<string, string>) => spawnSync(interprete, script.endsWith('.ps1') ? ['-NoProfile', '-File', join(projetDossier, script)] : [join(projetDossier, script)], { encoding: 'utf8', cwd: d, env: { ...process.env, HUMALIS_UNREAL: editeur, ...plus } });
  for (const [couleur, rvb] of [['red', [1, 0, 0]], ['blue', [0, 0, 1]]] as const) {
    const r = jouer({ COULEUR: couleur });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    const films = readdirSync(join(projetDossier, 'Rendus')).filter((f) => f.endsWith('.mp4'));
    expect(films).toHaveLength(1);
    expect(couleurDuFilm(join(projetDossier, 'Rendus', films[0]!))).toEqual(rvb);
  }
  expect(readdirSync(join(projetDossier, 'Rendus')).sort()).toEqual(['Scene1Ete', 'Scene1Ete.mp4']);
  expect(readdirSync(join(projetDossier, 'Rendus', 'Scene1Ete', 'images'))).toHaveLength(24);
}, 120_000);

it('conserve le chemin absolu de FFmpeg vérifié', () => {
  const outil = trouverFfmpeg({ PATH: process.env.PATH });
  expect(outil?.chemin).toMatch(/^(?:[A-Za-z]:)?[\\/]/);
});

it('garde la configuration de la scène indépendante de son nom', () => {
  const fichiers = projet();
  const descripteur = JSON.parse(fichiers.get('Scene1Ete.uproject')!);
  expect(descripteur.Description).toBe(nom);
  expect(descripteur.Modules).toEqual([]);
  expect(descripteur.Plugins.map((p: { Name: string }) => p.Name)).not.toContain('RemoteControl');
  expect(fichiers.get('Config/DefaultEditor.ini')).toContain('bDeveloperMode=False');
  expect([...fichiers.keys()].filter(f => /\.uplugin$/i.test(f))).toEqual([]);
  for (const [chemin, texte] of fichiers) {
    if (chemin.endsWith('.py')) {
      const r = spawnSync('python3', ['-I', '-c', 'import ast,sys; ast.parse(sys.stdin.read())'], { input: texte, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
    }
    if (chemin.endsWith('.sh')) expect(spawnSync('sh', ['-n'], { input: texte }).status).toBe(0);
  }
});

it('ne mélange pas deux prises de vues et distingue un nom exact de son alias', () => {
  const py = projet().get('Scripts/rendre_sequence.py')!;
  const script = `import ast,sys
arbre = ast.parse(sys.stdin.read())
fonction = next(n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "_trouver_sequence")
exec(compile(ast.Module(body=[fonction], type_ignores=[]), "sélection", "exec"))
print(_trouver_sequence({"sequences":[{"nom": "été", "actif": "Ete"}, {"nom": "Ete", "actif": "Ete_2"}]}, "Ete")["actif"])`;
  const r = spawnSync('python3', ['-I', '-c', script], { encoding: 'utf8', input: py });
  expect(r.status, r.stderr).toBe(0);
  expect(r.stdout.trim()).toBe('Ete_2');
  expect(py).toContain('out.override_existing_output = False');
});

it('les lanceurs autonomes conservent les fichiers déjà présents', () => {
  const fichiers = projet();
  for (const nom of ['filmer.sh', 'filmer.ps1']) {
    const script = fichiers.get(nom)!;
    expect(script).not.toContain('-y');
    expect(script).toContain('-nostdin');
    expect(script).toContain('-protocol_whitelist');
  }
});

it('livre exclusivement les fichiers prévus, y compris si le nom a été pris pendant la conversion', async () => {
  const { avecDossierExport, livrerFichier } = await import('../../src/cibles/unreal/sorties.js');
  const d = dossier();
  const cible = join(d, nom + '.glb');
  avecDossierExport(cible, (travail) => {
    const source = join(travail, 'modele.glb');
    writeFileSync(source, 'première version');
    writeFileSync(cible, 'autre version');
    expect(() => livrerFichier(source, cible)).toThrow();
    livrerFichier(source, join(d, 'copie.glb'));
  });
  expect(readFileSync(cible, 'utf8')).toBe('autre version');
  expect(readFileSync(join(d, 'copie.glb'), 'utf8')).toBe('première version');
  expect(readdirSync(d).length).toBe(2);
});

it('valide le conteneur Blender complet avec un gros bloc binaire et refuse un export interrompu', async () => {
  const { verifierExportBlender } = await import('../../src/cibles/unreal/blender.js');
  const d = dossier();
  const fichier = join(d, nom + '.glb');
  const json = Buffer.from('{"asset":{"version":"2.0"}} ');
  const donnees = Buffer.alloc(20 + json.length + 8 + 16 * 1024 ** 2);
  donnees.write('glTF');
  donnees.writeUInt32LE(2, 4);
  donnees.writeUInt32LE(donnees.length, 8);
  donnees.writeUInt32LE(json.length, 12);
  donnees.write('JSON', 16);
  json.copy(donnees, 20);
  donnees.writeUInt32LE(16 * 1024 ** 2, 20 + json.length);
  donnees.write('BIN', 24 + json.length);
  writeFileSync(fichier, donnees);
  expect(verifierExportBlender(fichier)).toEqual([]);
  writeFileSync(fichier, donnees.subarray(0, 20));
  expect(() => verifierExportBlender(fichier)).toThrow(/incomplet|tronqué/);
  const texte = join(d, nom + '.gltf');
  writeFileSync(texte, JSON.stringify({ asset: { version: '2.0' }, buffers: [{ uri: encodeURIComponent(nom + '.bin'), byteLength: 4 }] }));
  writeFileSync(join(d, nom + '.bin'), Buffer.alloc(4));
  expect(verifierExportBlender(texte)).toEqual([nom + '.bin']);
});

it.each(['mp3', 'm4a'])('garde le cadrage et la durée avec un son %s plus long', (extension) => {
  const p = film();
  const fichier = join(p.dossierImages, nom + '.' + extension);
  fabriquer('sine=frequency=220:duration=2', fichier);
  const r = assemblerVideoFfmpeg({ ...p, musique: { fichier, fondu: 0.1, volume: 1 } });
  expect(r).toMatchObject({ ok: true, nbImages: 24 });
  const sonde = sonderVideoFfprobe(p.sortie);
  expect(sonde).toMatchObject({ nbImages: 24, largeur: 160, hauteur: 90, aAudio: true });
  expect(sonde!.duree).toBeCloseTo(1, 1);
});

it('recopie la texture voisine d’un modèle binaire dans le projet Unreal', () => {
  const fichier = nom + '.glb';
  const image = nom + '.png';
  const app = compiler(scene().replace('cube a 0, 0, 0 de 1 par 1 par 1', `modele "${fichier}" a 0, 0, 0`));
  expect(app.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const texte = JSON.stringify({ asset: { version: '2.0' }, images: [{ uri: encodeURIComponent(image) }] });
  const json = Buffer.from(texte.padEnd(Math.ceil(texte.length / 4) * 4));
  const modele = Buffer.alloc(20 + json.length);
  modele.write('glTF');
  modele.writeUInt32LE(2, 4);
  modele.writeUInt32LE(modele.length, 8);
  modele.writeUInt32LE(json.length, 12);
  modele.write('JSON', 16);
  json.copy(modele, 20);
  const png = readFileSync(join(film().dossierImages, 'image_0000.png')).toString('base64');
  const fichiers3d = new Map([[fichier, modele.toString('base64')], [image, png]]);
  const r = genererProjetUnreal(app.application!, { nom, source: nom + '.humalis', fichiers3d });
  expect(r.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  expect(r.fichiers.has('Medias/modeles/' + image)).toBe(true);
});

it('identifie les formats à importer avant le lancement de l’éditeur', () => {
  const py = projet().get('Scripts/construire_projet.py')!;
  const d = dossier();
  mkdirSync(join(d, 'Medias'));
  writeFileSync(join(d, 'Medias', nom + '.png'), 'image');
  const script = `import ast,sys,os
arbre = ast.parse(sys.stdin.read())
fonction = next(n for n in arbre.body if isinstance(n, ast.FunctionDef) and n.name == "_chemin_media")
exec(compile(ast.Module(body=[fonction], type_ignores=[]), "média", "exec"))
print(os.path.basename(_chemin_media(sys.argv[1], sys.argv[2], (".png",))))
try:
    _chemin_media(sys.argv[1], sys.argv[2], (".glb", ".gltf"))
except ValueError:
    print("format refusé")`;
  const r = spawnSync('python3', ['-I', '-c', script, d, 'Medias/' + nom + '.png'], { encoding: 'utf8', input: py });
  expect(r.status, r.stderr).toBe(0);
  expect(r.stdout.trim().normalize('NFC')).toBe(nom + '.png\nformat refusé');
});

it('annule une livraison multiple interrompue en conservant les fichiers du destinataire', async () => {
  const { livrerGroupe } = await import('../../src/cibles/unreal/sorties.js');
  const source = dossier();
  const destination = dossier();
  writeFileSync(join(source, nom + '.bin'), 'données');
  writeFileSync(join(destination, 'notes.txt'), 'notes');
  expect(() => livrerGroupe(source, destination, [nom + '.bin', nom + '.gltf'])).toThrow();
  expect(readdirSync(destination)).toEqual(['notes.txt']);
});

it('contrôle le budget de toutes les séquences du projet avant de produire les clés', async () => {
  const { verifierPourUnreal } = await import('../../src/cibles/unreal/projet.js');
  const app = compiler(scene(600)).application!;
  const sequences = app.ecrans[0]!.sequences!;
  const longue = { ...sequences[0]!, cadence: 120 };
  sequences.push({ ...longue, nom: nom + ' bis' });
  expect(verifierPourUnreal(app)).toEqual([]);
  sequences.push({ ...longue, nom: nom + ' fin', duree: Infinity });
  expect(verifierPourUnreal(app)).toContainEqual(expect.objectContaining({ gravite: 'erreur', ligne: longue.ligne }));
  sequences.pop();
  for (let i = 0; i < 16; i++) sequences.push({ ...longue, nom: nom + ' ' + i });
  expect(verifierPourUnreal(app)).toContainEqual(expect.objectContaining({ gravite: 'erreur', ligne: longue.ligne }));
});

it('réserve Python à l’éditeur et écrit les préférences dans la configuration moteur', () => {
  const fichiers = projet();
  const moteur = fichiers.get('Config/DefaultEngine.ini')!;
  const descripteur = JSON.parse(fichiers.get('Scene1Ete.uproject')!);
  expect(descripteur.Plugins).toContainEqual({ Name: 'PythonScriptPlugin', Enabled: true, TargetAllowList: ['Editor'] });
  const section = moteur.split('[/Script/PythonScriptPlugin.PythonScriptPluginSettings]')[1]?.split('[')[0];
  expect(section).toContain('bRemoteExecution=False');
  expect(section).toContain('bRunPipInstallOnStartup=False');
  expect(section).toContain('bOfflineOnly=True');
  expect(section).toContain('bIsolateInterpreterEnvironment=True');
});

it('accepte les chemins explicites des outils comportant accents, espaces et crochets', async () => {
  const { cheminOutil, trouverUnreal } = await import('../../src/cibles/unreal/outils.js');
  const d = dossier();
  const chemin = join(d, nom, 'ffmpeg');
  expect(cheminOutil(chemin, {})).toBe(chemin);
  // Un nom seul ne se cherche jamais dans le dossier courant ; un chemin relatif écrit exprès, si.
  expect(cheminOutil('outil-absent', { PATH: `.${delimiter}relatif` })).toBeUndefined();
  expect(cheminOutil('./ffmpeg', {})).toBe(resolve('ffmpeg'));
  const racine = join(d, nom);
  const ue = trouverUnreal({ env: { HUMALIS_UNREAL: racine }, plateforme: 'darwin',
    existe: c => c === join(racine, 'Engine', 'Binaries', 'Mac', 'UnrealEditor-Cmd'),
    lire: () => JSON.stringify({ MajorVersion: 5, MinorVersion: 9, PatchVersion: 0 }) });
  expect(ue).toMatchObject({ ok: true, racine, version: '5.9.0' });
});

it('conserve les noms des deux séquences en cas de normalisation identique', async () => {
  const { actifsSequences } = await import('../../src/cibles/unreal/sequences.js');
  expect(actifsSequences([{ nom }, { nom: 'Scene1Ete' }, { nom: 'scène 1 été' }])).toEqual(['Scene1Ete', 'Scene1Ete_2', 'Scene1Ete_3']);
});

it('contrôle le budget de deux volumes indépendants', () => {
  const d = dossier();
  const besoins = [{ dossier: d, octets: 1024 }, { dossier: join(d, 'film'), octets: 1024 }];
  expect(verifierEspaceFilmer(besoins, () => MARGE_DISQUE_OCTETS + 1024, chemin => chemin).ok).toBe(true);
  expect(verifierEspaceFilmer(besoins, () => MARGE_DISQUE_OCTETS + 1024, () => 1).ok).toBe(false);
});
