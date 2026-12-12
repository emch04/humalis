/**
 * Revue 4.1.0 — vision sur Android, constat (une fiche venue d'ailleurs qui désigne un fichier) :
 * `VisionHumalis.octetsDe` lisait le « chemin » ou l'« uri » d'une fiche sans rien vérifier : n'importe quel fichier de
 * l'appareil que l'application peut lire, un fichier sans fin (« /dev/zero »), ou une adresse de contenu, en entier en
 * mémoire. Une fiche reçue du serveur (écrite par un autre compte) arrêtait l'application.
 *
 * Le vrai `Vision.kt` produit tourne sur la JVM, avec une mémoire comptée (160 Mo). Une bibliothèque `vision_humalis`
 * vide est chargée : la lecture de l'image est la vraie ; l'appel natif qui suit échoue (« NATIF »), ce qui prouve que
 * l'image a été lue et donnée au moteur.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { compiler } from '../../src/compilateur.js';
import { OUTILS_JVM, RAISON_JVM } from './aide-android-ia.js';

const SOURCE = `page "photo" :
    titre "Photo"
    variable photo = rien
    variable grise = rien
    fichier "Photo" dans photo accepte images
    bouton "Gris"
    quand l'utilisateur clique sur "Gris" :
        changer grise par niveaux de gris de photo
`;

const CLANG_PRET = spawnSync('clang', ['--version']).status === 0;
const raison = RAISON_JVM ?? (CLANG_PRET ? undefined : 'clang absent');

const PRINCIPAL = String.raw`
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream

class Resolveur {
    var servis = 0L
    fun openInputStream(uri: android.net.Uri): InputStream? = when (uri.toString()) {
        "content://essai/photo" -> ByteArrayInputStream(ByteArray(2048) { 7 })
        // Une adresse de contenu qui ne finit jamais.
        "content://essai/sans-fin" -> object : InputStream() {
            override fun read(): Int { servis++; return 7 }
            override fun read(b: ByteArray, off: Int, len: Int): Int { servis += len; return len }
        }
        else -> null
    }
}
class Ressources { fun open(nom: String): InputStream = throw java.io.FileNotFoundException(nom) }
class Contexte(val filesDir: File, val cacheDir: File) { val contentResolver = Resolveur(); val assets = Ressources() }
object Appli { lateinit var contexte: Contexte }

fun essayer(source: Any?): String = try {
    VisionHumalis.largeur(source).toString()
} catch (e: UnsatisfiedLinkError) {
    "NATIF"
} catch (e: OutOfMemoryError) {
    "MEMOIRE"
} catch (e: Throwable) {
    "REFUS:" + e.message
}

fun main(args: Array<String>) {
    val racine = File(args[0])
    Appli.contexte = Contexte(File(racine, "files"), File(racine, "cache"))
    // Ce qu'une fiche venue d'ailleurs peut désigner.
    println("sans_fin=" + essayer(mapOf("chemin" to "/dev/zero")))
    println("ailleurs=" + essayer(mapOf("chemin" to File(racine, "ailleurs/prive.bin").path)))
    println("ailleurs_adresse=" + essayer(mapOf("uri" to "file://" + File(racine, "ailleurs/prive.bin").path)))
    println("remonte=" + essayer(mapOf("chemin" to File(racine, "cache/humalis/../../ailleurs/prive.bin").path)))
    println("lien=" + essayer(mapOf("chemin" to File(racine, "cache/humalis/lien.png").path)))
    println("dossier=" + essayer(mapOf("chemin" to File(racine, "cache/humalis").path)))
    println("contenu_sans_fin=" + essayer(mapOf("uri" to "content://essai/sans-fin")))
    println("servis_mio=" + (Appli.contexte.contentResolver.servis / (1024 * 1024) < 700))
    // L'usage normal : une photo prise ou choisie (copiée dans le cache), une image enregistrée, une adresse de contenu, des octets.
    println("choisie=" + essayer(mapOf("chemin" to File(racine, "cache/humalis/photo [2026] été.png").path)))
    println("recue=" + essayer(mapOf("chemin" to File(racine, "cache/humalis-recus/reçu.jpg").path)))
    println("enregistree=" + essayer(mapOf("chemin" to File(racine, "files/images/été.png").path)))
    println("grosse=" + essayer(mapOf("chemin" to File(racine, "cache/humalis/grosse.png").path)))
    println("contenu=" + essayer(mapOf("uri" to "content://essai/photo")))
    println("octets=" + essayer(ByteArray(64)))
    println("fiche_octets=" + essayer(mapOf("octets" to ByteArray(64))))
    println("rien=" + essayer(mapOf("nom" to "x")))
}
`;

describe.skipIf(raison !== undefined)(`Revue 4.1.0 — Android, vision : une fiche ne fait lire que les fichiers gardés par l’application${raison ? ' (sauté : ' + raison + ')' : ''}`, () => {
  let dossier = '';
  let lancer: () => Promise<{ status: number | null; stdout: string; stderr: string }>;

  beforeAll(() => {
    if ('raison' in OUTILS_JVM) return;
    const outils = OUTILS_JVM;
    const r = compiler(SOURCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const projet = genererProjetAndroid(r.application!, { nom: 'photo', source: 'photo.humalis' });
    const vision = [...projet.fichiers.entries()].find(([k]) => k.endsWith('/Vision.kt'))![1] as string;
    const paquet = /^package (.+)$/m.exec(vision)![1]!;
    dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-r410-android-vision-'));
    for (const d of ['files/images', 'cache/humalis', 'cache/humalis-recus', 'ailleurs', 'natif']) mkdirSync(join(dossier, 'appareil', d).replace('/appareil/natif', '/natif'), { recursive: true });
    const appareil = join(dossier, 'appareil');
    writeFileSync(join(appareil, 'cache/humalis/photo [2026] été.png'), Buffer.alloc(2048, 7));
    writeFileSync(join(appareil, 'cache/humalis-recus/reçu.jpg'), Buffer.alloc(2048, 7));
    writeFileSync(join(appareil, 'files/images/été.png'), Buffer.alloc(2048, 7));
    // Une grosse image permise (40 Mio) ; un fichier privé d'ailleurs, démesuré (creux) ; un lien qui y mène.
    writeFileSync(join(appareil, 'cache/humalis/grosse.png'), Buffer.alloc(40 * 1024 * 1024, 7));
    writeFileSync(join(appareil, 'ailleurs/prive.bin'), 'x');
    truncateSync(join(appareil, 'ailleurs/prive.bin'), 1024 * 1024 * 1024);
    spawnSync('ln', ['-s', join(appareil, 'ailleurs/prive.bin'), join(appareil, 'cache/humalis/lien.png')]);

    // La bibliothèque native, vide : « System.loadLibrary » réussit, chaque appel natif échoue.
    writeFileSync(join(dossier, 'natif', 'vide.c'), 'int humalis_vide(void) { return 0; }\n');
    const bibliotheque = join(dossier, 'natif', process.platform === 'darwin' ? 'libvision_humalis.dylib' : 'libvision_humalis.so');
    const c = spawnSync('clang', ['-shared', '-o', bibliotheque, join(dossier, 'natif', 'vide.c')], { encoding: 'utf8' });
    expect(c.status, c.stderr).toBe(0);

    writeFileSync(join(dossier, 'StubsAndroid.kt'), 'package android.net\nclass Uri(private val texte: String) {\n    companion object { @JvmStatic fun parse(s: String) = Uri(s) }\n    override fun toString() = texte\n}\n');
    writeFileSync(join(dossier, 'Vision.kt'), vision);
    for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), [...projet.fichiers.entries()].find(([k]) => k.endsWith('/' + nom))![1] as string);
    writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}\n${PRINCIPAL}`);
    const comp = spawnSync(outils.commande, [...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar', 'StubsAndroid.kt', 'Valeurs.kt', 'Formats.kt', 'Vision.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 240_000 });
    expect(comp.status, comp.stderr).toBe(0);
    lancer = () => new Promise((ok) => {
      const p = spawn(outils.java, ['-Xmx160m', `-Djava.library.path=${join(dossier, 'natif')}`, '-cp', ['essai.jar', ...outils.dependances].join(delimiter), `${paquet}.EssaiKt`, appareil], { cwd: dossier });
      let stdout = '';
      let stderr = '';
      p.stdout.on('data', (d) => { stdout += d; });
      p.stderr.on('data', (d) => { stderr += d; });
      const minuteur = setTimeout(() => p.kill('SIGKILL'), 90_000);
      p.on('close', (status) => { clearTimeout(minuteur); ok({ status, stdout, stderr }); });
    });
  }, 300_000);

  afterAll(() => { if (dossier) rmSync(dossier, { recursive: true, force: true }); });

  it('refuse un fichier d’ailleurs, sans fin ou démesuré, et lit les images de l’application', async () => {
    const r = await lancer();
    expect(r.status, r.stderr).toBe(0);
    const res = Object.fromEntries(r.stdout.trim().split('\n').map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
    const pasGardee = "REFUS:ce fichier n'est pas une image gardée par l'application.";
    expect(res).toEqual({
      sans_fin: pasGardee,
      ailleurs: pasGardee,
      ailleurs_adresse: pasGardee,
      remonte: pasGardee,
      lien: pasGardee,
      dossier: pasGardee,
      contenu_sans_fin: "REFUS:l'image dépasse la taille maximale autorisée.",
      servis_mio: 'true',
      choisie: 'NATIF',
      recue: 'NATIF',
      enregistree: 'NATIF',
      grosse: 'NATIF',
      contenu: 'NATIF',
      octets: 'NATIF',
      fiche_octets: 'NATIF',
      rien: 'REFUS:la fiche fournie ne contient pas d\'image.',
    });
  }, 200_000);
});
